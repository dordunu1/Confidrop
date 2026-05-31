// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {LibClone} from "solady/src/utils/LibClone.sol";
import {ConfidentialAirdropCloneable} from "../ConfidentialAirdropCloneable.sol";
import {IConfidentialAirdropFactory} from "../interfaces/IConfidentialAirdropFactory.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";

/// @title ConfidentialAirdropFactory
/// @author TokenOps
/// @notice Factory contract for creating ConfidentialAirdrop clones using CREATE2 with immutable args
/// @dev Uses solady's LibClone for deterministic address generation with EIP-1167 minimal proxies
///      Supports funding of airdrops with encrypted amounts before deployment
///      Salt is derived from params + msg.sender to prevent frontrunning and collision attacks
///
///      Immutable args layout (57 bytes total):
///      - bytes [0:20)   : TOKEN address (20 bytes)
///      - bytes [20:52)  : GAS_FEE uint256 (32 bytes)
///      - bytes [52:56)  : START_TIME uint32 (4 bytes)
///      - bytes [56:57)  : CAN_EXTEND_CLAIM_WINDOW bool (1 byte)
contract ConfidentialAirdropFactory is IConfidentialAirdropFactory, ZamaEthereumConfig, AccessControl {
    //================================================
    // ROLES
    //================================================
    /// @notice Role identifier for addresses authorized to manage fees
    bytes32 public constant FEE_MANAGER_ROLE = keccak256("FEE_MANAGER_ROLE");

    //================================================
    // STATE
    //================================================
    /// @notice The implementation contract address for clones
    address public immutable implementation;
    /// @notice The default gas fee for airdrop deployments
    uint256 public defaultGasFee;
    /// @notice The fee collector address
    address public feeCollector;
    /// @notice Custom gas fees for specific campaign creators
    mapping(address campaignCreator => CustomFee customFee) private _customFees;

    /// @notice Constructor
    /// @param implementation_ The implementation contract address for clones
    /// @param feeCollector_ The fee collector address
    /// @param defaultGasFee_ The default gas fee for airdrop deployments
    /// @param admin The admin address that can manage roles and fees
    constructor(address implementation_, address feeCollector_, uint256 defaultGasFee_, address admin) {
        if (admin == address(0) || implementation_ == address(0) || feeCollector_ == address(0)) {
            revert InvalidAddress();
        }
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(FEE_MANAGER_ROLE, admin);
        implementation = implementation_;
        feeCollector = feeCollector_;
        defaultGasFee = defaultGasFee_;
    }

    /// @notice Creates a new ConfidentialAirdrop clone using CREATE2 with immutable args
    /// @param params The airdrop parameters
    /// @param userSalt User-provided salt for deterministic address generation
    /// @return airdrop The address of the newly created ConfidentialAirdrop clone
    /// @dev Salt is derived deterministically from msg.sender + userSalt for frontrun protection
    ///      Gas fee is determined by factory's custom fee for caller or defaultGasFee
    ///      Users can create multiple airdrops with same params by using different userSalts
    function createConfidentialAirdrop(
        AirdropParams calldata params,
        bytes32 userSalt
    ) external returns (address airdrop) {
        // Validate token address (part of immutable args, can't be validated in initialize)
        if (params.token == address(0)) revert InvalidAddress();

        // Deploy and initialize the airdrop
        uint256 gasFee;
        (airdrop, gasFee) = _deployAirdrop(params, userSalt, msg.sender);

        emit ConfidentialAirdropCreated(
            airdrop,
            params.token,
            params.admin,
            feeCollector,
            gasFee,
            params.startTime,
            params.endTime,
            params.canExtendClaimWindow,
            msg.sender,
            userSalt
        );

        return airdrop;
    }

    /// @notice Creates and funds a new ConfidentialAirdrop in a single transaction
    /// @param params The airdrop parameters
    /// @param userSalt User-provided salt for deterministic address generation
    /// @param encryptedAmount The encrypted amount to fund the airdrop with
    /// @param inputProof The input proof for the encrypted amount
    /// @return airdrop The address of the newly created and funded ConfidentialAirdrop contract
    /// @dev Gas fee is determined by factory's custom fee for caller or defaultGasFee
    function createAndFundConfidentialAirdrop(
        AirdropParams calldata params,
        bytes32 userSalt,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (address airdrop) {
        // Validate token address (part of immutable args, can't be validated in initialize)
        if (params.token == address(0)) revert InvalidAddress();

        // Deploy and initialize the airdrop
        uint256 gasFee;
        (airdrop, gasFee) = _deployAirdrop(params, userSalt, msg.sender);

        emit ConfidentialAirdropCreated(
            airdrop,
            params.token,
            params.admin,
            feeCollector,
            gasFee,
            params.startTime,
            params.endTime,
            params.canExtendClaimWindow,
            msg.sender,
            userSalt
        );

        // Fund the newly created airdrop
        _fundAirdrop(params.token, airdrop, encryptedAmount, inputProof);

        return airdrop;
    }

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
    ///
    ///      PREREQUISITES:
    ///      1. Caller must have sufficient token balance
    ///      2. Caller must set factory as operator: token.setOperator(factory, deadline)
    ///      3. Caller must provide valid encrypted amount and proof
    ///
    ///      IMPORTANT: Save the exact AirdropParams, userSalt, deployer address, and gasFee used for funding.
    ///      We will need identical parameters to deploy the airdrop at the same address.
    function fundConfidentialAirdrop(
        address token,
        AirdropParams calldata params,
        bytes32 userSalt,
        address deployer,
        uint256 gasFee,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external {
        address airdropAddress = predictAirdropAddress(params, userSalt, deployer, gasFee);
        _fundAirdrop(token, airdropAddress, encryptedAmount, inputProof);
    }

    /// @notice Predicts the address of a ConfidentialAirdrop clone before deployment
    /// @param params The airdrop parameters
    /// @param userSalt User-provided salt for deterministic address generation
    /// @param deployer The address that will deploy the airdrop
    /// @param gasFee The gas fee that will be used when deploying the airdrop
    /// @return predicted The predicted address of the ConfidentialAirdrop clone
    /// @dev Uses solady's LibClone.predictDeterministicAddress for clone address prediction
    function predictAirdropAddress(
        AirdropParams calldata params,
        bytes32 userSalt,
        address deployer,
        uint256 gasFee
    ) public view returns (address predicted) {
        // Pack immutable args
        bytes memory args = _packArgs(params.token, gasFee, params.startTime, params.canExtendClaimWindow);

        // Derive salt from userSalt + deployer for frontrun protection
        bytes32 salt = _getAirdropSalt(userSalt, deployer);

        // Predict address using solady's LibClone
        predicted = LibClone.predictDeterministicAddress(implementation, args, salt, address(this));

        return predicted;
    }

    /// @notice Computes the init code hash for a ConfidentialAirdrop clone
    /// @param params The airdrop parameters (excluding salt)
    /// @param gasFee The gas fee that will be used for the airdrop
    /// @return hash The keccak256 hash of the clone init code
    function getInitCodeHash(AirdropParams calldata params, uint256 gasFee) external view returns (bytes32 hash) {
        bytes memory args = _packArgs(params.token, gasFee, params.startTime, params.canExtendClaimWindow);
        return LibClone.initCodeHash(implementation, args);
    }

    //================================================
    // SETTERS
    //================================================

    /// @notice Sets the fee collector address
    /// @param newFeeCollector The new fee collector address
    function setFeeCollector(address newFeeCollector) external onlyRole(FEE_MANAGER_ROLE) {
        if (newFeeCollector == address(0)) revert InvalidAddress();
        feeCollector = newFeeCollector;
        emit FeeCollectorSet({admin: msg.sender, newFeeCollector: newFeeCollector});
    }

    /// @notice Sets the default gas fee
    /// @param newGasFee The new default gas fee
    function setDefaultGasFee(uint256 newGasFee) external onlyRole(FEE_MANAGER_ROLE) {
        uint256 oldGasFee = defaultGasFee;
        defaultGasFee = newGasFee;
        emit SetDefaultGasFee({admin: msg.sender, oldGasFee: oldGasFee, newGasFee: newGasFee});
    }

    /// @notice Sets a custom gas fee for a specific campaign creator
    /// @param campaignCreator The address of the campaign creator
    /// @param gasFee The custom gas fee
    function setCustomFee(address campaignCreator, uint256 gasFee) external onlyRole(FEE_MANAGER_ROLE) {
        if (campaignCreator == address(0)) revert InvalidAddress();

        _customFees[campaignCreator] = CustomFee({enabled: true, gasFee: gasFee});

        emit SetCustomFee({admin: msg.sender, enabled: true, campaignCreator: campaignCreator, gasFee: gasFee});
    }

    /// @notice Disables the custom fee for a specific campaign creator
    /// @param campaignCreator The address of the campaign creator
    function disableCustomFee(address campaignCreator) external onlyRole(FEE_MANAGER_ROLE) {
        if (campaignCreator == address(0)) revert InvalidAddress();

        delete _customFees[campaignCreator];
        emit SetCustomFee({admin: msg.sender, enabled: false, campaignCreator: campaignCreator, gasFee: 0});
    }

    //================================================
    // GETTERS
    //================================================

    /// @notice Gets the custom fee configuration for a specific campaign creator
    /// @param campaignCreator The address of the campaign creator
    /// @return The custom fee configuration
    function getCustomFee(address campaignCreator) external view returns (CustomFee memory) {
        return _customFees[campaignCreator];
    }

    //================================================
    // INTERNAL FUNCTIONS
    //================================================

    /// @notice Gets the gas fee for a specific campaign creator
    /// @param campaignCreator The address of the campaign creator
    /// @return The gas fee (custom or default)
    function _getFee(address campaignCreator) internal view returns (uint256) {
        CustomFee memory customFee = _customFees[campaignCreator];
        if (customFee.enabled) {
            return customFee.gasFee;
        }
        return defaultGasFee;
    }

    /// @notice Packs the immutable args for clone deployment
    /// @param token The confidential token address
    /// @param gasFee The gas fee for claims
    /// @param startTime The claim start time
    /// @param canExtendClaimWindow Whether the admin can extend the claim window
    /// @return args The packed immutable args (57 bytes)
    function _packArgs(
        address token,
        uint256 gasFee,
        uint32 startTime,
        bool canExtendClaimWindow
    ) internal pure returns (bytes memory args) {
        // Pack: TOKEN (20) + GAS_FEE (32) + START_TIME (4) + CAN_EXTEND (1) = 57 bytes
        args = abi.encodePacked(token, gasFee, startTime, canExtendClaimWindow);
    }

    /// @notice Funds an airdrop with encrypted tokens
    /// @param token The confidential token address
    /// @param airdropAddress The address of the airdrop (may not exist yet)
    /// @param encryptedAmount The encrypted amount to transfer
    /// @param inputProof The input proof for the encrypted amount
    /// @dev Internal function to fund an airdrop with encrypted tokens
    function _fundAirdrop(
        address token,
        address airdropAddress,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) internal {
        // Convert external encrypted input
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);

        // Grant temporary permission for the token contract to use the encrypted amount
        FHE.allowTransient(amount, token);

        // Transfer tokens to the airdrop address (may not exist yet!)
        euint64 transferredAmount = IERC7984(token).confidentialTransferFrom(msg.sender, airdropAddress, amount);

        // Emits the actual amount transferred
        emit ConfidentialAirdropFunded(airdropAddress, token, transferredAmount);
    }

    /// @notice Deploys and initializes a new airdrop clone
    /// @param params The airdrop parameters
    /// @param userSalt User-provided salt for deterministic address generation
    /// @param deployer The address deploying the airdrop
    /// @return airdrop The address of the deployed airdrop
    /// @return gasFee The gas fee used for deployment
    /// @dev Internal function to reduce code duplication and stack depth
    function _deployAirdrop(
        AirdropParams calldata params,
        bytes32 userSalt,
        address deployer
    ) internal returns (address airdrop, uint256 gasFee) {
        // Get the gas fee for this deployer
        gasFee = _getFee(deployer);

        // Pack immutable args
        bytes memory args = _packArgs(params.token, gasFee, params.startTime, params.canExtendClaimWindow);

        // Derive salt from deployer + userSalt for frontrun protection
        bytes32 salt = _getAirdropSalt(userSalt, deployer);

        // Deploy clone using CREATE2 with immutable args
        airdrop = LibClone.cloneDeterministic(implementation, args, salt);

        // Initialize the clone
        ConfidentialAirdropCloneable(airdrop).initialize(params.admin, feeCollector, params.endTime);
    }

    /// @notice Derives deterministic salt from userSalt + deployer
    /// @param userSalt User-provided salt for deterministic address generation
    /// @param deployer The address that will deploy the airdrop
    /// @return salt The derived salt for CREATE2 deployment
    /// @dev Combines user salt with deployer address for frontrun protection
    ///      This allows users to create multiple airdrops with same params by using different userSalts
    ///      Uses abi.encode for collision resistance (safer than abi.encodePacked)
    function _getAirdropSalt(bytes32 userSalt, address deployer) internal pure returns (bytes32) {
        // Use abi.encode to prevent any theoretical hash collision attacks
        return keccak256(abi.encode(deployer, userSalt));
    }
}
