// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

// FHEVM imports
import {FHE, ebool, euint64, euint128} from "@fhevm/solidity/lib/FHE.sol";
import {externalEuint64} from "encrypted-types/EncryptedTypes.sol";

// OpenZeppelin imports
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

// ERC7984 interface (vendored from @openzeppelin/confidential-contracts@0.3.1)
import {IERC7984} from "../interfaces/IERC7984.sol";

// Local imports
import {ConfidentialVestingManagerBase} from "./ConfidentialVestingManagerBase.sol";

/**
 * @title ConfidentialVestingManagerExtension
 * @author TokenOps
 * @notice Cold-path operations for the confidential vesting system: view functions, encrypted
 * getters, disclosure, revocation, admin/withdraw, fee management, and ownership transfers.
 * @dev Extension contract for {ConfidentialVestingManager}, providing cold-path operations.
 *
 * This contract is called via `DELEGATECALL` from the main contract's `fallback()` function.
 * It runs in the clone's storage and address context, so `msg.sender`, `address(this)`, and
 * all storage reads/writes operate on the clone — not on this contract's own deployment.
 *
 * Contains: view functions, encrypted getters, disclosure, revoke, admin/withdraw, fee
 * management, and ownership transfer functions.
 *
 * @custom:security-contact security@zama.ai
 */
contract ConfidentialVestingManagerExtension is ConfidentialVestingManagerBase {
    using SafeERC20 for IERC20;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    // ============================================================
    //                     PAUSE FUNCTIONS
    // ============================================================

    /**
     * @notice Pauses all user-facing operations (claim, partialClaim, transfers).
     * @dev Admin and role-gated functions remain operational during pause to allow
     * emergency fund recovery and management.
     *
     * Requirements:
     *
     * - The clone must have `PAUSABLE_ENABLED = 1` in its immutable args. Non-pausable
     *   clones revert with `PausableDisabled` before any role check runs.
     * - The caller must have the `PAUSER_ROLE`.
     *
     * Emits a {Paused} event.
     */
    function pause() external {
        (, , , , , bool pausableEnabled) = _readImmutableArgs();
        if (!pausableEnabled) revert PausableDisabled();
        _checkRole(PAUSER_ROLE);
        _pause();
    }

    /**
     * @notice Unpauses the contract, restoring normal operation.
     * @dev Requirements:
     *
     * - The clone must have `PAUSABLE_ENABLED = 1` in its immutable args. Non-pausable
     *   clones revert with `PausableDisabled` before any role check runs.
     * - The caller must have the `PAUSER_ROLE`.
     *
     * Emits an {Unpaused} event.
     */
    function unpause() external {
        (, , , , , bool pausableEnabled) = _readImmutableArgs();
        if (!pausableEnabled) revert PausableDisabled();
        _checkRole(PAUSER_ROLE);
        _unpause();
    }

    // ============================================================
    //                       VIEW FUNCTIONS
    // ============================================================

    /**
     * @notice Returns the full vesting schedule information for `vestingId`.
     * @dev Returns a {VestingInfo} struct containing all plaintext parameters. Returns zero values
     * if the vesting does not exist or has been cleaned up after completion.
     * @param vestingId The vesting schedule identifier.
     * @return The vesting schedule information as a {VestingInfo} struct.
     */
    function getVestingInfo(bytes32 vestingId) external view returns (VestingInfo memory) {
        MainStorage storage main = _getMainStorage();
        VestingIdentity storage id = main.vestingIdentity[vestingId];
        VestingSchedule storage s = main.vestingSchedule[vestingId];
        return
            VestingInfo({
                recipient: id.recipient,
                startTimestamp: s.startTimestamp,
                endTimestamp: s.endTimestamp,
                revokeTimestamp: s.revokeTimestamp,
                cliffReleaseTimestamp: s.cliffReleaseTimestamp,
                releaseIntervalSecs: s.releaseIntervalSecs,
                timelock: s.timelock,
                initialUnlockBps: s.initialUnlockBps,
                cliffAmountBps: s.cliffAmountBps,
                isRevocable: id.isRevocable
            });
    }

    /**
     * @notice Returns all recipient addresses that currently have active vestings.
     * @dev WARNING: This operation copies the entire array into memory, which can be expensive
     * for large recipient sets. Use {getAllRecipientsSliced} for paginated access.
     * @return The array of all recipient addresses with active vestings.
     */
    function getAllRecipients() external view returns (address[] memory) {
        MainStorage storage main = _getMainStorage();
        return _sliceAddresses(main.allRecipients, 0, main.allRecipients.length);
    }

    /**
     * @notice Returns the number of recipients that currently have active vestings.
     * @return The total number of active recipients.
     */
    function getAllRecipientsLength() external view returns (uint256) {
        return _getMainStorage().allRecipients.length;
    }

    /**
     * @notice Returns a paginated slice of the recipients array.
     * @param start The start index (inclusive).
     * @param end The end index (exclusive). Clamped to array length if out of bounds.
     * @return The sliced array of recipient addresses.
     */
    function getAllRecipientsSliced(uint256 start, uint256 end) external view returns (address[] memory) {
        MainStorage storage main = _getMainStorage();
        uint256 len = main.allRecipients.length;
        if (end > len) end = len;
        if (start >= end) return new address[](0);
        return _sliceAddresses(main.allRecipients, start, end);
    }

    /**
     * @notice Returns whether `account` currently has one or more active vestings.
     * @param account The address to check.
     * @return True if the account has one or more active vestings, false otherwise.
     */
    function isRecipient(address account) external view returns (bool) {
        return _getMainStorage().recipientSlot[account].exists;
    }

    /**
     * @notice Returns whether `splitVesting` is enabled for this clone.
     * @dev Reads the `SPLIT_ENABLED` immutable byte from the clone bytecode. The flag is
     * set once at deployment by {ConfidentialVestingFactory} and cannot be changed.
     * @return True iff {splitVesting} is callable on this clone, false otherwise.
     */
    function isSplitEnabled() external view returns (bool) {
        (, , , , bool splitEnabled, ) = _readImmutableArgs();
        return splitEnabled;
    }

    /**
     * @notice Returns whether pause/unpause are enabled for this clone.
     * @dev Reads the `PAUSABLE_ENABLED` immutable byte from the clone bytecode. The flag is
     * set once at deployment by {ConfidentialVestingFactory} and cannot be changed. When
     * `false`, {pause} and {unpause} revert with `PausableDisabled` and `PAUSER_ROLE` was
     * never granted by {ConfidentialVestingManager-initialize}.
     * @return True iff {pause}/{unpause} are callable on this clone, false otherwise.
     */
    function isPausable() external view returns (bool) {
        (, , , , , bool pausableEnabled) = _readImmutableArgs();
        return pausableEnabled;
    }

    /**
     * @notice Returns all vesting IDs belonging to `recipient`.
     * @dev WARNING: This operation copies the entire array into memory. Use
     * {getAllRecipientVestingsSliced} for paginated access.
     * @param recipient The recipient address.
     * @return The array of all vesting IDs belonging to the recipient.
     */
    function getAllRecipientVestings(address recipient) external view returns (bytes32[] memory) {
        bytes32[] storage vestings = _getMainStorage().recipientVestings[recipient];
        return _sliceBytes32(vestings, 0, vestings.length);
    }

    /**
     * @notice Returns the number of vestings belonging to `recipient`.
     * @param recipient The recipient address.
     * @return The number of vestings belonging to the recipient.
     */
    function getAllRecipientVestingsLength(address recipient) external view returns (uint256) {
        return _getMainStorage().recipientVestings[recipient].length;
    }

    /**
     * @notice Returns a paginated slice of the vesting IDs belonging to `recipient`.
     * @param recipient The recipient address.
     * @param start The start index (inclusive).
     * @param end The end index (exclusive). Clamped to array length if out of bounds.
     * @return The sliced array of vesting IDs.
     */
    function getAllRecipientVestingsSliced(
        address recipient,
        uint256 start,
        uint256 end
    ) external view returns (bytes32[] memory) {
        bytes32[] storage vestings = _getMainStorage().recipientVestings[recipient];
        uint256 len = vestings.length;
        if (end > len) end = len;
        if (start >= end) return new bytes32[](0);
        return _sliceBytes32(vestings, start, end);
    }

    /**
     * @notice Returns the pending transfer details for `vestingId`.
     * @dev Returns `(address(0), 0, 0)` if no transfer is pending.
     * @param vestingId The vesting schedule identifier.
     * @return newRecipient The proposed new recipient.
     * @return initiatedAt The timestamp when the transfer was initiated.
     * @return expiresAt The timestamp after which the transfer can no longer be accepted.
     */
    function getPendingVestingTransfer(
        bytes32 vestingId
    ) external view returns (address newRecipient, uint48 initiatedAt, uint48 expiresAt) {
        PendingTransfer storage pending = _getMainStorage().pendingTransfers[vestingId];
        return (pending.newRecipient, pending.initiatedAt, pending.expiresAt);
    }

    /**
     * @notice Returns the current maximum batch size for {batchCreateVesting}.
     * @return The maximum number of vestings that can be created in a single batch.
     */
    function maxBatchSize() external view returns (uint64) {
        return _getMainStorage().maxBatchSize;
    }

    /**
     * @notice Returns the current maximum batch size for {batchRevokeVesting}.
     * @return The maximum number of vestings that can be revoked in a single batch.
     */
    function maxRevokeBatchSize() external view returns (uint64) {
        return _getMainStorage().maxRevokeBatchSize;
    }

    // ============================================================
    //                  ENCRYPTED VIEW FUNCTIONS
    // ============================================================

    /**
     * @notice Returns the total vested amount at `timestamp` for `vestingId`.
     * @dev This function performs FHE operations and is therefore not a `view` function. The
     * caller is granted persistent ACL access to decrypt the returned handle.
     *
     * NOTE: Only the vesting `recipient` can call this function. This prevents unauthorized
     * parties from generating new encrypted handles and accumulating ACL entries.
     *
     * @param vestingId The vesting schedule identifier.
     * @param timestamp The timestamp to calculate vesting for.
     * @return The encrypted total vested amount at the given timestamp.
     */
    function getVestedAmount(bytes32 vestingId, uint48 timestamp) external returns (euint128) {
        _checkRecipient(vestingId);
        euint128 result = _resolveEncryptedAmount(vestingId, DisclosureType.VestedAmount, timestamp);
        FHE.allowThis(result);
        FHE.allow(result, msg.sender);
        return result;
    }

    /**
     * @notice Returns the currently claimable amount for `vestingId` (vested minus already
     * claimed).
     * @dev This function performs FHE operations and is therefore not a `view` function. The
     * caller is granted persistent ACL access to decrypt the returned handle.
     *
     * NOTE: Only the vesting `recipient` can call this function.
     *
     * @param vestingId The vesting schedule identifier.
     * @return The encrypted claimable amount (vested minus already claimed).
     */
    function getClaimableAmount(bytes32 vestingId) external returns (euint128) {
        _checkRecipient(vestingId);
        euint128 result = _resolveEncryptedAmount(vestingId, DisclosureType.ClaimableAmount, uint48(block.timestamp));
        FHE.allowThis(result);
        FHE.allow(result, msg.sender);
        return result;
    }

    /**
     * @notice Returns the total encrypted allocation for `vestingId`.
     * @dev This function performs FHE operations and is therefore not a `view` function. The
     * caller is granted persistent ACL access to decrypt the returned handle.
     *
     * NOTE: Only the vesting `recipient` can call this function.
     *
     * @param vestingId The vesting schedule identifier.
     * @return The encrypted total allocation for the vesting schedule.
     */
    function getTotalAllocation(bytes32 vestingId) external returns (euint128) {
        _checkRecipient(vestingId);
        euint128 result = _resolveEncryptedAmount(vestingId, DisclosureType.TotalAllocation, 0);
        FHE.allowThis(result);
        FHE.allow(result, msg.sender);
        return result;
    }

    /**
     * @notice Returns the cumulative settled amount for `vestingId`.
     * @dev The settled amount is the accounting baseline above which new claims are calculated.
     * After a split, child positions inherit a proportional share of the parent's settled amount.
     *
     * Loads the stored encrypted handle (0 FHE ops) and grants the caller persistent ACL access.
     *
     * NOTE: Only the vesting `recipient` can call this function.
     *
     * @param vestingId The vesting schedule identifier.
     * @return The encrypted cumulative settled amount for the vesting schedule.
     */
    function getSettledAmount(bytes32 vestingId) external returns (euint128) {
        _checkRecipient(vestingId);
        euint128 result = _resolveEncryptedAmount(vestingId, DisclosureType.SettledAmount, 0);
        FHE.allowThis(result);
        FHE.allow(result, msg.sender);
        return result;
    }

    // ============================================================
    //              ADMIN ENCRYPTED VIEW FUNCTIONS
    // ============================================================

    /**
     * @notice Returns the total vested amount at `timestamp` for `vestingId`.
     * @dev Admin-only variant of {getVestedAmount}. Requires {DISCLOSURE_ADMIN_ROLE}.
     * @param vestingId The vesting schedule identifier.
     * @param timestamp The timestamp to calculate vesting for.
     * @return The encrypted total vested amount at the given timestamp.
     */
    function adminGetVestedAmount(
        bytes32 vestingId,
        uint48 timestamp
    ) external onlyRole(DISCLOSURE_ADMIN_ROLE) returns (euint128) {
        _checkVestingExists(vestingId);
        euint128 result = _resolveEncryptedAmount(vestingId, DisclosureType.VestedAmount, timestamp);
        FHE.allowThis(result);
        FHE.allow(result, msg.sender);
        return result;
    }

    /**
     * @notice Returns the currently claimable amount for `vestingId`.
     * @dev Admin-only variant of {getClaimableAmount}. Requires {DISCLOSURE_ADMIN_ROLE}.
     * @param vestingId The vesting schedule identifier.
     * @return The encrypted claimable amount (vested minus already claimed).
     */
    function adminGetClaimableAmount(bytes32 vestingId) external onlyRole(DISCLOSURE_ADMIN_ROLE) returns (euint128) {
        _checkVestingExists(vestingId);
        euint128 result = _resolveEncryptedAmount(vestingId, DisclosureType.ClaimableAmount, uint48(block.timestamp));
        FHE.allowThis(result);
        FHE.allow(result, msg.sender);
        return result;
    }

    /**
     * @notice Returns the total encrypted allocation for `vestingId`.
     * @dev Admin-only variant of {getTotalAllocation}. Requires {DISCLOSURE_ADMIN_ROLE}.
     * @param vestingId The vesting schedule identifier.
     * @return The encrypted total allocation for the vesting schedule.
     */
    function adminGetTotalAllocation(bytes32 vestingId) external onlyRole(DISCLOSURE_ADMIN_ROLE) returns (euint128) {
        _checkVestingExists(vestingId);
        euint128 result = _resolveEncryptedAmount(vestingId, DisclosureType.TotalAllocation, 0);
        FHE.allowThis(result);
        FHE.allow(result, msg.sender);
        return result;
    }

    /**
     * @notice Returns the cumulative settled amount for `vestingId`.
     * @dev Admin-only variant of {getSettledAmount}. Requires {DISCLOSURE_ADMIN_ROLE}.
     * @param vestingId The vesting schedule identifier.
     * @return The encrypted cumulative settled amount for the vesting schedule.
     */
    function adminGetSettledAmount(bytes32 vestingId) external onlyRole(DISCLOSURE_ADMIN_ROLE) returns (euint128) {
        _checkVestingExists(vestingId);
        euint128 result = _resolveEncryptedAmount(vestingId, DisclosureType.SettledAmount, 0);
        FHE.allowThis(result);
        FHE.allow(result, msg.sender);
        return result;
    }

    /**
     * @notice Returns the manager's current encrypted ERC-7984 token balance.
     * @dev Admin-only monitoring view: fetches `confidentialBalanceOf(this)` from the vesting
     * token and grants persistent ACL to both this contract and the caller so the handle is
     * decryptable via the relayer. Requires {DISCLOSURE_ADMIN_ROLE}.
     *
     * @return The encrypted manager balance handle.
     */
    function adminGetTokenBalance() external onlyRole(DISCLOSURE_ADMIN_ROLE) returns (euint64) {
        (address token, , , , , ) = _readImmutableArgs();
        euint64 balance = IERC7984(token).confidentialBalanceOf(address(this));
        FHE.allowThis(balance);
        FHE.allow(balance, msg.sender);
        return balance;
    }

    // ============================================================
    //                   DISCLOSURE FUNCTIONS
    // ============================================================

    /**
     * @notice Discloses an arbitrary encrypted handle to a third party.
     * @dev Grants persistent FHE ACL access on `handle` to `party`. Two gates apply:
     *
     * 1. Caller gate (anti-theft): non-admin callers must already hold sender ACL on `handle`
     *    (verified via `FHE.isSenderAllowed`). {DISCLOSURE_ADMIN_ROLE} holders bypass this gate.
     * 2. Contract gate (anti-oracle): this contract must itself hold ACL on `handle`. This gate
     *    is enforced transitively by `FHE.allow`, which reverts with `SenderNotAllowed` if the
     *    manager lacks ACL (see the FHEVM ACL contract). The manager cannot be used to disclose
     *    handles produced by unrelated contracts, even by admins.
     *
     * Use this for historical handles (e.g. past claim transfer amounts) not covered by the
     * vesting-specific disclosure functions.
     *
     * Requirements:
     *
     * - `party` cannot be the zero address.
     * - Non-admin callers must have FHE sender ACL on `handle`.
     * - The contract must have FHE ACL on `handle` (enforced by the underlying `FHE.allow`).
     *
     * Emits a {HandleDisclosedToParty} event.
     *
     * @param handle The encrypted handle to disclose.
     * @param party The address to grant decrypt access to.
     */
    function discloseHandleToParty(euint128 handle, address party) external {
        euint128[] memory handles = new euint128[](1);
        handles[0] = handle;
        _batchDiscloseHandles(handles, party);
    }

    /**
     * @notice Batch variant of {discloseHandleToParty}. Grants persistent FHE ACL access on
     * each handle to `party` in a single transaction.
     * @dev Applies the same caller and contract gates as {discloseHandleToParty} to every entry
     * in `handles`. The batch reverts on the first entry that fails either gate; no partial
     * disclosures are persisted.
     *
     * Requirements:
     *
     * - `party` cannot be the zero address.
     * - `handles` must not be empty.
     * - Non-admin callers must have FHE sender ACL on every entry in `handles`.
     * - The contract must have FHE ACL on every entry in `handles`.
     *
     * Emits a {HandleDisclosedToParty} event per handle.
     *
     * @param handles The encrypted handles to disclose.
     * @param party The address to grant decrypt access to.
     */
    function batchDiscloseHandlesToParty(euint128[] calldata handles, address party) external {
        _batchDiscloseHandles(handles, party);
    }

    /**
     * @notice Discloses a vesting-specific encrypted amount to a third party.
     * @dev The caller must be the vesting `recipient`. Grants persistent FHE ACL access on the
     * specified amount to `party`.
     *
     * For `TotalAllocation` and `SettledAmount`, the stored handle is used (0 FHE ops).
     * For `VestedAmount` and `ClaimableAmount`, the value is computed at `block.timestamp`.
     *
     * Requirements:
     *
     * - The caller must be the vesting `recipient`.
     * - `party` cannot be the zero address.
     *
     * Emits an {AmountDisclosed} event.
     *
     * @param vestingId The vesting schedule identifier.
     * @param party The address to grant decrypt access to.
     * @param disclosureType The type of encrypted amount to disclose.
     * @return The encrypted handle that was disclosed to the party.
     */
    function discloseToParty(
        bytes32 vestingId,
        address party,
        DisclosureType disclosureType
    ) external returns (euint128) {
        _checkRecipient(vestingId);
        bytes32[] memory ids = new bytes32[](1);
        DisclosureType[] memory types = new DisclosureType[](1);
        ids[0] = vestingId;
        types[0] = disclosureType;
        return _batchDiscloseToParty(ids, types, party)[0];
    }

    /**
     * @notice Batch variant of {discloseToParty}. Discloses multiple vesting amounts to a
     * third party in a single transaction.
     * @dev Uses parallel arrays: `vestingIds[i]` is disclosed with `disclosureTypes[i]`.
     *
     * Requirements:
     *
     * - The caller must be the `recipient` for each `vestingIds[i]`.
     * - `vestingIds` and `disclosureTypes` must have equal length.
     * - Arrays must not be empty.
     * - `party` cannot be the zero address.
     *
     * Emits an {AmountDisclosed} event per disclosure.
     *
     * @param vestingIds The vesting schedule identifiers.
     * @param disclosureTypes The disclosure type for each vesting.
     * @param party The address to grant decrypt access to.
     * @return The array of encrypted handles that were disclosed to the party.
     */
    function batchDiscloseToParty(
        bytes32[] calldata vestingIds,
        DisclosureType[] calldata disclosureTypes,
        address party
    ) external returns (euint128[] memory) {
        uint256 count = vestingIds.length;
        for (uint256 i = 0; i < count; i++) {
            _checkRecipient(vestingIds[i]);
        }
        return _batchDiscloseToParty(vestingIds, disclosureTypes, party);
    }

    /**
     * @notice Discloses a vesting-specific encrypted amount to a third party (admin variant).
     * @dev Requires {DISCLOSURE_ADMIN_ROLE}. Otherwise identical to {discloseToParty}.
     *
     * Requirements:
     *
     * - The caller must have the {DISCLOSURE_ADMIN_ROLE}.
     * - The vesting must exist.
     * - `party` cannot be the zero address.
     *
     * Emits an {AmountDisclosed} event.
     *
     * @param vestingId The vesting schedule identifier.
     * @param party The address to grant decrypt access to.
     * @param disclosureType The type of encrypted amount to disclose.
     * @return The encrypted handle that was disclosed to the party.
     */
    function adminDiscloseToParty(
        bytes32 vestingId,
        address party,
        DisclosureType disclosureType
    ) external onlyRole(DISCLOSURE_ADMIN_ROLE) returns (euint128) {
        _checkVestingExists(vestingId);
        bytes32[] memory ids = new bytes32[](1);
        DisclosureType[] memory types = new DisclosureType[](1);
        ids[0] = vestingId;
        types[0] = disclosureType;
        return _batchDiscloseToParty(ids, types, party)[0];
    }

    /**
     * @notice Batch variant of {adminDiscloseToParty}. Requires {DISCLOSURE_ADMIN_ROLE}.
     * @dev Requirements:
     *
     * - The caller must have the {DISCLOSURE_ADMIN_ROLE}.
     * - Each vesting must exist.
     * - `vestingIds` and `disclosureTypes` must have equal length.
     * - Arrays must not be empty.
     * - `party` cannot be the zero address.
     *
     * Emits an {AmountDisclosed} event per disclosure.
     *
     * @param vestingIds The vesting schedule identifiers.
     * @param disclosureTypes The disclosure type for each vesting.
     * @param party The address to grant decrypt access to.
     * @return The array of encrypted handles that were disclosed to the party.
     */
    function adminBatchDiscloseToParty(
        bytes32[] calldata vestingIds,
        DisclosureType[] calldata disclosureTypes,
        address party
    ) external onlyRole(DISCLOSURE_ADMIN_ROLE) returns (euint128[] memory) {
        uint256 count = vestingIds.length;
        for (uint256 i = 0; i < count; i++) {
            _checkVestingExists(vestingIds[i]);
        }
        return _batchDiscloseToParty(vestingIds, disclosureTypes, party);
    }

    // ============================================================
    //                     REVOKE FUNCTIONS
    // ============================================================

    /**
     * @notice Revokes an active vesting schedule at the current `block.timestamp`.
     * @dev After revocation, the recipient can still claim tokens vested up to the revocation
     * timestamp. Unvested tokens are released from reserves and become available for
     * withdrawal via {withdrawAdmin}.
     *
     * Requirements:
     *
     * - The caller must have the `REVOKER_ROLE`.
     * - The vesting must exist.
     * - The vesting must not have been previously revoked.
     * - The vesting must have been created with `isRevocable = true`.
     * - The vesting must not have ended (`block.timestamp < endTimestamp`).
     *
     * Emits a {VestingRevoked} event.
     *
     * @param vestingId The vesting schedule to revoke.
     */
    function revokeVesting(bytes32 vestingId) external {
        _checkRole(REVOKER_ROLE);
        bytes32[] memory ids = new bytes32[](1);
        ids[0] = vestingId;
        _batchRevoke(ids);
    }

    /**
     * @notice Revokes multiple active vesting schedules atomically in a single transaction.
     * @dev Each vesting undergoes the same validation as {revokeVesting}. Unvested amounts are
     * accumulated via binary tree sum (`O(log N)` FHE depth) and released from reserves in
     * a single FHE subtraction. The entire batch reverts if any single vesting fails validation.
     *
     * Requirements:
     *
     * - The caller must have the `REVOKER_ROLE`.
     * - `vestingIds` must not be empty.
     * - `vestingIds.length` must not exceed {maxRevokeBatchSize}.
     * - `vestingIds` must be sorted in strictly ascending uint256 order (no duplicates).
     * - Each vesting must exist, not be already revoked, be revocable, and not have ended.
     *
     * Emits a {VestingRevoked} event for each revoked vesting.
     *
     * @param vestingIds The vesting schedules to revoke.
     */
    function batchRevokeVesting(bytes32[] calldata vestingIds) external {
        _checkRole(REVOKER_ROLE);
        uint256 count = vestingIds.length;
        if (count == 0) revert EmptyBatch();
        if (count > _getMainStorage().maxRevokeBatchSize) revert BatchTooLarge();

        // Verify strictly ascending order (O(n) duplicate + sort check)
        for (uint256 i = 1; i < count; i++) {
            if (vestingIds[i] <= vestingIds[i - 1]) revert VestingIdsNotStrictlyAsc();
        }

        _batchRevoke(vestingIds);
    }

    // ============================================================
    //                     ADMIN FUNCTIONS
    // ============================================================

    /**
     * @notice Updates the maximum batch size for {batchCreateVesting}.
     * @dev Requirements:
     *
     * - The caller must have the `DEFAULT_ADMIN_ROLE`.
     * - `newMax` must be greater than zero.
     *
     * Emits a {MaxBatchSizeUpdated} event.
     *
     * @param newMax The new maximum batch size.
     */
    function setMaxBatchSize(uint64 newMax) external {
        _checkRole(DEFAULT_ADMIN_ROLE);
        if (newMax == 0) revert InvalidMaxBatchSize();
        MainStorage storage main = _getMainStorage();
        uint64 oldMax = main.maxBatchSize;
        main.maxBatchSize = newMax;
        emit MaxBatchSizeUpdated(oldMax, newMax);
    }

    /**
     * @notice Updates the maximum batch size for {batchRevokeVesting}.
     * @dev Requirements:
     *
     * - The caller must have the `DEFAULT_ADMIN_ROLE`.
     * - `newMax` must be greater than zero.
     *
     * Emits a {MaxRevokeBatchSizeUpdated} event.
     *
     * @param newMax The new maximum revoke batch size.
     */
    function setMaxRevokeBatchSize(uint64 newMax) external {
        _checkRole(DEFAULT_ADMIN_ROLE);
        if (newMax == 0) revert InvalidMaxBatchSize();
        MainStorage storage main = _getMainStorage();
        uint64 oldMax = main.maxRevokeBatchSize;
        main.maxRevokeBatchSize = newMax;
        emit MaxRevokeBatchSizeUpdated(oldMax, newMax);
    }

    /**
     * @notice Withdraws unreserved tokens from the contract.
     * @dev The effective withdrawal amount is capped at the available balance:
     * `balance - numTokensReservedForVesting - numTokensReservedForFee`.
     * If the requested amount exceeds the available balance, the available amount is
     * transferred instead (no revert).
     *
     * Requirements:
     *
     * - The caller must have the `WITHDRAWER_ROLE`.
     *
     * Emits an {AdminWithdrawal} event.
     *
     * @param encryptedAmount The encrypted amount to withdraw.
     * @param inputProof The FHE input proof.
     */
    function withdrawAdmin(externalEuint64 encryptedAmount, bytes calldata inputProof) external nonReentrant {
        _checkRole(WITHDRAWER_ROLE);
        euint64 requestedAmount = FHE.fromExternal(encryptedAmount, inputProof);

        euint64 available = _getAvailableBalance();
        euint64 withdrawAmount = FHE.min(requestedAmount, available);

        // Capture the ERC-7984 returned handle (actual amount moved — encrypted zero on
        // insufficient balance). ERC-7984 `_update` already grants persistent decrypt ACL
        // on the returned handle to `from` (this contract) and `to` (msg.sender here),
        // so the emitted event is decryptable by the withdrawer without extra FHE.allow.
        euint64 actualTransferred = _sendConfidentialTokens(msg.sender, withdrawAmount);

        emit AdminWithdrawal(msg.sender, actualTransferred);
    }

    /**
     * @notice Recovers accidentally sent ERC-20 tokens from the contract.
     * @dev Transfers the entire balance of the specified `token` to `to`. Cannot be used
     * to withdraw the vesting token itself.
     *
     * Requirements:
     *
     * - The caller must have the `WITHDRAWER_ROLE`.
     * - `token` must not be the vesting distribution token ({TOKEN_ADDRESS}).
     *
     * Emits an {OtherTokenWithdrawal} event.
     *
     * @param token The ERC-20 token address to recover.
     * @param to The recipient address.
     */
    function withdrawOtherToken(address token, address to) external nonReentrant {
        _checkRole(WITHDRAWER_ROLE);
        _validateOtherTokenWithdraw(token, to);
        uint256 balance = IERC20(token).balanceOf(address(this));

        emit OtherTokenWithdrawal(token, to, balance);

        IERC20(token).safeTransfer(to, balance);
    }

    /**
     * @notice Recovers accidentally sent ERC-7984 confidential tokens from the contract.
     * @dev Transfers the entire confidential balance of the specified `token` to `to`. Cannot
     * be used to withdraw the vesting token itself.
     *
     * Requirements:
     *
     * - The caller must have the `WITHDRAWER_ROLE`.
     * - `token` must not be the vesting distribution token ({TOKEN_ADDRESS}).
     *
     * Emits an {OtherConfidentialTokenWithdrawal} event.
     *
     * @param token The ERC-7984 token address to recover.
     * @param to The recipient address.
     */
    function withdrawOtherConfidentialToken(address token, address to) external nonReentrant {
        _checkRole(WITHDRAWER_ROLE);
        _validateOtherTokenWithdraw(token, to);
        euint64 balance = IERC7984(token).confidentialBalanceOf(address(this));

        emit OtherConfidentialTokenWithdrawal(token, to, balance);

        // No FHE.allowTransient needed — the token already has ACL on its own balance handle
        // returned by confidentialBalanceOf. Granting additional ACL to an untrusted token
        // would violate the minimal-permissions principle (FHEVM security guideline).
        IERC7984(token).confidentialTransfer(to, balance);
    }

    // ============================================================
    //                       FEE FUNCTIONS
    // ============================================================

    /**
     * @notice Withdraws collected ETH gas fees from the contract.
     * @dev Only callable on managers with `FeeType.Gas`. Fees accumulate from recipient {claim}
     * and {adminClaim} calls that include `msg.value`.
     *
     * Requirements:
     *
     * - The caller must have the `FEE_COLLECTOR_ROLE`.
     * - The manager must use `FeeType.Gas`.
     *
     * Emits a {GasFeeWithdrawal} event.
     *
     * @param to The address to receive the ETH fees.
     * @param amount The amount of ETH to withdraw.
     */
    function withdrawGasFee(address to, uint256 amount) external nonReentrant {
        _checkRole(FEE_COLLECTOR_ROLE);
        if (to == address(0)) revert InvalidRecipient();

        emit GasFeeWithdrawal(to, amount);

        (bool success, ) = to.call{value: amount}("");
        if (!success) revert TransferFailed();
    }

    /**
     * @notice Withdraws collected token fees from the contract.
     * @dev Only callable on managers with `FeeType.DistributionToken`. Token fees accumulate as
     * a percentage (in basis points) deducted from each {claim}.
     *
     * The withdrawal amount is capped at the available fee reserve to prevent underflow.
     * Reserve accounting is gated on the encrypted return value of `confidentialTransfer`:
     * ERC-7984 can return encrypted zero on insufficient balance without reverting, so the
     * fee reserve is only decremented when the transfer actually moved tokens, and the
     * emitted event carries the transferred handle (not the requested amount) to keep
     * telemetry aligned with real movement. Breaks CEI by transferring before updating
     * state — `nonReentrant` prevents a malicious token from re-entering this path.
     *
     * Requirements:
     *
     * - The caller must have the `FEE_COLLECTOR_ROLE`.
     * - The manager must use `FeeType.DistributionToken`.
     * - `to` cannot be the zero address.
     *
     * Emits a {TokenFeeWithdrawal} event.
     *
     * @param to The address to receive the token fees.
     * @param encryptedAmount The encrypted amount to withdraw.
     * @param inputProof The FHE input proof.
     */
    function withdrawTokenFee(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external nonReentrant {
        _checkRole(FEE_COLLECTOR_ROLE);
        if (to == address(0)) revert InvalidRecipient();
        (, uint8 feeType, , , , ) = _readImmutableArgs();
        if (feeType != uint8(FeeType.DistributionToken)) revert TransferFailed();

        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);

        // Cap at available fee reserve
        EncryptedStorage storage enc = _getEncryptedStorage();
        euint64 availableFee = FHE.asEuint64(enc.numTokensReservedForFee);
        euint64 withdrawAmount = FHE.min(amount, availableFee);

        // Execute transfer and capture the encrypted returned value. ERC-7984's _update
        // grants persistent ACL on the returned handle to `from` (this contract) and
        // `to`. When the fee collector routes fees to a different address, also grant
        // ACL to `msg.sender` so they can decrypt the emitted event handle for
        // off-chain reconciliation.
        euint64 actualTransferred = _sendConfidentialTokens(to, withdrawAmount);
        if (to != msg.sender) FHE.allow(actualTransferred, msg.sender);

        ebool transferSucceeded = FHE.ne(actualTransferred, uint64(0));

        // Gate the reserve decrement on transfer success: if the transfer returned
        // encrypted zero, the reserve stays untouched so the fee collector can retry.
        // Select in euint64 space and cast once — cheaper than two euint128 casts plus
        // a euint128 select (select₆₄ ~130k HCU vs select₁₂₈ ~220k, skips the hot-path
        // cast on withdrawAmount).
        euint128 reserveDelta = FHE.asEuint128(FHE.select(transferSucceeded, withdrawAmount, FHE.asEuint64(0)));
        enc.numTokensReservedForFee = _subtractFromEncryptedReserve(enc.numTokensReservedForFee, reserveDelta);

        emit TokenFeeWithdrawal(to, actualTransferred);
    }

    /**
     * @notice Transfers the `FEE_COLLECTOR_ROLE` to a new address.
     * @dev The FEE_COLLECTOR_ROLE is self-administered, so only the current fee collector can
     * call this function. The role is atomically revoked from the caller and granted to
     * `newCollector`.
     *
     * Requirements:
     *
     * - The caller must have the `FEE_COLLECTOR_ROLE`.
     * - `newCollector` cannot be the zero address.
     * - `newCollector` cannot be the caller; transferring to self would no-op the grant and
     *   then revoke the caller, emptying a self-administered role with no recovery path.
     *
     * @param newCollector The address to receive the fee collector role.
     */
    function transferFeeCollectorRole(address newCollector) external {
        _checkRole(FEE_COLLECTOR_ROLE);
        if (newCollector == address(0)) revert InvalidFeeCollector();
        if (newCollector == msg.sender) revert RedundantRoleTransfer();
        _grantRole(FEE_COLLECTOR_ROLE, newCollector);
        _revokeRole(FEE_COLLECTOR_ROLE, msg.sender);
    }

    // ============================================================
    //                  OWNERSHIP TRANSFER FUNCTIONS
    // ============================================================

    /**
     * @notice Initiates a two-step ownership transfer for a vesting schedule.
     * @dev The transfer is not finalized until the `newRecipient` calls {acceptVestingTransfer}.
     * Only one transfer can be pending per vesting at a time.
     *
     * Requirements:
     *
     * - The caller must be the vesting `recipient`.
     * - `newRecipient` cannot be the zero address.
     * - `newRecipient` cannot be the current recipient.
     * - `transferDurationSeconds` must be greater than zero.
     * - No transfer must already be pending for this vesting.
     *
     * Emits a {VestingTransferInitiated} event.
     *
     * @param vestingId The vesting schedule to transfer.
     * @param newRecipient The proposed new recipient.
     * @param transferDurationSeconds Duration in seconds after which the transfer expires.
     */
    function initiateVestingTransfer(
        bytes32 vestingId,
        address newRecipient,
        uint48 transferDurationSeconds
    ) external whenNotPaused {
        _checkRecipient(vestingId);
        _validateTransferRecipient(newRecipient);
        if (transferDurationSeconds == 0) revert InvalidTransferDuration();

        MainStorage storage main = _getMainStorage();
        if (main.pendingTransfers[vestingId].newRecipient != address(0)) revert TransferAlreadyPending();

        main.pendingTransfers[vestingId] = PendingTransfer({
            newRecipient: newRecipient,
            initiatedAt: uint48(block.timestamp),
            expiresAt: uint48(block.timestamp) + transferDurationSeconds
        });

        emit VestingTransferInitiated(vestingId, msg.sender, newRecipient);
    }

    /**
     * @notice Accepts a pending ownership transfer for a vesting schedule.
     * @dev IMPORTANT: The FHEVM ACL is append-only. After transfer, the old recipient retains
     * persistent decrypt access to historical encrypted handles (vestingAmount, settledAmount).
     * This is acceptable because they already knew their allocation and cannot claim tokens.
     *
     * Requirements:
     *
     * - The caller must be the `newRecipient` of the pending transfer.
     * - The transfer must not have expired (`block.timestamp <= expiresAt`).
     *
     * Emits a {VestingTransferAccepted} event.
     *
     * @param vestingId The vesting schedule to accept.
     */
    function acceptVestingTransfer(bytes32 vestingId) external nonReentrant whenNotPaused {
        MainStorage storage main = _getMainStorage();
        PendingTransfer storage pending = main.pendingTransfers[vestingId];

        if (pending.newRecipient != msg.sender) revert NotPendingRecipient();
        if (block.timestamp > pending.expiresAt) revert TransferExpired();

        address oldRecipient = main.vestingIdentity[vestingId].recipient;
        _executeVestingTransfer(vestingId, oldRecipient, msg.sender);

        delete main.pendingTransfers[vestingId];

        emit VestingTransferAccepted(vestingId, oldRecipient, msg.sender);
    }

    /**
     * @notice Cancels a pending ownership transfer for a vesting schedule.
     * @dev Requirements:
     *
     * - The caller must be the current vesting `recipient`.
     * - A transfer must be pending for this vesting.
     *
     * Emits a {VestingTransferCancelled} event.
     *
     * @param vestingId The vesting schedule to cancel the transfer for.
     */
    function cancelVestingTransfer(bytes32 vestingId) external {
        _checkRecipient(vestingId);
        MainStorage storage main = _getMainStorage();
        if (main.pendingTransfers[vestingId].newRecipient == address(0)) revert NoPendingTransfer();

        delete main.pendingTransfers[vestingId];

        emit VestingTransferCancelled(vestingId);
    }

    /**
     * @notice Transfers vesting ownership directly without a two-step process.
     * @dev Intended for smart contract recipients that cannot participate in the two-step
     * {initiateVestingTransfer} / {acceptVestingTransfer} flow.
     *
     * WARNING: Unlike {initiateVestingTransfer}, this function transfers ownership immediately
     * without confirmation from `newOwner`. Ensure the target address can interact with this
     * contract.
     *
     * Requirements:
     *
     * - The caller must be the current vesting `recipient`.
     * - `newOwner` cannot be the zero address.
     * - `newOwner` cannot be the current recipient.
     *
     * Emits a {VestingTransferAccepted} event.
     *
     * @param vestingId The vesting schedule to transfer.
     * @param newOwner The new owner address.
     */
    function directVestingTransfer(bytes32 vestingId, address newOwner) external nonReentrant whenNotPaused {
        _checkRecipient(vestingId);
        _validateTransferRecipient(newOwner);

        // Clear any pending two-step transfer to prevent stale acceptVestingTransfer
        delete _getMainStorage().pendingTransfers[vestingId];

        _executeVestingTransfer(vestingId, msg.sender, newOwner);

        emit VestingTransferAccepted(vestingId, msg.sender, newOwner);
    }

    // ============================================================
    //                   SPLIT VESTING FUNCTION
    // ============================================================

    /**
     * @notice Splits a vesting position into two child positions using a blinded factor `N/D`.
     * @dev The original position retains the `N/D` fraction of both `totalAllocation` and
     * `settledAmount`. The new position receives the remainder via subtraction, absorbing
     * any rounding dust. Both child positions inherit the original schedule (timing, BPS,
     * revocation state).
     *
     * The encrypted numerator `N` keeps the split ratio confidential. The plaintext
     * denominator `D` reveals only the maximum precision of the ratio (e.g. `D = 10000`
     * reveals basis-point granularity).
     *
     * Rounding behavior: because `origAlloc`, `origSettled`, and per-child `vested(T)` are each
     * computed via independent floor-divisions, one child can end up with `vested(child, T) > settled(child)`
     * or `settled(child) > vested(child, T)` by at most one smallest token unit per split. In the
     * first direction, that unit is immediately claimable by the child; in the second, the guard
     * in `_calculateClaimable` (`FHE.select(FHE.ge(vested, settled), ...)`) returns 0 and the
     * discrepancy self-heals at the next vesting tick. Total allocation and total settled are
     * conserved exactly across the split (`origAlloc + newAlloc == totalAlloc`,
     * `origSettled + newSettled == parentSettled`), so no tokens are created or destroyed; the
     * full `totalAllocation` remains claimable across the two positions by the end of vesting.
     * This residual dust is bounded by `O(1/denominator)` per split (≥1e-4 for the enforced
     * minimum denominator) and is accepted as a known rounding artifact (OZ audit N-04).
     *
     * No reentrancy guard needed: this function makes no external calls.
     * No reserve update needed: `origAlloc + newAlloc == totalAlloc` exactly (by subtraction).
     *
     * Requirements:
     *
     * - The caller must be the vesting `recipient`.
     * - The contract must not be paused.
     * - The vesting must exist.
     * - The vesting must not be revoked.
     * - `denominator` must be at least {MIN_SPLIT_DENOMINATOR} (10000).
     * - `newRecipient` cannot be the zero address.
     *
     * Emits a {VestingSplit} event.
     *
     * @param vestingId The vesting schedule to split.
     * @param encryptedNumerator The encrypted numerator `N` (ERC-7984 `externalEuint64`).
     * @param inputProof The FHE input proof binding the ciphertext to the caller.
     * @param denominator The plaintext denominator `D`.
     * @param newRecipient The recipient of the new (remainder) position.
     * @return newVestingId The unique identifier for the newly created child position.
     */
    function splitVesting(
        bytes32 vestingId,
        externalEuint64 encryptedNumerator,
        bytes calldata inputProof,
        uint128 denominator,
        address newRecipient
    ) external whenNotPaused returns (bytes32 newVestingId) {
        (, , , , bool splitEnabled, ) = _readImmutableArgs();
        if (!splitEnabled) revert SplitDisabled();
        _checkRecipient(vestingId);
        if (_getMainStorage().vestingSchedule[vestingId].revokeTimestamp != 0) revert VestingAlreadyRevoked();
        if (denominator < MIN_SPLIT_DENOMINATOR) revert InvalidSplitDenominator();
        if (newRecipient == address(0)) revert InvalidRecipient();

        euint128 N128 = FHE.asEuint128(FHE.fromExternal(encryptedNumerator, inputProof));

        // Apply N/D ratio to original position, get remainders for child
        (euint128 newAlloc, euint128 newSettled) = _computeSplitAmounts(vestingId, N128, denominator);

        // origAlloc was persisted by _computeSplitAmounts; cache for event
        euint128 origAlloc = _getEncryptedStorage().vestingAmount[vestingId];

        _createChildVesting(vestingId, newRecipient, newAlloc, newSettled);

        newVestingId = bytes32(uint256(_getMainStorage().vestingIdNonce - 1));
        emit VestingSplit(vestingId, newVestingId, newRecipient, origAlloc, newAlloc);
    }

    // ============================================================
    //               EXTENSION INTERNAL FUNCTIONS
    // ============================================================

    /**
     * @notice Resolves an encrypted amount for a vesting based on the disclosure type.
     * @dev For `TotalAllocation` and `SettledAmount`, returns the stored handle (0 FHE ops).
     * For `VestedAmount`, computes the vested amount at `timestamp`. For `ClaimableAmount`,
     * returns encrypted zero while the timelock has not elapsed (mirrors the `ClaimLocked`
     * guard in `_calculateClaimable`), otherwise computes `max(0, vested - settled)` with a
     * defensive guard against split-induced rounding.
     * @param vestingId The vesting schedule identifier.
     * @param disclosureType The type of encrypted amount to resolve.
     * @param timestamp The timestamp for time-dependent calculations.
     * @return The resolved encrypted amount.
     */
    function _resolveEncryptedAmount(
        bytes32 vestingId,
        DisclosureType disclosureType,
        uint48 timestamp
    ) internal returns (euint128) {
        MainStorage storage main = _getMainStorage();
        EncryptedStorage storage enc = _getEncryptedStorage();

        if (disclosureType == DisclosureType.TotalAllocation) {
            return enc.vestingAmount[vestingId];
        } else if (disclosureType == DisclosureType.SettledAmount) {
            return enc.settledAmount[vestingId];
        } else if (disclosureType == DisclosureType.VestedAmount) {
            return
                _calculateVestedAmountFromParams(
                    enc.vestingAmount[vestingId],
                    _toCalcParams(main.vestingSchedule[vestingId], timestamp)
                );
        } else {
            // ClaimableAmount — align with `_calculateClaimable`: while the timelock has not
            // elapsed, no tokens are claimable. Returning encrypted zero (instead of reverting)
            // keeps view-style callers safe and prevents frontends from displaying a non-zero
            // figure that any actual `claim` would reject with `ClaimLocked`.
            VestingSchedule storage schedule = main.vestingSchedule[vestingId];
            if (timestamp < uint48(schedule.startTimestamp) + uint48(schedule.timelock)) {
                return FHE.asEuint128(0);
            }
            // Defensive guard against split-induced rounding (`settled` may briefly exceed `vested`).
            euint128 vested = _calculateVestedAmountFromParams(
                enc.vestingAmount[vestingId],
                _toCalcParams(schedule, timestamp)
            );
            euint128 settled = enc.settledAmount[vestingId];
            ebool hasClaim = FHE.ge(vested, settled);
            return FHE.select(hasClaim, FHE.sub(vested, settled), FHE.asEuint128(0));
        }
    }

    /**
     * @notice Shared implementation for {discloseToParty}, {batchDiscloseToParty},
     * {adminDiscloseToParty}, and {adminBatchDiscloseToParty}.
     * @dev Caller is responsible for access control checks (recipient or admin) before calling.
     * @param vestingIds The vesting schedule identifiers to disclose.
     * @param disclosureTypes The disclosure type for each vesting.
     * @param party The address to grant decrypt access to.
     * @return results The resolved encrypted amounts for each disclosure.
     */
    function _batchDiscloseToParty(
        bytes32[] memory vestingIds,
        DisclosureType[] memory disclosureTypes,
        address party
    ) internal returns (euint128[] memory results) {
        if (party == address(0)) revert InvalidParty();
        uint256 count = vestingIds.length;
        if (count != disclosureTypes.length) revert ArrayLengthMismatch();
        if (count == 0) revert EmptyBatch();
        results = new euint128[](count);
        for (uint256 i = 0; i < count; i++) {
            results[i] = _resolveEncryptedAmount(vestingIds[i], disclosureTypes[i], uint48(block.timestamp));
            FHE.allowThis(results[i]);
            FHE.allow(results[i], party);
            // ACL fix: the disclosed handle must be decryptable by the msg.sender to verify the result off-chain,
            // this is important for dynamically generated handles
            FHE.allow(results[i], msg.sender);
            emit AmountDisclosed(vestingIds[i], msg.sender, party, disclosureTypes[i], results[i]);
        }
    }

    /**
     * @notice Shared implementation for {discloseHandleToParty} and
     * {batchDiscloseHandlesToParty}.
     * @dev Enforces the caller gate (non-admin callers must hold sender ACL on each handle).
     * The contract gate (this manager must itself hold ACL on each handle) is enforced
     * transitively by `FHE.allow`, which reverts with `SenderNotAllowed` when the manager
     * lacks ACL (see the FHEVM ACL contract) — preventing this contract from being used as
     * a disclosure oracle for handles produced by unrelated contracts.
     * @param handles The encrypted handles to disclose.
     * @param party The address to grant decrypt access to.
     */
    function _batchDiscloseHandles(euint128[] memory handles, address party) internal {
        if (party == address(0)) revert InvalidParty();
        uint256 count = handles.length;
        if (count == 0) revert EmptyBatch();
        bool isAdmin = hasRole(DISCLOSURE_ADMIN_ROLE, msg.sender);
        for (uint256 i = 0; i < count; i++) {
            if (!isAdmin && !FHE.isSenderAllowed(handles[i])) revert HandleNotAllowed();
            FHE.allow(handles[i], party);
            emit HandleDisclosedToParty(msg.sender, party, handles[i]);
        }
    }

    /**
     * @notice Computes the available (unreserved) token balance for admin withdrawal.
     * @dev Calculates `balance - numTokensReservedForVesting - numTokensReservedForFee` with
     * safe subtraction. Returns the full balance if no reserves have been initialized.
     * @return The available balance as an encrypted `euint64`.
     */
    function _getAvailableBalance() internal returns (euint64) {
        (address token, , , , , ) = _readImmutableArgs();
        euint64 balance64 = IERC7984(token).confidentialBalanceOf(address(this));
        euint128 balance = FHE.asEuint128(balance64);

        EncryptedStorage storage enc = _getEncryptedStorage();

        // Calculate total reserved
        // NOTE: feeInitialized without vestingInitialized is impossible because
        // numTokensReservedForFee is only written during _processClaimTransfer,
        // which requires a prior createVesting that initializes numTokensReservedForVesting.
        euint128 reserved;
        bool vestingInitialized = FHE.isInitialized(enc.numTokensReservedForVesting);
        bool feeInitialized = FHE.isInitialized(enc.numTokensReservedForFee);

        if (vestingInitialized && feeInitialized) {
            reserved = FHE.add(enc.numTokensReservedForVesting, enc.numTokensReservedForFee);
        } else if (vestingInitialized) {
            reserved = enc.numTokensReservedForVesting;
        } else {
            // Nothing reserved — full balance is available
            return balance64;
        }

        // Safe subtraction: return (balance >= reserved) ? balance - reserved : 0
        ebool hasAvailable = FHE.ge(balance, reserved);
        euint128 available = FHE.select(hasAvailable, FHE.sub(balance, reserved), FHE.asEuint128(0));

        return FHE.asEuint64(available);
    }

    /**
     * @notice Shared revocation logic for {revokeVesting} and {batchRevokeVesting}.
     * @dev Validates each vesting, records the revocation timestamp, calculates unvested
     * amounts, and releases the total unvested from reserves via binary tree sum.
     * Uses `max(vested, settled)` as the floor before computing unvested to prevent
     * underflow when split-induced rounding causes `settled > vested` temporarily.
     * @param vestingIds The vesting schedules to revoke.
     */
    function _batchRevoke(bytes32[] memory vestingIds) private {
        uint256 count = vestingIds.length;
        MainStorage storage main = _getMainStorage();
        EncryptedStorage storage enc = _getEncryptedStorage();

        euint128[] memory unvestedAmounts = new euint128[](count);

        for (uint256 i = 0; i < count; i++) {
            bytes32 vestingId = vestingIds[i];
            VestingIdentity storage identity = main.vestingIdentity[vestingId];
            VestingSchedule storage schedule = main.vestingSchedule[vestingId];

            if (identity.recipient == address(0)) revert VestingNotFound();
            if (schedule.revokeTimestamp != 0) revert VestingAlreadyRevoked();
            if (!identity.isRevocable) revert VestingNotRevocable();
            if (block.timestamp >= schedule.endTimestamp) revert VestingEnded();

            // Record revocation timestamp
            uint32 revokeTs = uint32(block.timestamp);
            schedule.revokeTimestamp = revokeTs;

            // Calculate unvested = total - max(vested, settled)
            // The floor guard prevents underflow when split-induced rounding
            // causes settled > vested temporarily (same guard as _calculateClaimable).
            euint128 totalAmount = enc.vestingAmount[vestingId];
            euint128 vested = _calculateVestedAmountFromParams(
                totalAmount,
                _toCalcParams(schedule, uint48(block.timestamp))
            );
            euint128 settled = enc.settledAmount[vestingId];
            euint128 floor_ = FHE.select(FHE.ge(vested, settled), vested, settled);
            unvestedAmounts[i] = FHE.sub(totalAmount, floor_);

            emit VestingRevoked(vestingId, revokeTs);
        }

        // Single reserve release for entire batch
        euint128 totalUnvested = _treeSum(unvestedAmounts, count);
        enc.numTokensReservedForVesting = _subtractFromEncryptedReserve(enc.numTokensReservedForVesting, totalUnvested);
    }

    /**
     * @notice Executes the ownership transfer of a vesting schedule.
     * @dev Removes the vesting from the old recipient's array, cleans up the old recipient if
     * they have no remaining vestings, registers the new recipient, and grants FHE ACL access
     * on the encrypted amounts to the new recipient.
     * @param vestingId The vesting schedule to transfer.
     * @param oldRecipient The current owner of the vesting.
     * @param newRecipient The new owner of the vesting.
     */
    function _executeVestingTransfer(bytes32 vestingId, address oldRecipient, address newRecipient) internal {
        MainStorage storage main = _getMainStorage();
        EncryptedStorage storage enc = _getEncryptedStorage();

        // Remove vesting from old recipient's array
        _removeVestingFromRecipient(vestingId, oldRecipient);

        // Clean up old recipient if they have no vestings left
        if (main.recipientVestings[oldRecipient].length == 0) {
            _removeRecipient(oldRecipient);
        }

        // Track new recipient
        _registerRecipient(newRecipient);

        // Add to new recipient's array and update identity
        VestingIdentity storage identity = main.vestingIdentity[vestingId];
        uint40 newIndex = uint40(main.recipientVestings[newRecipient].length);
        main.recipientVestings[newRecipient].push(vestingId);
        identity.recipient = newRecipient;
        identity.indexInRecipientArray = newIndex;

        // Grant new recipient permission to decrypt amounts
        euint128 amount = enc.vestingAmount[vestingId];
        euint128 settled = enc.settledAmount[vestingId];
        FHE.allow(amount, newRecipient);
        FHE.allow(settled, newRecipient);
    }

    // =========================================================================
    //  SPLIT VESTING
    // =========================================================================

    /**
     * @notice Creates a child vesting entry from a split operation.
     * @dev Applies the blinded N/D ratio to a vesting's encrypted amounts.
     *
     * Updates the original position in-place and returns the remainder amounts
     * for the child position. Uses `FHE.min` to cap each result, preventing
     * overflow when `N > D`.
     * @param parentVestingId The parent vesting schedule being split.
     * @param newRecipient The recipient of the new child position.
     * @param newAlloc The encrypted allocation for the child position.
     * @param newSettled The encrypted settled amount for the child position.
     */
    function _createChildVesting(
        bytes32 parentVestingId,
        address newRecipient,
        euint128 newAlloc,
        euint128 newSettled
    ) private {
        MainStorage storage main = _getMainStorage();
        bytes32 newVestingId = bytes32(uint256(main.vestingIdNonce++));
        _registerVestingEntry(newVestingId, newRecipient, main.vestingIdentity[parentVestingId].isRevocable);
        _copyVestingSchedule(parentVestingId, newVestingId);
        _persistEncryptedAmounts(newVestingId, newAlloc, newSettled, newRecipient);
    }

    /**
     * @notice Computes the split amounts for both the original and new child positions.
     * @dev Applies `N/D` to the original allocation and settled amounts via floor division,
     * capping with `FHE.min` against overflow when `N > D`. The child receives the remainder
     * via exact subtraction, so `origAlloc + newAlloc == totalAlloc` and
     * `origSettled + newSettled == parentSettled` hold exactly. Per-child
     * `vested(child, block.timestamp)` is computed independently against the child's allocation
     * via the standard vesting formula, which is also floor-rounded; the two rounding directions
     * do not always cancel, so one child may be off by at most one token unit from its own
     * `vested(T)` in either direction. The `FHE.ge` guard in `_calculateClaimable` covers the
     * over-settled direction; the under-settled direction surfaces ≤1 unit of immediate
     * claimable dust per split. Total `totalAllocation` remains claimable across the lineage by
     * the end of vesting. See NatSpec on {splitVesting} for the full accounting discussion.
     * Persists the updated original position with new ACL grants.
     * @param vestingId The parent vesting schedule being split.
     * @param N128 The encrypted numerator as `euint128`.
     * @param denominator The plaintext denominator.
     * @return newAlloc The encrypted allocation for the child position (remainder).
     * @return newSettled The encrypted settled amount for the child position (remainder).
     */
    function _computeSplitAmounts(
        bytes32 vestingId,
        euint128 N128,
        uint128 denominator
    ) private returns (euint128 newAlloc, euint128 newSettled) {
        EncryptedStorage storage enc = _getEncryptedStorage();
        euint128 totalAlloc = enc.vestingAmount[vestingId];
        euint128 settled = enc.settledAmount[vestingId];

        euint128 origAlloc = FHE.min(FHE.div(FHE.mul(totalAlloc, N128), denominator), totalAlloc);
        euint128 origSettled = FHE.min(FHE.div(FHE.mul(settled, N128), denominator), settled);

        newAlloc = FHE.sub(totalAlloc, origAlloc);
        newSettled = FHE.sub(settled, origSettled);

        // Persist updated original position and grant ACL to the current recipient
        _persistEncryptedAmounts(vestingId, origAlloc, origSettled, msg.sender);
    }

    /**
     * @notice Validates parameters for other-token withdrawal functions.
     * @dev Reverts if `to` is the zero address or `token` is the vesting distribution token.
     * @param token The token address to validate.
     * @param to The recipient address to validate.
     */
    function _validateOtherTokenWithdraw(address token, address to) private view {
        if (to == address(0)) revert InvalidRecipient();
        (address vestingToken, , , , , ) = _readImmutableArgs();
        if (token == vestingToken) revert SameToken();
    }

    /**
     * @notice Validates the new recipient for a vesting transfer.
     * @dev Reverts if `newRecipient` is the zero address or the caller themselves.
     * @param newRecipient The proposed new recipient to validate.
     */
    function _validateTransferRecipient(address newRecipient) private view {
        if (newRecipient == address(0)) revert CannotTransferToZero();
        if (newRecipient == msg.sender) revert CannotTransferToSelf();
    }

    /**
     * @notice Copies a slice of a storage address array into a memory array.
     * @param arr The storage array to slice.
     * @param start The start index (inclusive).
     * @param end The end index (exclusive).
     * @return result The sliced memory array.
     */
    function _sliceAddresses(
        address[] storage arr,
        uint256 start,
        uint256 end
    ) private view returns (address[] memory result) {
        result = new address[](end - start);
        for (uint256 i = start; i < end; i++) {
            result[i - start] = arr[i];
        }
    }

    /**
     * @notice Copies a slice of a storage bytes32 array into a memory array.
     * @param arr The storage array to slice.
     * @param start The start index (inclusive).
     * @param end The end index (exclusive).
     * @return result The sliced memory array.
     */
    function _sliceBytes32(
        bytes32[] storage arr,
        uint256 start,
        uint256 end
    ) private view returns (bytes32[] memory result) {
        result = new bytes32[](end - start);
        for (uint256 i = start; i < end; i++) {
            result[i - start] = arr[i];
        }
    }
}
