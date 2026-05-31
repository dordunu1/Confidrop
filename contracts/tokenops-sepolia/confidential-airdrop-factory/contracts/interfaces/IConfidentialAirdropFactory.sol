// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";

/// @title IConfidentialAirdropFactory
/// @author TokenOps
/// @notice Interface for the ConfidentialAirdrop factory contract
interface IConfidentialAirdropFactory {
    //================================================
    // STRUCTS
    //================================================

    /// @notice Custom fee configuration for a campaign creator
    struct CustomFee {
        bool enabled;
        uint256 gasFee;
    }

    /// @notice Parameters for creating an airdrop
    /// @dev Salt is derived deterministically from params + deployer for security
    /// @dev Struct is packed for gas optimization:
    ///      - Slot 0: token (20 bytes) + startTime (4 bytes) + endTime (4 bytes) +
    ///        canExtendClaimWindow (1 byte) + 3 bytes padding
    ///      - Slot 1: admin (20 bytes) + 12 bytes padding
    ///      Total: 2 slots instead of 4 (saves 64 bytes per struct)
    struct AirdropParams {
        address token; // 20 bytes
        uint32 startTime; // 4 bytes  - packed with token
        uint32 endTime; // 4 bytes  - packed with token
        bool canExtendClaimWindow; // 1 byte - packed with token
        address admin; // 20 bytes - new slot
    }

    //================================================
    // ERRORS
    //================================================
    error InvalidAddress();
    error InvalidDuration();
    error InvalidStartTime();
    error EndTimeInPast();

    //================================================
    // EVENTS
    //================================================

    /// @notice Emitted when a new ConfidentialAirdrop contract is created
    /// @param airdrop The address of the newly created airdrop contract
    /// @param token The address of the confidential token being airdropped
    /// @param admin The admin address with DEFAULT_ADMIN_ROLE
    /// @param feeCollector The address that can collect gas fees
    /// @param gasFee The gas fee amount required per claim
    /// @param startTime When claims can begin
    /// @param endTime When claims end
    /// @param canExtendClaimWindow Whether the admin can extend the claim window
    /// @param creator The address that created the airdrop
    /// @param userSalt The user-provided salt used for deterministic address generation
    event ConfidentialAirdropCreated(
        address indexed airdrop,
        address indexed token,
        address indexed admin,
        address feeCollector,
        uint256 gasFee,
        uint32 startTime,
        uint32 endTime,
        bool canExtendClaimWindow,
        address creator,
        bytes32 userSalt
    );

    /// @notice Emitted when an airdrop is funded with encrypted tokens
    /// @param airdrop The address of the airdrop that was funded
    /// @param token The address of the confidential token
    /// @param transferredAmount The encrypted amount that was transferred
    event ConfidentialAirdropFunded(address indexed airdrop, address indexed token, euint64 transferredAmount);

    /// @notice Emitted when the fee collector is updated
    /// @param admin The admin address that made the change
    /// @param newFeeCollector The new fee collector address
    event FeeCollectorSet(address indexed admin, address indexed newFeeCollector);

    /// @notice Emitted when the default gas fee is updated
    /// @param admin The admin address that made the change
    /// @param oldGasFee The old default gas fee
    /// @param newGasFee The new default gas fee
    event SetDefaultGasFee(address indexed admin, uint256 oldGasFee, uint256 newGasFee);

    /// @notice Emitted when a custom fee is set or disabled for a campaign creator
    /// @param admin The admin address that made the change
    /// @param enabled Whether the custom fee is enabled
    /// @param campaignCreator The campaign creator address
    /// @param gasFee The custom gas fee
    event SetCustomFee(address indexed admin, bool enabled, address indexed campaignCreator, uint256 gasFee);

    //================================================
    // FUNCTIONS
    //================================================

    /// @notice Creates a new ConfidentialAirdrop contract using CREATE2
    /// @param params The airdrop parameters
    /// @param userSalt User-provided salt for deterministic address generation
    /// @return The address of the newly created ConfidentialAirdrop contract
    function createConfidentialAirdrop(AirdropParams calldata params, bytes32 userSalt) external returns (address);

    /// @notice Creates and funds a new ConfidentialAirdrop in a single transaction
    /// @param params The airdrop parameters
    /// @param userSalt User-provided salt for deterministic address generation
    /// @param encryptedAmount The encrypted amount to fund the airdrop with
    /// @param inputProof The input proof for the encrypted amount
    /// @return The address of the newly created and funded ConfidentialAirdrop contract
    function createAndFundConfidentialAirdrop(
        AirdropParams calldata params,
        bytes32 userSalt,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (address);

    /// @notice Funds an existing airdrop (deployed or not) with encrypted tokens
    /// @param token The confidential token address
    /// @param params The airdrop parameters (to compute address if not deployed)
    /// @param userSalt User-provided salt for deterministic address generation
    /// @param deployer The address that will deploy the airdrop (used for address prediction)
    /// @param gasFee The gas fee that will be used when deploying the airdrop
    /// @param encryptedAmount The encrypted amount to transfer
    /// @param inputProof The input proof for the encrypted amount
    /// @dev Funds are sent to deterministic airdrop addresses. Airdrops can be created
    ///      either before or after this operation. If airdrop is never created with
    ///      matching parameters, funds will remain at the predicted address permanently.
    function fundConfidentialAirdrop(
        address token,
        AirdropParams calldata params,
        bytes32 userSalt,
        address deployer,
        uint256 gasFee,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external;

    /// @notice Predicts the address of a ConfidentialAirdrop contract before deployment
    /// @param params The airdrop parameters
    /// @param userSalt User-provided salt for deterministic address generation
    /// @param deployer The address that will deploy the airdrop
    /// @param gasFee The gas fee that will be used when deploying the airdrop
    /// @return The predicted address of the ConfidentialAirdrop contract
    /// @dev Salt is derived from keccak256(abi.encodePacked(deployer, userSalt))
    function predictAirdropAddress(
        AirdropParams calldata params,
        bytes32 userSalt,
        address deployer,
        uint256 gasFee
    ) external view returns (address);

    /// @notice Computes the init code hash for a ConfidentialAirdrop clone
    /// @param params The airdrop parameters (excluding salt)
    /// @param gasFee The gas fee that will be used for the airdrop
    /// @return The hash of the clone init code
    function getInitCodeHash(AirdropParams calldata params, uint256 gasFee) external view returns (bytes32);

    /// @notice Sets the fee collector address
    /// @param newFeeCollector The new fee collector address
    function setFeeCollector(address newFeeCollector) external;

    /// @notice Sets the default gas fee
    /// @param newGasFee The new default gas fee
    function setDefaultGasFee(uint256 newGasFee) external;

    /// @notice Sets a custom gas fee for a specific campaign creator
    /// @param campaignCreator The address of the campaign creator
    /// @param gasFee The custom gas fee
    function setCustomFee(address campaignCreator, uint256 gasFee) external;

    /// @notice Disables the custom fee for a specific campaign creator
    /// @param campaignCreator The address of the campaign creator
    function disableCustomFee(address campaignCreator) external;

    /// @notice Gets the custom fee configuration for a specific campaign creator
    /// @param campaignCreator The address of the campaign creator
    /// @return The custom fee configuration
    function getCustomFee(address campaignCreator) external view returns (CustomFee memory);

    /// @notice Gets the default gas fee
    /// @return The default gas fee
    function defaultGasFee() external view returns (uint256);

    /// @notice Gets the fee collector address
    /// @return The fee collector address
    function feeCollector() external view returns (address);

    /// @notice Gets the implementation contract address for clones
    /// @return The implementation contract address
    function implementation() external view returns (address);
}
