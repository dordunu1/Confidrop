// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

// FHEVM imports
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE, ebool, euint64, euint128} from "@fhevm/solidity/lib/FHE.sol";
import {externalEuint64} from "encrypted-types/EncryptedTypes.sol";

// ERC7984 interface (vendored from @openzeppelin/confidential-contracts@0.3.1)
import {IERC7984} from "../interfaces/IERC7984.sol";

// Local imports
import {ConfidentialVestingManagerBase} from "./ConfidentialVestingManagerBase.sol";

/**
 * @title ConfidentialVestingManager
 * @author TokenOps
 * @notice Multi-recipient confidential vesting manager using FHEVM for privacy-preserving token vesting.
 * @dev Multi-recipient confidential vesting manager using FHEVM (main contract).
 *
 * This contract is the implementation behind EIP-1167 clones deployed by {ConfidentialVestingFactory}.
 * It contains hot-path operations: initialization, vesting creation, and claiming.
 *
 * Cold-path operations (view functions, revoke, withdraw, transfer, disclosure) are handled
 * by {ConfidentialVestingManagerExtension}, which is called via `DELEGATECALL` through the
 * `fallback()` function. This split keeps the main contract well under the 24 KB EVM limit
 * while providing unlimited room for growth in the extension.
 *
 * Immutable arguments are packed into the clone bytecode by the factory (87 bytes total):
 *
 * - bytes `[0:20)`  — `TOKEN` address (20 bytes)
 * - bytes `[20:21)` — `FEE_TYPE` uint8 (1 byte): `0` = Gas, `1` = DistributionToken
 * - bytes `[21:53)` — `FEE` uint256 (32 bytes): wei for Gas, BPS for DistributionToken
 * - bytes `[53:85)` — `DEPLOYMENT_BLOCK_NUMBER` uint256 (32 bytes)
 * - bytes `[85:86)` — `SPLIT_ENABLED` bool (1 byte): `0` disables `splitVesting`, `1` enables it
 * - bytes `[86:87)` — `PAUSABLE_ENABLED` bool (1 byte): `0` disables `pause`/`unpause` and withholds
 *   `PAUSER_ROLE`; `1` enables the pause mechanism
 *
 * Arithmetic safety: this contract uses `euint128` for all intermediate calculations.
 * ERC-7984 tokens use `euint64` balances (max ~1.84 x 10^19). The maximum intermediate
 * value is `2^64 * 2^48 = 2^112`, which fits safely within 128 bits. Results are cast
 * back to `euint64` for token interactions.
 *
 * HCU optimization: vesting calculations use the plaintext numerator/denominator pattern
 * to achieve at most 2 FHE operations per calculation (1 `mul` + 1 `div`). See
 * {_calculateVestedAfterCliff} for the combined formula.
 *
 * Reentrancy: `nonReentrant` is applied to {createVesting}, {batchCreateVesting}, and all
 * claim entry points ({claim}, {adminClaim}, {partialClaim}, {adminPartialClaim}).
 * Create functions break CEI because ERC-7984's `confidentialTransferFrom` returns the
 * actual transferred amount (may be encrypted zero on insufficient balance) and that
 * return value must be stored. Claim functions break CEI because `_transferClaimAmount`
 * reads the `confidentialTransfer` return value to gate accounting updates on transfer
 * success — settled amount and reserves are only updated when the transfer succeeds.
 * See `docs/reentrancy-guard-analysis.md`.
 *
 * Token trust assumption: this contract assumes the configured ERC-7984 token is
 * well-behaved. Fee-on-transfer and rebase tokens are not supported. A malicious token
 * overriding `_update` with arbitrary callbacks is mitigated by `nonReentrant` on create
 * functions and by CEI on all others. The token address is immutable (set at deployment).
 *
 * @custom:security-contact security@zama.ai
 */
contract ConfidentialVestingManager is ConfidentialVestingManagerBase {
    // ============================================================
    //                    EXTENSION DELEGATION
    // ============================================================

    /// @notice Address of the extension contract for cold-path operations.
    /// @dev Address of the extension contract for cold-path operations.
    address public immutable extensionAddress;

    /**
     * @notice Sets the extension address and disables direct initialization of the implementation.
     * @dev Sets the extension address and disables direct initialization of the implementation.
     *
     * @param _extension The deployed {ConfidentialVestingManagerExtension} address.
     */
    constructor(address _extension) {
        extensionAddress = _extension;
        _disableInitializers();
    }

    /// @notice Rejects direct ETH transfers.
    /// @dev Rejects direct ETH transfers. This contract does not accept ETH outside of claim fees.
    receive() external payable {
        revert UnexpectedETH();
    }

    /**
     * @notice Delegates unknown selectors to the extension contract via `DELEGATECALL`.
     * @dev Delegates unknown selectors to the extension contract via `DELEGATECALL`.
     *
     * Any function call that does not match a selector defined on this contract is forwarded
     * to {extensionAddress}. The extension runs in the clone's context (same storage,
     * `msg.sender`, and `address(this)`), so FHE ACL, LibClone immutable args, and
     * AccessControl all work correctly.
     */
    fallback() external payable {
        address ext = extensionAddress;
        // solhint-disable-next-line no-inline-assembly
        assembly ("memory-safe") {
            calldatacopy(0, 0, calldatasize())
            let result := delegatecall(gas(), ext, 0, calldatasize(), 0, 0)
            returndatacopy(0, 0, returndatasize())
            switch result
            case 0 {
                revert(0, returndatasize())
            }
            default {
                return(0, returndatasize())
            }
        }
    }

    // ============================================================
    //                    IMMUTABLE ARG GETTERS
    // ============================================================

    /**
     * @notice Returns the ERC-7984 token address used for vesting distributions.
     * @dev Returns the ERC-7984 token address used for vesting distributions.
     *
     * This value is packed into the clone bytecode as an immutable argument and cannot change.
     *
     * @return token Address of the ERC-7984 confidential token.
     */
    function TOKEN_ADDRESS() public view returns (address token) {
        (token, , , , , ) = _readImmutableArgs();
    }

    /**
     * @notice Returns the fee type for this manager (Gas or DistributionToken).
     * @dev Returns the fee type for this manager.
     *
     * - `0` = `FeeType.Gas`: recipients pay a fixed ETH fee on each claim.
     * - `1` = `FeeType.DistributionToken`: a percentage (in BPS) is deducted from each claim.
     *
     * This value is packed into the clone bytecode as an immutable argument and cannot change.
     *
     * @return feeType Fee model selector (0 = gas, 1 = distribution token).
     */
    function FEE_TYPE() public view returns (uint8 feeType) {
        (, feeType, , , , ) = _readImmutableArgs();
    }

    /**
     * @notice Returns the fee amount for this manager.
     * @dev Returns the fee amount for this manager.
     *
     * Interpretation depends on {FEE_TYPE}: wei for `FeeType.Gas`, basis points for
     * `FeeType.DistributionToken`.
     *
     * This value is packed into the clone bytecode as an immutable argument and cannot change.
     *
     * @return fee Fee amount in native units or basis points depending on {FEE_TYPE}.
     */
    function FEE() public view returns (uint256 fee) {
        (, , fee, , , ) = _readImmutableArgs();
    }

    /**
     * @notice Returns the block number at which this clone was deployed.
     * @dev Returns the block number at which this clone was deployed.
     *
     * On Arbitrum chains, this is the L2 block number (via `ArbSys.arbBlockNumber()`).
     * On other chains, this is `block.number` at deployment time.
     *
     * This value is packed into the clone bytecode as an immutable argument and cannot change.
     *
     * @return blockNumber Block number at the time of clone deployment.
     */
    function DEPLOYMENT_BLOCK_NUMBER() public view returns (uint256 blockNumber) {
        (, , , blockNumber, , ) = _readImmutableArgs();
    }

    // ============================================================
    //                      INITIALIZATION
    // ============================================================

    /**
     * @notice Initializes the clone with admin and fee collector roles.
     * @dev Initializes the clone. Called once by the {ConfidentialVestingFactory} after deployment.
     *
     * Sets up the FHE coprocessor, grants roles to `admin` (DEFAULT_ADMIN_ROLE, VESTING_CREATOR_ROLE,
     * REVOKER_ROLE, WITHDRAWER_ROLE, CLAIMER_ROLE) and grants FEE_COLLECTOR_ROLE to `feeCollector`.
     * Also grants DISCLOSURE_ADMIN_ROLE to `admin`. PAUSER_ROLE is granted to `admin` only when the
     * clone's immutable `PAUSABLE_ENABLED` byte is `1`; when the clone is non-pausable, no account
     * ever receives `PAUSER_ROLE` and {ConfidentialVestingManagerExtension-pause} /
     * {ConfidentialVestingManagerExtension-unpause} revert with `PausableDisabled`.
     *
     * The FEE_COLLECTOR_ROLE is self-administered: only the current fee collector can grant or
     * revoke this role, not the DEFAULT_ADMIN_ROLE.
     *
     * Requirements:
     *
     * - `admin` cannot be the zero address.
     * - `feeCollector` cannot be the zero address.
     * - The contract must not have been previously initialized.
     *
     * Emits an {Initialized} event.
     *
     * @param admin The address to receive all admin roles.
     * @param feeCollector The address to receive the FEE_COLLECTOR_ROLE.
     */
    function initialize(address admin, address feeCollector) external initializer {
        if (admin == address(0)) revert InvalidAdmin();
        if (feeCollector == address(0)) revert InvalidFeeCollector();

        // Initialize FHE coprocessor for this clone
        FHE.setCoprocessor(ZamaConfig.getEthereumCoprocessorConfig());

        // Initialize AccessControl and Pausable
        __AccessControl_init();
        __Pausable_init();

        // Grant roles to admin
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(VESTING_CREATOR_ROLE, admin);
        _grantRole(REVOKER_ROLE, admin);
        _grantRole(WITHDRAWER_ROLE, admin);
        _grantRole(CLAIMER_ROLE, admin);
        _grantRole(DISCLOSURE_ADMIN_ROLE, admin);

        // FEE_COLLECTOR_ROLE is self-administered
        _setRoleAdmin(FEE_COLLECTOR_ROLE, FEE_COLLECTOR_ROLE);
        _grantRole(FEE_COLLECTOR_ROLE, feeCollector);

        // Set default batch sizes
        MainStorage storage main = _getMainStorage();
        main.maxBatchSize = 32;
        main.maxRevokeBatchSize = 8;

        (, , , uint256 blockNumber, , bool pausableEnabled) = _readImmutableArgs();
        if (pausableEnabled) {
            _grantRole(PAUSER_ROLE, admin);
        }

        emit VestingManagerInitialized(admin, feeCollector, blockNumber);
    }

    // ============================================================
    //                    CREATE VESTING
    // ============================================================

    /**
     * @notice Creates a new vesting schedule for a single recipient with encrypted allocation.
     * @dev Creates a new vesting schedule for `params.recipient`.
     *
     * Tokens are pulled from the caller via ERC-7984 `confidentialTransferFrom`. The caller must
     * have previously authorized this contract as an operator on the token via `setOperator`.
     *
     * The contract stores the *actual transferred amount* (not the requested amount) for all
     * downstream accounting, since ERC-7984 `confidentialTransferFrom` returns encrypted zero
     * on insufficient balance rather than reverting.
     *
     * IMPORTANT: The caller must ensure sufficient balance and operator authorization before
     * calling. A zero-balance transfer will create a vesting with an encrypted zero allocation.
     *
     * NOTE: The reentrancy guard is required because we must call `confidentialTransferFrom`
     * (interaction) before storing the actual transferred amount (effect). Without the
     * reentrancy guard, a malicious token callback during the transfer could re-enter before
     * reserves are updated, inflating `withdrawAdmin`'s available balance calculation.
     *
     * Requirements:
     *
     * - The caller must have the `VESTING_CREATOR_ROLE`.
     * - `params.recipient` cannot be the zero address.
     * - `params.startTimestamp` must be less than `params.endTimestamp`.
     * - `params.initialUnlockBps + params.cliffAmountBps` must not exceed 10000.
     * - `params.startTimestamp + params.cliffSeconds` must not exceed `params.endTimestamp`.
     *
     * Emits a {VestingCreated} event.
     *
     * @param params The vesting schedule parameters.
     * @param encryptedAmount The encrypted token amount (ERC-7984 `externalEuint64`).
     * @param inputProof The FHE input proof binding the ciphertext to the caller.
     * @return vestingId The unique identifier for the created vesting schedule.
     */
    function createVesting(
        VestingParams calldata params,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external nonReentrant returns (bytes32 vestingId) {
        _checkRole(VESTING_CREATOR_ROLE);
        VestingParams[] memory p = new VestingParams[](1);
        p[0] = params;
        externalEuint64[] memory a = new externalEuint64[](1);
        a[0] = encryptedAmount;
        bytes32[] memory ids = _createVestingBatch(p, a, inputProof);
        return ids[0];
    }

    /**
     * @notice Creates multiple vesting schedules in a single batched transaction.
     * @dev Creates multiple vesting schedules in a single transaction.
     *
     * Tokens are pulled from the caller via a single `confidentialTransferFrom` for the
     * batch total. Uses binary tree accumulation for O(log N) FHE depth instead of O(N).
     *
     * Security: uses an all-or-nothing pattern via `FHE.select` -- if the single transfer
     * fails silently (insufficient balance), all vesting amounts are zeroed and the reserve
     * update reflects zero. No phantom vestings can exist with non-zero amounts backed by
     * no tokens.
     *
     * Requirements:
     *
     * - The caller must have the `VESTING_CREATOR_ROLE`.
     * - `params.length` must be greater than zero.
     * - `params.length` must equal `encryptedAmounts.length`.
     * - `params.length` must not exceed {maxBatchSize}.
     * - All individual `params[i]` must pass the same validation as {createVesting}.
     * - A single `inputProof` covers all encrypted handles (produced by `createEncryptedInput`).
     *
     * Emits a {VestingCreated} event for each vesting created.
     *
     * @param params Array of vesting schedule parameters.
     * @param encryptedAmounts Array of encrypted token amounts (ERC-7984 `externalEuint64`).
     * @param inputProof The FHE input proof covering all encrypted handles.
     * @return vestingIds The unique identifiers for each created vesting schedule.
     */
    function batchCreateVesting(
        VestingParams[] calldata params,
        externalEuint64[] calldata encryptedAmounts,
        bytes calldata inputProof
    ) external nonReentrant returns (bytes32[] memory vestingIds) {
        _checkRole(VESTING_CREATOR_ROLE);
        uint256 count = params.length;
        if (count == 0) revert EmptyBatch();
        if (count != encryptedAmounts.length) revert ArrayLengthMismatch();
        if (count > _getMainStorage().maxBatchSize) revert BatchTooLarge();
        vestingIds = _createVestingBatch(params, encryptedAmounts, inputProof);
    }

    // ============================================================
    //                         CLAIM
    // ============================================================

    /**
     * @notice Claims all currently vested and unclaimed tokens for the given vesting schedule.
     * @dev Claims all currently vested (and unclaimed) tokens for `vestingId`.
     *
     * Tokens are transferred to the vesting recipient. If the manager uses `FeeType.Gas`,
     * the caller must send the exact fee amount as `msg.value`. If the manager uses
     * `FeeType.DistributionToken`, the fee is deducted from the claimed amount.
     *
     * Requirements:
     *
     * - The caller must be the vesting `recipient`.
     * - The timelock period must have elapsed.
     * - For `FeeType.Gas` managers, `msg.value` must equal the configured fee.
     *
     * Emits a {TokensClaimed} event.
     *
     * @param vestingId The vesting schedule to claim from.
     */
    function claim(bytes32 vestingId) external payable nonReentrant whenNotPaused {
        _checkRecipient(vestingId);
        (address token, uint8 feeType, uint256 fee, , , ) = _readImmutableArgs();
        _validateGasFee(feeType, fee);
        _claim(vestingId, token, feeType, fee);
    }

    /**
     * @notice Executes a gas-sponsored full claim on behalf of the vesting recipient.
     * @dev Executes a gas-sponsored claim on behalf of the vesting recipient.
     *
     * Behaves identically to {claim} except that any address with the `CLAIMER_ROLE` can call
     * it. The claimed tokens are sent to the vesting's `recipient`, not to the caller.
     *
     * Requirements:
     *
     * - The caller must have the `CLAIMER_ROLE`.
     * - The timelock period must have elapsed.
     * - For `FeeType.Gas` managers, `msg.value` must equal the configured fee.
     *
     * Emits a {TokensClaimed} event.
     *
     * @param vestingId The vesting schedule to claim from.
     */
    function adminClaim(bytes32 vestingId) external payable nonReentrant {
        _checkRole(CLAIMER_ROLE);
        (address token, uint8 feeType, uint256 fee, , , ) = _readImmutableArgs();
        _validateGasFee(feeType, fee);
        _claim(vestingId, token, feeType, fee);
    }

    /**
     * @notice Claims a partial encrypted amount of vested tokens from a vesting schedule.
     * @dev Claims a partial amount of vested tokens from a vesting schedule.
     *
     * The actual claim is silently capped at `min(requestedAmount, vestedAmount - settledAmount)`
     * using `FHE.min`. If the requested amount exceeds the claimable balance, the claimable
     * amount is transferred instead (no revert). This prevents revert-based oracle attacks
     * that could leak the claimable balance.
     *
     * Requirements:
     *
     * - The caller must be the vesting `recipient`.
     * - The timelock period must have elapsed.
     * - For `FeeType.Gas` managers, `msg.value` must equal the configured fee.
     *
     * Emits a {TokensClaimed} event.
     *
     * @param vestingId The vesting schedule to claim from.
     * @param encryptedAmount The encrypted partial amount to claim (ERC-7984 `externalEuint64`).
     * @param inputProof The FHE input proof binding the ciphertext to the caller.
     */
    function partialClaim(
        bytes32 vestingId,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external payable nonReentrant whenNotPaused {
        _checkRecipient(vestingId);
        (address token, uint8 feeType, uint256 fee, , , ) = _readImmutableArgs();
        _validateGasFee(feeType, fee);
        _partialClaim(vestingId, encryptedAmount, inputProof, token, feeType, fee);
    }

    /**
     * @notice Executes a gas-sponsored partial claim on behalf of the vesting recipient.
     * @dev Gas-sponsored partial claim on behalf of the vesting recipient.
     *
     * Behaves identically to {partialClaim} except that any address with the `CLAIMER_ROLE`
     * can call it. The claimed tokens are sent to the vesting's `recipient`, not to the caller.
     *
     * Requirements:
     *
     * - The caller must have the `CLAIMER_ROLE`.
     * - The timelock period must have elapsed.
     * - For `FeeType.Gas` managers, `msg.value` must equal the configured fee.
     *
     * Emits a {TokensClaimed} event.
     *
     * @param vestingId The vesting schedule to claim from.
     * @param encryptedAmount The encrypted partial amount to claim (ERC-7984 `externalEuint64`).
     * @param inputProof The FHE input proof binding the ciphertext to the caller.
     */
    function adminPartialClaim(
        bytes32 vestingId,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external payable nonReentrant {
        _checkRole(CLAIMER_ROLE);
        (address token, uint8 feeType, uint256 fee, , , ) = _readImmutableArgs();
        _validateGasFee(feeType, fee);
        _partialClaim(vestingId, encryptedAmount, inputProof, token, feeType, fee);
    }

    // ============================================================
    //                  MAIN-ONLY INTERNAL FUNCTIONS
    // ============================================================

    /**
     * @notice Creates a batch of vesting schedules with a single token transfer.
     * @dev Validates all parameters, decrypts encrypted amounts, performs a single
     * `confidentialTransferFrom` for the tree-summed total, applies an all-or-nothing
     * correctness check, and stores each vesting. The reserve is updated once for the batch.
     *
     * @param params Array of vesting schedule parameters.
     * @param encryptedAmounts Array of encrypted token amounts to vest.
     * @param inputProof The FHE input proof covering all encrypted handles.
     * @return vestingIds The unique identifiers for each created vesting schedule.
     */
    function _createVestingBatch(
        VestingParams[] memory params,
        externalEuint64[] memory encryptedAmounts,
        bytes calldata inputProof
    ) private returns (bytes32[] memory vestingIds) {
        uint256 count = params.length;

        // Validate all params upfront (fail-fast before any FHE ops)
        uint32[] memory cliffTimestamps = new uint32[](count);
        for (uint256 i = 0; i < count; i++) {
            cliffTimestamps[i] = _validateVestingParams(params[i]);
        }

        // ============ DECRYPT & ACCUMULATE ============
        euint128[] memory amounts = new euint128[](count);
        for (uint256 i = 0; i < count; i++) {
            amounts[i] = FHE.asEuint128(FHE.fromExternal(encryptedAmounts[i], inputProof));
        }

        // ============ TREE SUM + TRANSFER + CORRECTNESS CHECK ============
        euint128 actualTotal;
        euint128 zero128;
        {
            euint128 total128;
            {
                euint128[] memory treeCopy = new euint128[](count);
                for (uint256 i = 0; i < count; i++) {
                    treeCopy[i] = amounts[i];
                }
                total128 = _treeSum(treeCopy, count);
            }

            euint128 transferred128;
            {
                address token = TOKEN_ADDRESS();
                euint64 total64 = FHE.asEuint64(total128);
                FHE.allowTransient(total64, token);
                euint64 transferred64 = IERC7984(token).confidentialTransferFrom(msg.sender, address(this), total64);
                FHE.allowThis(transferred64);
                transferred128 = FHE.asEuint128(transferred64);
            }

            // Correctness check: detect silent transfer failure
            ebool success = FHE.eq(transferred128, total128);
            zero128 = FHE.asEuint128(0);
            FHE.allowThis(zero128); // Persistent ACL — reused as initial settledAmount below
            for (uint256 i = 0; i < count; i++) {
                amounts[i] = FHE.select(success, amounts[i], zero128);
            }
            actualTotal = FHE.select(success, total128, zero128);
        }

        // ============ EFFECTS ============
        vestingIds = new bytes32[](count);
        for (uint256 i = 0; i < count; i++) {
            vestingIds[i] = _storeVesting(params[i], cliffTimestamps[i], amounts[i], zero128);
        }

        // Single reserve update for entire batch
        EncryptedStorage storage enc = _getEncryptedStorage();
        enc.numTokensReservedForVesting = _addToEncryptedReserve(enc.numTokensReservedForVesting, actualTotal);
    }

    /**
     * @notice Validates a set of vesting parameters and computes the cliff release timestamp.
     * @dev Checks recipient, timestamp ordering, BPS bounds, cliff-vs-duration, and
     * timelock overflow. Reverts with a specific error on each violation.
     *
     * @param params The vesting schedule parameters to validate.
     * @return cliffTimestamp The computed cliff release timestamp (`startTimestamp + cliffSeconds`).
     */
    function _validateVestingParams(VestingParams memory params) internal pure returns (uint32 cliffTimestamp) {
        if (params.recipient == address(0)) revert InvalidRecipient();
        if (params.startTimestamp >= params.endTimestamp) revert InvalidTimestamps();
        if (uint32(params.initialUnlockBps) + uint32(params.cliffAmountBps) > MAX_BPS) revert InvalidBps();
        cliffTimestamp = params.startTimestamp + params.cliffSeconds;
        if (cliffTimestamp > params.endTimestamp) revert CliffExceedsDuration();
        if (uint64(params.startTimestamp) + uint64(params.timelockSeconds) > type(uint32).max) {
            revert TimelockOverflow();
        }
    }

    /**
     * @notice Persists a new vesting schedule into storage and grants FHE ACL.
     * @dev Allocates a new vesting ID via the global nonce, registers the recipient,
     * writes the schedule struct, persists encrypted amounts, and emits {VestingCreated}.
     *
     * @param params The vesting schedule parameters.
     * @param cliffTimestamp The pre-computed cliff release timestamp.
     * @param amount The encrypted total allocation for this vesting.
     * @param zeroClaimed The encrypted zero value used as the initial settled amount.
     * @return vestingId The unique identifier for the stored vesting schedule.
     */
    function _storeVesting(
        VestingParams memory params,
        uint32 cliffTimestamp,
        euint128 amount,
        euint128 zeroClaimed
    ) internal returns (bytes32 vestingId) {
        MainStorage storage main = _getMainStorage();

        vestingId = bytes32(uint256(main.vestingIdNonce++));

        _registerVestingEntry(vestingId, params.recipient, params.isRevocable);

        main.vestingSchedule[vestingId] = VestingSchedule({
            startTimestamp: params.startTimestamp,
            endTimestamp: params.endTimestamp,
            revokeTimestamp: 0,
            cliffReleaseTimestamp: cliffTimestamp,
            releaseIntervalSecs: params.releaseIntervalSecs,
            timelock: params.timelockSeconds,
            initialUnlockBps: params.initialUnlockBps,
            cliffAmountBps: params.cliffAmountBps
        });

        _persistEncryptedAmounts(vestingId, amount, zeroClaimed, params.recipient);
        FHE.allow(amount, msg.sender); // creator also gets ACL on allocation

        emit VestingCreated(
            vestingId,
            params.recipient,
            params.startTimestamp,
            params.endTimestamp,
            cliffTimestamp,
            amount
        );
    }

    /**
     * @notice Validates that the correct ETH fee is attached to a claim transaction.
     * @dev For `FeeType.Gas`, `msg.value` must exactly equal `fee`. For other fee types,
     * `msg.value` must be zero (no unexpected ETH).
     *
     * @param feeType The fee model selector from immutable args (0 = gas, 1 = distribution token).
     * @param fee The fee amount from immutable args.
     */
    function _validateGasFee(uint8 feeType, uint256 fee) internal view {
        if (feeType == uint8(FeeType.Gas)) {
            if (msg.value != fee) revert InsufficientGasFee();
        } else {
            if (msg.value > 0) revert UnexpectedETH();
        }
    }

    /**
     * @notice Executes a full claim: transfers tokens, then conditionally updates settled.
     * @dev Calculates the claimable amount (vested - settled), transfers tokens via
     * {_transferClaimAmount}, and only increments the settled counter if the transfer
     * succeeded. The additive update (`settled + claimable`) prevents the settled counter
     * from decreasing after a {splitVesting}.
     *
     * @param vestingId The vesting schedule to claim from.
     * @param token Address of the ERC-7984 token for transfers.
     * @param feeType The fee model selector (0 = gas, 1 = distribution token).
     * @param fee The fee amount.
     */
    function _claim(bytes32 vestingId, address token, uint8 feeType, uint256 fee) internal {
        (address recipient, euint128 claimable, , euint128 settled, ) = _calculateClaimable(vestingId);

        // INTERACTION first (breaks CEI — nonReentrant required)
        (, ebool transferSucceeded) = _transferClaimAmount(vestingId, recipient, claimable, token, feeType, fee);

        // EFFECT: only increment settled if transfer succeeded
        euint128 settledDelta = FHE.select(transferSucceeded, claimable, FHE.asEuint128(0));
        euint128 newSettled = FHE.add(settled, settledDelta);
        FHE.allowThis(newSettled);
        FHE.allow(newSettled, recipient);
        _getEncryptedStorage().settledAmount[vestingId] = newSettled;
    }

    /**
     * @notice Executes a partial claim capped at the claimable amount.
     * @dev Computes claimable, caps the requested amount via `FHE.min`, transfers the capped
     * amount, and only increments settled if the transfer succeeded.
     *
     * @param vestingId The vesting schedule to claim from.
     * @param encryptedAmount The encrypted partial amount requested by the caller.
     * @param inputProof The FHE input proof binding the ciphertext to the caller.
     * @param token Address of the ERC-7984 token for transfers.
     * @param feeType The fee model selector (0 = gas, 1 = distribution token).
     * @param fee The fee amount.
     */
    function _partialClaim(
        bytes32 vestingId,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        address token,
        uint8 feeType,
        uint256 fee
    ) internal {
        (address recipient, euint128 claimable, , euint128 settled, ) = _calculateClaimable(vestingId);

        // Cap requested amount to claimable (silent cap, no revert)
        euint128 actualClaim = FHE.min(FHE.asEuint128(FHE.fromExternal(encryptedAmount, inputProof)), claimable);

        // INTERACTION first (breaks CEI — nonReentrant required)
        (, ebool transferSucceeded) = _transferClaimAmount(vestingId, recipient, actualClaim, token, feeType, fee);

        // EFFECT: only increment settled if transfer succeeded
        // Inline settledDelta to avoid stack-too-deep
        settled = FHE.add(settled, FHE.select(transferSucceeded, actualClaim, FHE.asEuint128(0)));
        FHE.allowThis(settled);
        FHE.allow(settled, recipient);
        _getEncryptedStorage().settledAmount[vestingId] = settled;
    }

    /**
     * @notice Validates the vesting, checks timelock, and computes the claimable amount.
     * @dev Loads the vesting schedule and encrypted amounts, verifies the timelock has
     * elapsed, computes vested via {_calculateVestedAmountFromParams}, and derives
     * claimable as `max(0, vested - settled)` using an `FHE.select` guard.
     *
     * @param vestingId The vesting schedule to compute claimable for.
     * @return recipient The vesting recipient address.
     * @return claimable Encrypted amount available to claim (vested - settled, floored at 0).
     * @return vested Encrypted total vested amount at `block.timestamp`.
     * @return settled Encrypted cumulative settled (previously claimed) amount.
     * @return isTerminal True if the vesting has reached its terminal state (end or revoke).
     */
    function _calculateClaimable(
        bytes32 vestingId
    ) private returns (address recipient, euint128 claimable, euint128 vested, euint128 settled, bool isTerminal) {
        MainStorage storage main = _getMainStorage();
        EncryptedStorage storage enc = _getEncryptedStorage();

        recipient = main.vestingIdentity[vestingId].recipient;
        if (recipient == address(0)) revert VestingNotFound();

        VestingSchedule storage schedule = main.vestingSchedule[vestingId];
        VestingCalcParams memory p = _toCalcParams(schedule, uint48(block.timestamp));

        if (block.timestamp < p.startTime + p.timelock) revert ClaimLocked();

        euint128 totalAmount = enc.vestingAmount[vestingId];
        vested = _calculateVestedAmountFromParams(totalAmount, p);
        settled = enc.settledAmount[vestingId];
        ebool hasClaim = FHE.ge(vested, settled);
        claimable = FHE.select(hasClaim, FHE.sub(vested, settled), FHE.asEuint128(0));

        uint32 effectiveEnd = (p.revokeTime != 0) ? p.revokeTime : p.endTime;
        isTerminal = block.timestamp >= effectiveEnd;
    }

    /**
     * @notice Applies fee, executes confidential transfer, and conditionally updates reserves.
     * @dev Breaks CEI: performs the transfer first, then gates reserve updates on transfer
     * success. ERC-7984 `confidentialTransfer` returns the full amount on success or encrypted
     * zero on insufficient balance (tryDecrease semantics). Reserve and fee accounting are
     * only applied when the transfer succeeds, preventing phantom deductions.
     *
     * Fee rounding direction: the post-fee (transfer) amount is floored and the fee is the
     * residual `claimAmount - transferAmount`. Any sub-unit dust from the division accrues
     * to the fee, so rounding favors the protocol and is independent of claim granularity.
     *
     * @param vestingId The vesting schedule being claimed from (used for the event).
     * @param recipient The address to receive the transferred tokens.
     * @param claimAmount The encrypted gross claim amount (before fee deduction).
     * @param token Address of the ERC-7984 token for the transfer.
     * @param feeType The fee model selector (0 = gas, 1 = distribution token).
     * @param fee The fee amount (BPS for distribution token, ignored for gas).
     * @return actualTransferred The raw euint64 returned by `confidentialTransfer`
     *         (full amount on success, encrypted zero on failure).
     * @return transferSucceeded Encrypted boolean — true when the transfer moved tokens.
     */
    function _transferClaimAmount(
        bytes32 vestingId,
        address recipient,
        euint128 claimAmount,
        address token,
        uint8 feeType,
        uint256 fee
    ) private returns (euint64 actualTransferred, ebool transferSucceeded) {
        EncryptedStorage storage enc = _getEncryptedStorage();
        euint64 transferAmount = FHE.asEuint64(claimAmount);
        euint128 feeAmount;

        if (feeType == uint8(FeeType.DistributionToken) && fee != 0) {
            // Compute the floored post-fee amount; the fee is the residual. Since the product
            // floors, transferAmount rounds DOWN and feeAmount rounds UP — dust accrues to
            // the protocol fee reserve, independent of claim granularity.
            // Sub stays in euint64 (sub₆₄ 162k vs sub₁₂₈ 260k) — token balances fit in u64.
            uint128 postFeeBps = uint128(MAX_BPS) - uint128(fee);
            transferAmount = FHE.asEuint64(FHE.div(FHE.mul(claimAmount, postFeeBps), uint128(MAX_BPS)));
            feeAmount = FHE.asEuint128(FHE.sub(FHE.asEuint64(claimAmount), transferAmount));
        }

        // Execute transfer and capture result (breaks CEI — nonReentrant required).
        // ERC-7984 `_update` already grants persistent decrypt ACL on the returned handle
        // to `from` (this contract) and `to` (recipient), so no extra FHE.allow* needed.
        // Emit the returned handle so recipients and off-chain consumers can decrypt the
        // actual amount moved (encrypted zero on silent tryDecrease failure).
        FHE.allowTransient(transferAmount, token);
        actualTransferred = IERC7984(token).confidentialTransfer(recipient, transferAmount);

        emit TokensClaimed(vestingId, recipient, actualTransferred);

        // ERC-7984 returns full amount on success, encrypted zero on failure
        transferSucceeded = FHE.ne(actualTransferred, uint64(0));

        // Conditionally update reserves (only decrement if transfer actually moved tokens).
        // Gate the delta on transferSucceeded, then route through the guarded helpers
        // (_subtractFromEncryptedReserve64 / _addToEncryptedReserve) for defence in depth —
        // the helpers' underflow/init guards are a redundant-but-cheap safety net even
        // though reserveDelta <= claimAmount <= reserve holds by construction.
        //
        // The vesting reserve path uses the euint64 variant on the critical depth path:
        // token balances (and therefore reserves) fit in euint64 by ERC-7984, so the narrower
        // compare/sub saves ~100k HCU depth vs the euint128 helper. The fee reserve path stays
        // in euint128 (off the critical depth path; keeps the add's headroom against overflow).
        euint64 reserveDelta64 = FHE.select(transferSucceeded, FHE.asEuint64(claimAmount), FHE.asEuint64(0));
        euint64 newReserve64 = _subtractFromEncryptedReserve64(
            FHE.asEuint64(enc.numTokensReservedForVesting),
            reserveDelta64
        );
        enc.numTokensReservedForVesting = FHE.asEuint128(newReserve64);
        FHE.allowThis(enc.numTokensReservedForVesting);

        if (feeType == uint8(FeeType.DistributionToken) && fee != 0) {
            euint128 feeDelta = FHE.select(transferSucceeded, feeAmount, FHE.asEuint128(0));
            enc.numTokensReservedForFee = _addToEncryptedReserve(enc.numTokensReservedForFee, feeDelta);
        }
    }
}
