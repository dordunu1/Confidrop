// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {euint128} from "@fhevm/solidity/lib/FHE.sol";

/**
 * @title ConfidentialVestingManagerStorage
 * @author TokenOps
 * @notice EIP-7201 namespaced storage layout for the confidential vesting manager.
 * @dev EIP-7201 namespaced storage layout for {ConfidentialVestingManager}.
 *
 * Provides isolated storage for EIP-1167 clones deployed by {ConfidentialVestingFactory}.
 * Mutable state is stored in two EIP-7201 namespaced structs to avoid storage collisions
 * when multiple clones share the same implementation bytecode.
 *
 * Storage is split into two namespaces:
 *
 * - {MainStorage} (`erc7201:fhe.vesting.manager.main`): all plaintext state including
 *   vesting schedules, recipient tracking, and pending transfers.
 * - {EncryptedStorage} (`erc7201:fhe.vesting.manager.encrypted`): all FHE-encrypted state
 *   including allocation amounts, claimed amounts, and reserve counters.
 *
 * @custom:security-contact security@zama.ai
 */
abstract contract ConfidentialVestingManagerStorage {
    // ============================================================
    //                          CONSTANTS
    // ============================================================

    /**
     * @notice Maximum basis points value representing 100%.
     * @dev Maximum basis points representing 100%.
     */
    uint16 internal constant MAX_BPS = 10000;

    /**
     * @dev Minimum denominator for {splitVesting} to limit confidentiality leakage.
     * With D >= 10000, the observer only learns basis-point precision of the split ratio.
     */
    uint128 internal constant MIN_SPLIT_DENOMINATOR = 10000;

    // ============================================================
    //                          FEE TYPES
    // ============================================================

    /**
     * @notice Fee model for vesting managers.
     * @dev Fee model for vesting managers, set immutably at deployment.
     *
     * - `Gas`: recipients pay a fixed ETH amount (`msg.value`) on each claim.
     * - `DistributionToken`: a percentage (in BPS) is deducted from each claim amount.
     */
    enum FeeType {
        Gas,
        DistributionToken
    }

    // ============================================================
    //                       DATA STRUCTURES
    // ============================================================

    /**
     * @notice Transfer-related identity fields for a vesting schedule.
     * @dev Transfer-related fields for a vesting schedule.
     *
     * Packed into a single storage slot (26/32 bytes used). Accessed together during
     * ownership transfers in {ConfidentialVestingManager-_executeVestingTransfer}.
     *
     * Separated from {VestingSchedule} to guarantee slot isolation — no field from one
     * struct can leak into the other's slot due to Solidity packing rules. This ensures
     * each struct loads with exactly one SLOAD.
     */
    struct VestingIdentity {
        address recipient; // 20 bytes — the beneficiary who can claim tokens
        uint40 indexInRecipientArray; // 5 bytes  — position in recipient's vestingIds array (for O(1) swap-and-pop)
        bool isRevocable; // 1 byte   — whether a REVOKER_ROLE holder can revoke this vesting
    }

    /**
     * @notice Timing and calculation fields for a vesting schedule.
     * @dev Calculation-related fields for a vesting schedule.
     *
     * Packed into a single storage slot (28/32 bytes used). All fields are loaded in one
     * SLOAD by {ConfidentialVestingManager-_calculateVestedAmount}, enabling the plaintext
     * numerator/denominator optimization that achieves 2 FHE operations per vesting calculation.
     *
     * Separated from {VestingIdentity} to guarantee single-SLOAD access for vesting math.
     */
    struct VestingSchedule {
        uint32 startTimestamp; // 4 bytes — vesting start time
        uint32 endTimestamp; // 4 bytes — vesting end time (100% vested)
        uint32 revokeTimestamp; // 4 bytes — 0 if active, otherwise the revocation timestamp
        uint32 cliffReleaseTimestamp; // 4 bytes — computed as startTimestamp + cliffSeconds
        uint32 releaseIntervalSecs; // 4 bytes — discrete release cadence (0 = continuous)
        uint32 timelock; // 4 bytes — no claims until startTimestamp + timelock
        uint16 initialUnlockBps; // 2 bytes — percentage unlocked immediately at start
        uint16 cliffAmountBps; // 2 bytes — additional percentage unlocked at cliff
    }

    /**
     * @notice Pending two-step ownership transfer for a vesting schedule.
     * @dev Pending two-step ownership transfer for a vesting schedule.
     *
     * Created by {ConfidentialVestingManager-initiateVestingTransfer} and consumed by
     * {ConfidentialVestingManager-acceptVestingTransfer}.
     *
     * Packed into a single storage slot (32/32 bytes used):
     * `address(20) | uint48(6) | uint48(6) = 32 bytes`.
     */
    struct PendingTransfer {
        address newRecipient; // 20 bytes — proposed new recipient
        uint48 initiatedAt; // 6 bytes  — timestamp when transfer was initiated
        uint48 expiresAt; // 6 bytes  — timestamp after which transfer can no longer be accepted
    }

    /**
     * @notice Recipient membership + position in `allRecipients`.
     * @dev Packed into a single storage slot (31/32 bytes used): `uint248(31) | bool(1)`.
     *
     * Collapses the former pair of parallel mappings (`isRecipient` + `recipientIndex`) into
     * one slot, so registration writes and swap-and-pop removals touch a single SSTORE/SLOAD
     * instead of two. `index` is the position in `MainStorage.allRecipients` and is only
     * meaningful while `exists == true`.
     */
    struct RecipientSlot {
        uint248 index; // 31 bytes — position in `allRecipients` (valid iff `exists`)
        bool exists; // 1 byte   — membership flag
    }

    // ============================================================
    //                    EIP-7201 STORAGE LOCATIONS
    // ============================================================

    // keccak256(abi.encode(uint256(keccak256("fhe.vesting.manager.main")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 internal constant MAIN_STORAGE_LOCATION =
        0xbfba634f1dc3c18cb982759ad4fa411cf44c3384fd2f2edc307262f9a7892500;

    // keccak256(abi.encode(uint256(keccak256("fhe.vesting.manager.encrypted")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 internal constant ENCRYPTED_STORAGE_LOCATION =
        0x07b276080b002271d69f9ee4dcfe078ffb5f1c96d25298a5e0cba36223c7ab00;

    // ============================================================
    //                       STORAGE STRUCTS
    // ============================================================

    /**
     * @notice Plaintext mutable state for the vesting manager.
     * @dev Plaintext mutable state for the vesting manager.
     *
     * @custom:storage-location erc7201:fhe.vesting.manager.main
     */
    struct MainStorage {
        /// @dev Global nonce for generating unique vesting IDs via `bytes32(uint256(nonce++))`.
        /// Packed with `maxBatchSize` and `maxRevokeBatchSize` into a single 256-bit slot
        /// (128 + 64 + 64 = 256).
        uint128 vestingIdNonce;
        /// @dev Maximum number of vestings allowed in a single {batchCreateVesting} call.
        /// Adjustable by DEFAULT_ADMIN_ROLE via {setMaxBatchSize}. Default: 25.
        uint64 maxBatchSize;
        /// @dev Maximum number of vestings allowed in a single {batchRevokeVesting} call.
        /// Adjustable by DEFAULT_ADMIN_ROLE via {setMaxRevokeBatchSize}. Default: 25.
        uint64 maxRevokeBatchSize;
        /// @dev Vesting identity (recipient, index, revocable flag) keyed by vesting ID.
        mapping(bytes32 vestingId => VestingIdentity) vestingIdentity;
        /// @dev Vesting schedule (timing and BPS parameters) keyed by vesting ID.
        mapping(bytes32 vestingId => VestingSchedule) vestingSchedule;
        /// @dev Pending two-step ownership transfers keyed by vesting ID.
        mapping(bytes32 vestingId => PendingTransfer) pendingTransfers;
        /// @dev Ordered list of all addresses that currently have active vestings.
        address[] allRecipients;
        /// @dev Membership flag and position in `allRecipients`, packed into one slot per entry.
        /// `exists` is the quick lookup; `index` is used for O(1) swap-and-pop removal.
        mapping(address recipient => RecipientSlot) recipientSlot;
        /// @dev Ordered list of vesting IDs belonging to each recipient.
        mapping(address recipient => bytes32[] vestingIds) recipientVestings;
    }

    /**
     * @notice FHE-encrypted mutable state for the vesting manager.
     * @dev FHE-encrypted mutable state for the vesting manager.
     *
     * All values use `euint128` for arithmetic headroom. ERC-7984 tokens use `euint64`
     * balances (max ~1.84 x 10^19), but intermediate vesting calculations can produce
     * values up to 2^112. Results are cast back to `euint64` for token interactions.
     *
     * IMPORTANT: Every `euint128` stored here must have persistent ACL granted via
     * `FHE.allowThis()` before writing. Transient ACL from FHE operations is cleared
     * at the end of each transaction.
     *
     * @custom:storage-location erc7201:fhe.vesting.manager.encrypted
     */
    struct EncryptedStorage {
        /// @dev Total tokens reserved for active vesting schedules.
        euint128 numTokensReservedForVesting;
        /// @dev Total tokens reserved for accumulated fees (only used when `FeeType == DistributionToken`).
        euint128 numTokensReservedForFee;
        /// @dev Encrypted total allocation per vesting schedule.
        mapping(bytes32 vestingId => euint128) vestingAmount;
        /// @dev Cumulative settled amount per vesting schedule — the accounting baseline above
        /// which new claims are calculated. After a split, child positions inherit a proportional
        /// share of the parent's settled amount via floor-division.
        mapping(bytes32 vestingId => euint128) settledAmount;
    }

    // ============================================================
    //                      STORAGE ACCESSORS
    // ============================================================

    /**
     * @notice Returns the main plaintext storage pointer.
     * @dev Returns the {MainStorage} pointer using EIP-7201 assembly.
     * @return $ The storage pointer to the {MainStorage} struct.
     */
    function _getMainStorage() internal pure returns (MainStorage storage $) {
        assembly ("memory-safe") {
            $.slot := MAIN_STORAGE_LOCATION
        }
    }

    /**
     * @notice Returns the encrypted FHE storage pointer.
     * @dev Returns the {EncryptedStorage} pointer using EIP-7201 assembly.
     * @return $ The storage pointer to the {EncryptedStorage} struct.
     */
    function _getEncryptedStorage() internal pure returns (EncryptedStorage storage $) {
        assembly ("memory-safe") {
            $.slot := ENCRYPTED_STORAGE_LOCATION
        }
    }
}
