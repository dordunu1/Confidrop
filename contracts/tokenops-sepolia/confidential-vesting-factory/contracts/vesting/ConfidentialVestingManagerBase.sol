// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

// FHEVM imports
import {FHE, ebool, euint64, euint128} from "@fhevm/solidity/lib/FHE.sol";

// OpenZeppelin imports
// solhint-disable-next-line max-line-length
import {AccessControlEnumerableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/extensions/AccessControlEnumerableUpgradeable.sol";
import {PausableUpgradeable} from "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";

// ERC7984 interface (vendored from @openzeppelin/confidential-contracts@0.3.1)
import {IERC7984} from "../interfaces/IERC7984.sol";

// Solady imports
import {LibClone} from "solady/src/utils/LibClone.sol";

// Local imports
import {ConfidentialVestingManagerStorage} from "./ConfidentialVestingManagerStorage.sol";
import {IConfidentialVestingManagerTypes} from "../interfaces/IConfidentialVestingManagerTypes.sol";

/**
 * @title ConfidentialVestingManagerBase
 * @author TokenOps
 * @notice Abstract base providing shared internal helpers and role constants for vesting managers.
 * @dev Abstract base contract containing shared internal functions, role constants, and
 * helpers used by both {ConfidentialVestingManager} and {ConfidentialVestingManagerExtension}.
 *
 * This contract is never deployed directly. It exists to avoid code duplication between
 * the main contract (hot-path: create, claim) and the extension contract (cold-path:
 * view, revoke, withdraw, transfer, disclosure).
 *
 * @custom:security-contact security@zama.ai
 */
abstract contract ConfidentialVestingManagerBase is
    IConfidentialVestingManagerTypes,
    ConfidentialVestingManagerStorage,
    AccessControlEnumerableUpgradeable,
    PausableUpgradeable,
    ReentrancyGuardTransient
{
    // ============================================================
    //                           ROLES
    // ============================================================

    /// @notice Role granting permission to create new vesting schedules.
    /// @dev Role identifier for addresses authorized to create vesting schedules.
    bytes32 public constant VESTING_CREATOR_ROLE = keccak256("VESTING_CREATOR_ROLE");

    /// @notice Role granting permission to revoke active vesting schedules.
    /// @dev Role identifier for addresses authorized to revoke vestings.
    bytes32 public constant REVOKER_ROLE = keccak256("REVOKER_ROLE");

    /// @notice Role granting permission to withdraw unreserved tokens from the contract.
    /// @dev Role identifier for addresses authorized to withdraw unreserved tokens.
    bytes32 public constant WITHDRAWER_ROLE = keccak256("WITHDRAWER_ROLE");

    /// @notice Role granting permission to execute gas-sponsored claims on behalf of recipients.
    /// @dev Role identifier for addresses authorized to execute gas-sponsored claims.
    bytes32 public constant CLAIMER_ROLE = keccak256("CLAIMER_ROLE");

    /// @notice Role granting permission to collect accumulated fees.
    /// @dev Role identifier for the fee collector. Self-administered (not controlled by DEFAULT_ADMIN_ROLE).
    bytes32 public constant FEE_COLLECTOR_ROLE = keccak256("FEE_COLLECTOR_ROLE");

    /// @notice Role granting permission to view and disclose encrypted amounts to third parties.
    /// @dev Role identifier for addresses authorized to view encrypted amounts and disclose to third parties.
    bytes32 public constant DISCLOSURE_ADMIN_ROLE = keccak256("DISCLOSURE_ADMIN_ROLE");

    /// @notice Role granting permission to pause and unpause the contract.
    /// @dev Role identifier for addresses authorized to pause and unpause the contract.
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    // ============================================================
    //                    IMMUTABLE ARG LAYOUT
    // ============================================================

    uint256 private constant ADDRESS_LENGTH = 20;
    uint256 private constant UINT8_LENGTH = 1;
    uint256 private constant UINT256_LENGTH = 32;
    uint256 private constant BOOL_LENGTH = 1;

    // ============================================================
    //                      VESTING CALC PARAMS
    // ============================================================

    /**
     * @notice Packed memory struct holding all schedule fields needed for vesting calculations.
     * @dev Memory struct for vesting calculation parameters. Avoids stack-too-deep errors
     * by grouping all schedule fields loaded from a single SLOAD.
     */
    struct VestingCalcParams {
        uint48 effectiveTimestamp;
        uint32 startTime;
        uint32 endTime;
        uint32 revokeTime;
        uint32 cliffTime;
        uint32 interval;
        uint32 timelock;
        uint16 initialBps;
        uint16 cliffBps;
    }

    // ============================================================
    //                    SHARED INTERNAL FUNCTIONS
    // ============================================================

    /// @notice Validates that the caller is the recipient of the specified vesting.
    /// @dev Reverts with {NotRecipient} if `msg.sender` is not the vesting recipient.
    /// @param vestingId Unique identifier of the vesting schedule to check.
    function _checkRecipient(bytes32 vestingId) internal view {
        if (_getMainStorage().vestingIdentity[vestingId].recipient != msg.sender) revert NotRecipient();
    }

    /// @notice Validates that a vesting schedule exists for the given ID.
    /// @dev Reverts with {VestingNotFound} if the vesting does not exist.
    /// @param vestingId Unique identifier of the vesting schedule to verify.
    function _checkVestingExists(bytes32 vestingId) internal view {
        if (_getMainStorage().vestingIdentity[vestingId].recipient == address(0)) revert VestingNotFound();
    }

    /**
     * @notice Reads clone immutable arguments packed into the bytecode by the factory.
     * @dev Reads all immutable arguments packed into the clone bytecode by the factory.
     *
     * Layout: TOKEN (20) | FEE_TYPE (1) | FEE (32) | BLOCK_NUMBER (32) | SPLIT_ENABLED (1) | PAUSABLE_ENABLED (1)
     *
     * @return token Address of the ERC-7984 confidential token used for vesting.
     * @return feeType Fee model selector (0 = gas, 1 = distribution token).
     * @return fee Fee amount in native units or basis points depending on `feeType`.
     * @return blockNumber Block number at which the clone was deployed.
     * @return splitEnabled Whether {ConfidentialVestingManagerExtension-splitVesting} is enabled for this clone.
     * @return pausableEnabled Whether `pause` / `unpause` and `PAUSER_ROLE` are active on this clone.
     */
    function _readImmutableArgs()
        internal
        view
        returns (
            address token,
            uint8 feeType,
            uint256 fee,
            uint256 blockNumber,
            bool splitEnabled,
            bool pausableEnabled
        )
    {
        bytes memory raw = LibClone.argsOnClone(
            address(this),
            0,
            ADDRESS_LENGTH + UINT8_LENGTH + UINT256_LENGTH * 2 + BOOL_LENGTH * 2
        );
        assembly {
            token := shr(96, mload(add(raw, 0x20))) // bytes [0:20)
            feeType := shr(248, mload(add(raw, 0x34))) // bytes [20:21)
            fee := mload(add(raw, 0x35)) // bytes [21:53)
            blockNumber := mload(add(raw, 0x55)) // bytes [53:85)
            splitEnabled := iszero(iszero(shr(248, mload(add(raw, 0x75))))) // bytes [85:86)
            pausableEnabled := iszero(iszero(shr(248, mload(add(raw, 0x76))))) // bytes [86:87)
        }
    }

    /**
     * @notice Loads vesting schedule fields into a memory struct for calculations.
     * @dev Loads all {VestingSchedule} fields into a {VestingCalcParams} memory struct.
     * @param schedule Storage pointer to the vesting schedule to read.
     * @param timestamp Effective evaluation timestamp for vesting calculations.
     * @return VestingCalcParams memory struct populated from `schedule`.
     */
    function _toCalcParams(
        VestingSchedule storage schedule,
        uint48 timestamp
    ) internal view returns (VestingCalcParams memory) {
        return
            VestingCalcParams({
                effectiveTimestamp: timestamp,
                startTime: schedule.startTimestamp,
                endTime: schedule.endTimestamp,
                revokeTime: schedule.revokeTimestamp,
                cliffTime: schedule.cliffReleaseTimestamp,
                interval: schedule.releaseIntervalSecs,
                timelock: schedule.timelock,
                initialBps: schedule.initialUnlockBps,
                cliffBps: schedule.cliffAmountBps
            });
    }

    /**
     * @notice Computes the encrypted vested amount for a schedule at a given timestamp.
     * @dev Calculates the vested amount from pre-loaded parameters.
     *
     * Handles four time regions:
     * 1. Before start → 0
     * 2. After end (or revoke) → `totalAmount`
     * 3. Before cliff → initial unlock only (if configured)
     * 4. After cliff → combined formula via {_calculateVestedAfterCliff}
     *
     * @param totalAmount Encrypted total allocation for the vesting schedule.
     * @param p Pre-loaded vesting calculation parameters.
     * @return Encrypted vested amount at the effective timestamp in `p`.
     */
    function _calculateVestedAmountFromParams(
        euint128 totalAmount,
        VestingCalcParams memory p
    ) internal returns (euint128) {
        // Cap timestamp at revoke time if revoked
        if (p.revokeTime != 0 && p.effectiveTimestamp > p.revokeTime) {
            p.effectiveTimestamp = uint48(p.revokeTime);
        }

        // Before start: nothing vested
        if (p.effectiveTimestamp < p.startTime) {
            return FHE.asEuint128(0);
        }

        // After end: everything vested
        if (p.effectiveTimestamp >= p.endTime) {
            return totalAmount;
        }

        // Before cliff: only initial unlock
        if (p.effectiveTimestamp < p.cliffTime) {
            if (p.initialBps == 0) {
                return FHE.asEuint128(0);
            }
            return FHE.div(FHE.mul(totalAmount, uint128(p.initialBps)), uint128(MAX_BPS));
        }

        // At or after cliff: combined formula
        return _calculateVestedAfterCliff(totalAmount, p);
    }

    /**
     * @notice Computes post-cliff vested amount using the combined initial + cliff + linear formula.
     * @dev Calculates the vested amount after the cliff using the combined formula.
     *
     * Achieves 2 FHE operations (1 `mul` + 1 `div`) by computing the numerator and
     * denominator entirely in plaintext Solidity:
     *
     * ```
     * vested = total * (unlockedBps * linearDuration + (MAX_BPS - unlockedBps) * timeElapsed)
     *                / (MAX_BPS * linearDuration)
     * ```
     *
     * @param totalAmount Encrypted total allocation for the vesting schedule.
     * @param p Pre-loaded vesting calculation parameters (must have `effectiveTimestamp >= cliffTime`).
     * @return Encrypted vested amount computed via the combined initial + cliff + linear formula.
     */
    function _calculateVestedAfterCliff(euint128 totalAmount, VestingCalcParams memory p) private returns (euint128) {
        // Combined BPS for initial + cliff
        uint16 unlockedBps = p.initialBps + p.cliffBps;

        // If initial + cliff = 100%, all vested at cliff
        if (unlockedBps >= MAX_BPS) {
            return totalAmount;
        }

        // Calculate linear vesting portion
        // NOTE: linearDuration > 0 is guaranteed here because cliffTime == endTime
        // would require effectiveTimestamp >= cliffTime AND effectiveTimestamp < endTime,
        // which is impossible. The upstream check (effectiveTimestamp >= endTime → return
        // totalAmount) prevents this function from being called when cliffTime == endTime.
        uint32 linearDuration = p.endTime - p.cliffTime;

        uint48 timeElapsed = p.effectiveTimestamp - p.cliffTime;

        // Apply interval rounding if specified
        if (p.interval > 0) {
            timeElapsed = (timeElapsed / p.interval) * p.interval;
        }

        // Combined formula: 2 FHE ops (1 mul + 1 div)
        uint128 numerator = uint128(unlockedBps) * linearDuration + uint128(MAX_BPS - unlockedBps) * timeElapsed;
        uint128 denominator = uint128(MAX_BPS) * linearDuration;

        return FHE.div(FHE.mul(totalAmount, numerator), denominator);
    }

    /**
     * @notice Registers a new recipient in the tracking arrays if not already tracked.
     * @dev Registers a new recipient in the tracking arrays if not already tracked.
     * @param recipient Address of the vesting recipient to register.
     */
    function _registerRecipient(address recipient) internal {
        MainStorage storage main = _getMainStorage();
        RecipientSlot storage slot = main.recipientSlot[recipient];
        if (!slot.exists) {
            slot.index = uint248(main.allRecipients.length);
            slot.exists = true;
            main.allRecipients.push(recipient);
        }
    }

    /**
     * @notice Removes a vesting from a recipient's array using swap-and-pop.
     * @dev Removes a vesting from a recipient's array using O(1) swap-and-pop. Validates
     * that the canonical identity owner matches `recipient`, the recorded index is in
     * bounds, and the slot at that index actually holds `vestingId`, reverting with
     * {RecipientIndexMismatch} otherwise. This guards against silent corruption if a
     * caller passes a stale `recipient` whose array has been mutated by an interleaving
     * ownership-transfer code path.
     * @param vestingId Unique identifier of the vesting schedule to remove.
     * @param recipient Address of the recipient whose vesting array is modified.
     */
    function _removeVestingFromRecipient(bytes32 vestingId, address recipient) internal {
        MainStorage storage main = _getMainStorage();

        VestingIdentity storage identity = main.vestingIdentity[vestingId];
        uint40 vestingIndex = identity.indexInRecipientArray;
        bytes32[] storage vestings = main.recipientVestings[recipient];
        uint256 length = vestings.length;
        if (identity.recipient != recipient || vestingIndex >= length || vestings[vestingIndex] != vestingId) {
            revert RecipientIndexMismatch();
        }
        uint256 lastIndex = length - 1;

        if (vestingIndex != lastIndex) {
            bytes32 lastVestingId = vestings[lastIndex];
            vestings[vestingIndex] = lastVestingId;
            main.vestingIdentity[lastVestingId].indexInRecipientArray = vestingIndex;
        }
        vestings.pop();
    }

    /**
     * @notice Removes a recipient from the allRecipients array using swap-and-pop.
     * @dev Removes a recipient from the `allRecipients` array using O(1) swap-and-pop.
     * @param recipient Address of the recipient to remove from tracking.
     */
    function _removeRecipient(address recipient) internal {
        MainStorage storage main = _getMainStorage();
        address[] storage recipients = main.allRecipients;
        uint256 index = main.recipientSlot[recipient].index;
        uint256 lastIndex = recipients.length - 1;

        if (index != lastIndex) {
            address lastRecipient = recipients[lastIndex];
            recipients[index] = lastRecipient;
            main.recipientSlot[lastRecipient].index = uint248(index);
        }
        recipients.pop();

        delete main.recipientSlot[recipient];
    }

    /**
     * @dev Registers a new vesting entry: tracks the recipient and creates the identity record.
     *
     * Used by both {ConfidentialVestingManager-_storeVesting} (create) and
     * {ConfidentialVestingManagerExtension-splitVesting} (split).
     */
    function _registerVestingEntry(bytes32 vestingId, address recipient, bool isRevocable) internal {
        MainStorage storage main = _getMainStorage();
        _registerRecipient(recipient);
        uint40 vestingIndex = uint40(main.recipientVestings[recipient].length);
        main.recipientVestings[recipient].push(vestingId);
        main.vestingIdentity[vestingId] = VestingIdentity({
            recipient: recipient,
            indexInRecipientArray: vestingIndex,
            isRevocable: isRevocable
        });
    }

    /**
     * @dev Persists encrypted vesting amounts with persistent ACL for both the contract and the recipient.
     *
     * Handles the `FHE.allowThis` + store + `FHE.allow` pattern that recurs in create, split,
     * and transfer flows.
     */
    function _persistEncryptedAmounts(bytes32 vestingId, euint128 alloc, euint128 settled, address recipient) internal {
        EncryptedStorage storage enc = _getEncryptedStorage();
        FHE.allowThis(alloc);
        FHE.allowThis(settled);
        enc.vestingAmount[vestingId] = alloc;
        enc.settledAmount[vestingId] = settled;
        FHE.allow(alloc, recipient);
        FHE.allow(settled, recipient);
    }

    /**
     * @dev Copies an entire {VestingSchedule} from one vesting ID to another (including revokeTimestamp).
     */
    function _copyVestingSchedule(bytes32 fromId, bytes32 toId) internal {
        MainStorage storage main = _getMainStorage();
        VestingSchedule storage s = main.vestingSchedule[fromId];
        main.vestingSchedule[toId] = VestingSchedule({
            startTimestamp: s.startTimestamp,
            endTimestamp: s.endTimestamp,
            revokeTimestamp: s.revokeTimestamp,
            cliffReleaseTimestamp: s.cliffReleaseTimestamp,
            releaseIntervalSecs: s.releaseIntervalSecs,
            timelock: s.timelock,
            initialUnlockBps: s.initialUnlockBps,
            cliffAmountBps: s.cliffAmountBps
        });
    }

    /**
     * @notice Transfers encrypted tokens to a recipient using the clone's vesting token.
     * @dev Transfers encrypted tokens to `to` using the clone's vesting token and returns
     * the encrypted handle produced by `confidentialTransfer`. ERC-7984 returns the full
     * amount on success or encrypted zero on insufficient balance, so callers that need
     * to keep reserve accounting in lockstep with actual token movement must capture this
     * return value; callers that only need "fire-and-forget" semantics may discard it.
     * @param to Destination address for the confidential token transfer.
     * @param amount Encrypted token amount to transfer.
     * @return transferred Encrypted handle returned by the ERC-7984 token (actual amount moved).
     */
    function _sendConfidentialTokens(address to, euint64 amount) internal returns (euint64 transferred) {
        (address token, , , , , ) = _readImmutableArgs();
        FHE.allowTransient(amount, token);
        transferred = IERC7984(token).confidentialTransfer(to, amount);
    }

    /**
     * @notice Adds an encrypted amount to a reserve counter with persistent ACL.
     * @dev Adds `amount` to an encrypted reserve counter with persistent ACL.
     * @param currentReserve Current encrypted reserve value (may be uninitialized).
     * @param amount Encrypted amount to add to the reserve.
     * @return Updated encrypted reserve with persistent ACL granted to this contract.
     */
    function _addToEncryptedReserve(euint128 currentReserve, euint128 amount) internal returns (euint128) {
        euint128 newReserve;
        if (FHE.isInitialized(currentReserve)) {
            newReserve = FHE.add(currentReserve, amount);
        } else {
            newReserve = amount;
        }
        FHE.allowThis(newReserve);
        return newReserve;
    }

    /**
     * @notice Subtracts an encrypted amount from a reserve counter, clamping to zero on underflow.
     * @dev Uses `FHE.ge` + `FHE.select` to prevent silent wrap-around underflow.
     * If `amount > currentReserve`, returns encrypted zero instead of ~2^128-1.
     * @param currentReserve Current encrypted reserve value.
     * @param amount Encrypted amount to subtract from the reserve.
     * @return Updated encrypted reserve with persistent ACL granted to this contract.
     */
    function _subtractFromEncryptedReserve(euint128 currentReserve, euint128 amount) internal returns (euint128) {
        ebool canSub = FHE.ge(currentReserve, amount);
        euint128 newReserve = FHE.select(canSub, FHE.sub(currentReserve, amount), FHE.asEuint128(0));
        FHE.allowThis(newReserve);
        return newReserve;
    }

    /**
     * @notice Subtracts an encrypted amount from a reserve counter in euint64 space.
     * @dev Functional clone of {_subtractFromEncryptedReserve} operating on euint64 inputs.
     * Used on the hot claim path to reduce FHE depth cost (ge₆₄ 152k vs ge₁₂₈ 218k,
     * sub₆₄ 162k vs sub₁₂₈ 260k), saving ~100k HCU depth per call. Safe because token
     * balances (and therefore reserves) fit in euint64 by the ERC-7984 contract.
     * @param currentReserve Current encrypted reserve value (as euint64).
     * @param amount Encrypted amount to subtract from the reserve (as euint64).
     * @return Updated encrypted reserve with persistent ACL granted to this contract.
     */
    function _subtractFromEncryptedReserve64(euint64 currentReserve, euint64 amount) internal returns (euint64) {
        ebool canSub = FHE.ge(currentReserve, amount);
        euint64 newReserve = FHE.select(canSub, FHE.sub(currentReserve, amount), FHE.asEuint64(0));
        FHE.allowThis(newReserve);
        return newReserve;
    }

    /**
     * @notice Sums encrypted values using a binary tree for O(log N) FHE depth.
     * @dev Binary tree sum for O(log N) FHE depth accumulation.
     * @param values Array of encrypted values to sum (modified in-place during recursion).
     * @param count Number of active elements in `values` to include in the sum.
     * @return Encrypted sum of the first `count` elements.
     */
    function _treeSum(euint128[] memory values, uint256 count) internal returns (euint128) {
        if (count == 1) return values[0];
        uint256 half = count / 2;
        for (uint256 i = 0; i < half; i++) {
            values[i] = FHE.add(values[i], values[i + half]);
        }
        if (count % 2 != 0) values[half - 1] = FHE.add(values[half - 1], values[count - 1]);
        return _treeSum(values, half);
    }
}
