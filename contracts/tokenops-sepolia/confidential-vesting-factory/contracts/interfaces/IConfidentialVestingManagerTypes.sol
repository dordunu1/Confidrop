// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {euint64, euint128} from "@fhevm/solidity/lib/FHE.sol";

/**
 * @title IConfidentialVestingManagerTypes
 * @author TokenOps
 * @notice Shared types, events, and errors for the confidential vesting manager system.
 * @dev Extracted into a standalone interface so that both the main contract and its extension
 * can inherit these definitions without being forced to implement every function declared
 * in {IConfidentialVestingManager}.
 *
 * @custom:security-contact security@zama.ai
 */
interface IConfidentialVestingManagerTypes {
    // ============================================================
    //                           STRUCTS
    // ============================================================

    /**
     * @notice Input parameters for creating a new vesting schedule.
     * @dev Parameters for creating a new vesting schedule via {createVesting}.
     *
     * - `recipient`: the beneficiary address that will receive vested tokens.
     * - `startTimestamp`: when vesting begins (unix timestamp).
     * - `endTimestamp`: when vesting is fully complete (unix timestamp).
     * - `cliffSeconds`: cliff duration from `startTimestamp`. No linear vesting occurs until
     *    `startTimestamp + cliffSeconds` is reached.
     * - `releaseIntervalSecs`: discrete release cadence. Set to 0 for continuous (per-second) vesting.
     * - `timelockSeconds`: period after start during which claims are locked.
     * - `initialUnlockBps`: percentage (in basis points) unlocked immediately at `startTimestamp`.
     * - `cliffAmountBps`: additional percentage (in basis points) unlocked at the cliff.
     * - `isRevocable`: whether the vesting can be revoked by a {REVOKER_ROLE} holder.
     *
     * NOTE: `initialUnlockBps + cliffAmountBps` must not exceed 10000 (100%).
     */
    struct VestingParams {
        address recipient;
        uint32 startTimestamp;
        uint32 endTimestamp;
        uint32 cliffSeconds;
        uint32 releaseIntervalSecs;
        uint32 timelockSeconds;
        uint16 initialUnlockBps;
        uint16 cliffAmountBps;
        bool isRevocable;
    }

    /**
     * @notice Read-only snapshot of a vesting schedule returned by view functions.
     * @dev Read-only view of a vesting schedule, returned by {getVestingInfo}.
     *
     * Contains all plaintext schedule parameters plus the computed `cliffReleaseTimestamp`
     * and the `revokeTimestamp` (0 if not revoked).
     */
    struct VestingInfo {
        address recipient;
        uint32 startTimestamp;
        uint32 endTimestamp;
        uint32 revokeTimestamp;
        uint32 cliffReleaseTimestamp;
        uint32 releaseIntervalSecs;
        uint32 timelock;
        uint16 initialUnlockBps;
        uint16 cliffAmountBps;
        bool isRevocable;
    }

    // ============================================================
    //                           ENUMS
    // ============================================================

    /**
     * @notice Selector for the encrypted amount type to disclose to a third party.
     * @dev Specifies which encrypted amount to disclose via {discloseToParty} or {adminDiscloseToParty}.
     *
     * - `TotalAllocation`: the total encrypted allocation (stored handle, 0 FHE ops).
     * - `SettledAmount`: the cumulative settled amount (stored handle, 0 FHE ops).
     * - `VestedAmount`: the vested amount at `block.timestamp` (computed, 2 FHE ops).
     * - `ClaimableAmount`: the claimable amount at `block.timestamp` (computed, 3 FHE ops).
     */
    enum DisclosureType {
        TotalAllocation,
        SettledAmount,
        VestedAmount,
        ClaimableAmount
    }

    // ============================================================
    //                           EVENTS
    // ============================================================

    /**
     * @notice Emitted when the clone is initialized.
     * @dev Emitted when the clone is initialized via {initialize}.
     * @param admin The address granted all administrative roles.
     * @param feeCollector The address designated to collect fees.
     * @param blockNumber The deployment block number baked into the clone bytecode.
     */
    event VestingManagerInitialized(address indexed admin, address indexed feeCollector, uint256 blockNumber);

    /**
     * @notice Emitted when a new vesting schedule is created.
     * @dev Emitted when a new vesting schedule is created via {createVesting}.
     *
     * NOTE: The `encryptedAmount` handle is publicly visible on-chain (like all FHE handles),
     * but the plaintext value remains confidential. Only ACL-authorized parties can decrypt.
     *
     * @param vestingId The unique identifier for the new vesting schedule.
     * @param recipient The beneficiary address that will receive vested tokens.
     * @param startTimestamp The unix timestamp when vesting begins.
     * @param endTimestamp The unix timestamp when vesting is fully complete.
     * @param cliffReleaseTimestamp The unix timestamp when the cliff ends.
     * @param encryptedAmount The FHE-encrypted total allocation amount.
     */
    event VestingCreated(
        bytes32 indexed vestingId,
        address indexed recipient,
        uint32 startTimestamp,
        uint32 endTimestamp,
        uint32 cliffReleaseTimestamp,
        euint128 encryptedAmount
    );

    /**
     * @notice Emitted when a recipient claims vested tokens.
     * @dev Emitted when a recipient claims vested tokens via {claim} or {adminClaim}.
     * @param vestingId The identifier of the vesting schedule being claimed from.
     * @param recipient The address receiving the claimed tokens.
     * @param amount The FHE-encrypted amount of tokens claimed.
     */
    event TokensClaimed(bytes32 indexed vestingId, address indexed recipient, euint64 amount);

    /**
     * @notice Emitted when a vesting schedule is revoked.
     * @dev Emitted when a vesting schedule is revoked via {revokeVesting}.
     *
     * After revocation, the recipient can still claim tokens vested up to `revokeTimestamp`.
     * Unvested tokens are released from reserves and become available for admin withdrawal.
     *
     * @param vestingId The identifier of the revoked vesting schedule.
     * @param revokeTimestamp The unix timestamp at which the vesting was revoked.
     */
    event VestingRevoked(bytes32 indexed vestingId, uint32 revokeTimestamp);

    /**
     * @notice Emitted when unreserved tokens are withdrawn by an admin.
     * @dev Emitted when unreserved tokens are withdrawn via {withdrawAdmin}.
     * @param to The address receiving the withdrawn tokens.
     * @param amount The FHE-encrypted amount of tokens withdrawn.
     */
    event AdminWithdrawal(address indexed to, euint64 amount);

    /**
     * @notice Emitted when accidentally sent ERC-20 tokens are recovered.
     * @dev Emitted when accidentally sent ERC-20 tokens are recovered via {withdrawOtherToken}.
     * @param token The address of the recovered ERC-20 token contract.
     * @param to The address receiving the recovered tokens.
     * @param amount The plaintext amount of ERC-20 tokens recovered.
     */
    event OtherTokenWithdrawal(address indexed token, address indexed to, uint256 amount);

    /**
     * @notice Emitted when accidentally sent ERC-7984 tokens are recovered.
     * @dev Emitted when accidentally sent ERC-7984 tokens are recovered
     * via {withdrawOtherConfidentialToken}.
     * @param token The address of the recovered ERC-7984 token contract.
     * @param to The address receiving the recovered tokens.
     * @param amount The FHE-encrypted amount of tokens recovered.
     */
    event OtherConfidentialTokenWithdrawal(address indexed token, address indexed to, euint64 amount);

    /**
     * @notice Emitted when collected ETH gas fees are withdrawn.
     * @dev Emitted when collected ETH gas fees are withdrawn via {withdrawGasFee}.
     * @param to The address receiving the withdrawn ETH.
     * @param amount The amount of ETH withdrawn in wei.
     */
    event GasFeeWithdrawal(address indexed to, uint256 amount);

    /**
     * @notice Emitted when collected token fees are withdrawn.
     * @dev Emitted when collected token fees are withdrawn via {withdrawTokenFee}.
     * @param to The address receiving the withdrawn token fees.
     * @param amount The FHE-encrypted amount of token fees withdrawn.
     */
    event TokenFeeWithdrawal(address indexed to, euint64 amount);

    /**
     * @notice Emitted when a two-step vesting ownership transfer is initiated.
     * @dev Emitted when a two-step vesting ownership transfer is initiated
     * via {initiateVestingTransfer}.
     * @param vestingId The identifier of the vesting schedule being transferred.
     * @param from The current recipient initiating the transfer.
     * @param to The proposed new recipient who must accept.
     */
    event VestingTransferInitiated(bytes32 indexed vestingId, address indexed from, address indexed to);

    /**
     * @notice Emitted when a vesting ownership transfer is completed.
     * @dev Emitted when a vesting ownership transfer is completed via {acceptVestingTransfer}
     * or {directVestingTransfer}.
     * @param vestingId The identifier of the transferred vesting schedule.
     * @param oldRecipient The previous recipient who initiated or was removed from the transfer.
     * @param newRecipient The new recipient who now owns the vesting schedule.
     */
    event VestingTransferAccepted(
        bytes32 indexed vestingId,
        address indexed oldRecipient,
        address indexed newRecipient
    );

    /**
     * @notice Emitted when a pending vesting transfer is cancelled.
     * @dev Emitted when a pending vesting transfer is cancelled via {cancelVestingTransfer}.
     * @param vestingId The identifier of the vesting schedule whose transfer was cancelled.
     */
    event VestingTransferCancelled(bytes32 indexed vestingId);

    /**
     * @notice Emitted when the maximum batch size is updated.
     * @dev Emitted when the maximum batch size is updated via {setMaxBatchSize}.
     * @param oldMax The previous maximum batch size.
     * @param newMax The new maximum batch size.
     */
    event MaxBatchSizeUpdated(uint256 oldMax, uint256 newMax);

    /**
     * @notice Emitted when the maximum revoke batch size is updated.
     * @dev Emitted when the maximum revoke batch size is updated via {setMaxRevokeBatchSize}.
     * @param oldMax The previous maximum revoke batch size.
     * @param newMax The new maximum revoke batch size.
     */
    event MaxRevokeBatchSizeUpdated(uint256 oldMax, uint256 newMax);

    /**
     * @notice Emitted when a vesting-specific encrypted amount is disclosed to a third party.
     * @dev Emitted when a vesting-specific encrypted amount is disclosed to a third party
     * via {discloseToParty} or {adminDiscloseToParty}.
     * @param vestingId The identifier of the vesting schedule being disclosed.
     * @param discloser The address that initiated the disclosure.
     * @param party The third-party address granted decryption access.
     * @param disclosureType The type of encrypted amount disclosed.
     * @param encryptedAmount The FHE-encrypted amount disclosed.
     */
    event AmountDisclosed(
        bytes32 indexed vestingId,
        address indexed discloser,
        address indexed party,
        DisclosureType disclosureType,
        euint128 encryptedAmount
    );

    /**
     * @notice Emitted when an arbitrary encrypted handle is disclosed to a third party.
     * @dev Emitted when an arbitrary encrypted handle is disclosed to a third party
     * via {discloseHandleToParty}.
     * @param discloser The address that initiated the disclosure.
     * @param party The third-party address granted decryption access.
     * @param encryptedAmount The FHE-encrypted handle disclosed.
     */
    event HandleDisclosedToParty(address indexed discloser, address indexed party, euint128 encryptedAmount);

    /**
     * @notice Emitted when a vesting position is split into two positions.
     * @dev Emitted when a vesting position is split via {splitVesting}.
     *
     * The original position retains the `N/D` fraction of both allocation and claimed amounts.
     * The new position receives the remainder via subtraction.
     *
     * @param originalVestingId The identifier of the original vesting schedule being split.
     * @param newVestingId The identifier assigned to the newly created vesting schedule.
     * @param newRecipient The recipient address of the new vesting schedule.
     * @param origAllocation The FHE-encrypted remaining allocation of the original position.
     * @param newAllocation The FHE-encrypted allocation assigned to the new position.
     */
    event VestingSplit(
        bytes32 indexed originalVestingId,
        bytes32 indexed newVestingId,
        address indexed newRecipient,
        euint128 origAllocation,
        euint128 newAllocation
    );

    // ============================================================
    //                           ERRORS
    // ============================================================

    /// @notice The provided admin address is the zero address.
    error InvalidAdmin();

    /// @notice The provided fee collector address is the zero address.
    error InvalidFeeCollector();

    /// @notice The fee collector role transfer target is the current caller, which would empty the role.
    error RedundantRoleTransfer();

    /// @notice The provided recipient address is the zero address.
    error InvalidRecipient();

    /// @notice The start or end timestamps are invalid (e.g., start >= end or in the past).
    error InvalidTimestamps();

    /// @notice The basis points values exceed 10000 or are otherwise invalid.
    error InvalidBps();

    /// @notice The cliff duration exceeds the total vesting duration.
    error CliffExceedsDuration();

    /// @notice No vesting schedule exists for the given vesting ID.
    error VestingNotFound();

    /// @notice The vesting schedule has already been revoked.
    error VestingAlreadyRevoked();

    /// @notice The vesting schedule is not marked as revocable.
    error VestingNotRevocable();

    /// @notice The vesting schedule has already ended or been fully claimed.
    error VestingEnded();

    /// @notice The claim is locked due to the timelock period not yet elapsed.
    error ClaimLocked();

    /// @notice The ETH sent with the transaction is less than the required gas fee.
    error InsufficientGasFee();

    /// @notice The caller is not the recipient of the vesting schedule.
    error NotRecipient();

    /// @notice The caller is not the pending recipient of the vesting transfer.
    error NotPendingRecipient();

    /// @notice No pending transfer exists for the given vesting schedule.
    error NoPendingTransfer();

    /// @notice A transfer is already pending for the given vesting schedule.
    error TransferAlreadyPending();

    /// @notice The transfer target is the same as the current recipient.
    error CannotTransferToSelf();

    /// @notice The transfer target is the zero address.
    error CannotTransferToZero();

    /// @notice An ETH transfer failed.
    error TransferFailed();

    /// @notice The token address matches the vesting distribution token and cannot be recovered.
    error SameToken();

    /// @notice The batch array is empty.
    error EmptyBatch();

    /// @notice The input arrays have mismatched lengths.
    error ArrayLengthMismatch();

    /// @notice The batch size exceeds the configured maximum.
    error BatchTooLarge();

    /// @notice The new maximum batch size is invalid (zero or unreasonably large).
    error InvalidMaxBatchSize();

    /// @notice The vesting IDs in a batch operation are not in strictly ascending order.
    error VestingIdsNotStrictlyAsc();

    /// @notice The provided party address is invalid (zero address or self).
    error InvalidParty();

    /// @notice The caller does not have ACL permission on the provided FHE handle.
    error HandleNotAllowed();

    /// @notice Unexpected ETH was sent to a function that does not accept it.
    error UnexpectedETH();

    /// @notice The vesting transfer has expired and can no longer be accepted.
    error TransferExpired();

    /// @notice The provided transfer duration is invalid.
    error InvalidTransferDuration();

    /// @notice The timelock duration would cause an arithmetic overflow.
    error TimelockOverflow();

    /// @notice The denominator for a vesting split is zero or invalid.
    error InvalidSplitDenominator();

    /// @notice The recipient's vesting array does not contain the vesting at the recorded index.
    error RecipientIndexMismatch();

    /// @notice `splitVesting` was called on a clone whose `SPLIT_ENABLED` immutable flag is `false`.
    error SplitDisabled();

    /// @notice `pause` / `unpause` was called on a clone whose `PAUSABLE_ENABLED` immutable flag is `false`.
    error PausableDisabled();
}
