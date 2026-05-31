// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

// FHEVM imports
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE} from "@fhevm/solidity/lib/FHE.sol";

// OpenZeppelin imports
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

// Solady imports
import {LibClone} from "solady/src/utils/LibClone.sol";

// Local imports
import {ConfidentialVestingManager} from "../vesting/ConfidentialVestingManager.sol";
import {IConfidentialVestingFactory} from "../interfaces/IConfidentialVestingFactory.sol";

/**
 * @title ConfidentialVestingFactory
 * @author TokenOps
 * @notice Factory for deploying confidential vesting manager clones with deterministic addresses.
 * @dev Factory for deploying {ConfidentialVestingManager} clones via EIP-1167 minimal proxies
 * with immutable arguments.
 *
 * Each clone is deployed deterministically using solady's {LibClone} with a salt derived from
 * `keccak256(abi.encode(msg.sender, userSalt))`, providing frontrun protection since only the
 * original caller can deploy to the predicted address.
 *
 * The factory manages fee configuration (defaults + per-creator overrides) and resolves the
 * fee type and amount for each deployment. Callers only specify the token address; the factory
 * decides fees based on defaults and per-creator custom fee overrides.
 *
 * Immutable arguments packed into clone bytecode (87 bytes):
 *
 * - TOKEN (20 bytes) — ERC-7984 token address
 * - FEE_TYPE (1 byte) — `0` = Gas, `1` = DistributionToken
 * - FEE (32 bytes) — wei for Gas, BPS for DistributionToken
 * - DEPLOYMENT_BLOCK_NUMBER (32 bytes) — Arbitrum-aware block number
 * - SPLIT_ENABLED (1 byte) — `0` disables `splitVesting`, `1` enables it
 * - PAUSABLE_ENABLED (1 byte) — `0` disables `pause`/`unpause` and withholds `PAUSER_ROLE`; `1` enables it
 *
 * Token trust assumption: the TOKEN address is baked into clone bytecode and cannot be
 * changed post-deployment. The manager assumes a standard ERC-7984 token — fee-on-transfer
 * and rebase tokens are not supported. Deployers must audit the token contract before
 * creating managers. See `docs/reentrancy-guard-analysis.md` for the full analysis.
 *
 * @custom:security-contact security@zama.ai
 */
contract ConfidentialVestingFactory is IConfidentialVestingFactory, AccessControl {
    // ============================================================
    //                           ROLES
    // ============================================================

    /// @notice Role identifier for fee management operations.
    /// @dev Role identifier for addresses authorized to manage fee configuration.
    bytes32 public constant FEE_MANAGER_ROLE = keccak256("FEE_MANAGER_ROLE");

    // ============================================================
    //                           STATE
    // ============================================================

    /// @notice Address of the manager implementation that all clones delegate to.
    /// @dev Address of the {ConfidentialVestingManager} implementation that all clones delegate to.
    address public immutable implementation;

    /// @notice Default gas fee (in wei) for manager deployments.
    /// @dev Default gas fee in wei charged for each manager deployment.
    uint256 public defaultGasFee;

    /// @notice Default token fee (in basis points) for DistributionToken fee type.
    /// @dev Default token fee in basis points for DistributionToken fee type.
    uint256 public defaultTokenFee;

    /// @notice Default fee type for new manager deployments.
    /// @dev Default fee type for new manager deployments.
    FeeType public defaultFeeType;

    /// @notice Address that receives fees from newly deployed managers.
    /// @dev Fee collector address assigned to newly deployed managers.
    address public feeCollector;

    /// @notice Per-creator custom fee overrides.
    /// @dev Per-creator custom fee overrides.
    mapping(address creator => CustomFee) private _customFees;

    // ============================================================
    //                          CONSTANTS
    // ============================================================

    uint256 private constant MAX_FEE_BPS = 10000;

    // ============================================================
    //                         CONSTRUCTOR
    // ============================================================

    /**
     * @notice Deploys the factory with a pre-deployed manager implementation.
     * @dev Deploys the factory with a pre-deployed {ConfidentialVestingManager} implementation.
     *
     * The implementation (and its extension) must be deployed externally before constructing
     * the factory. This enables each component to be deployed via CREATE3 with its own salt
     * for cross-chain deterministic addresses.
     *
     * Initializes the FHE coprocessor and sets up initial roles and fee configuration.
     *
     * Requirements:
     *
     * - `_implementation` cannot be the zero address.
     * - `admin` cannot be the zero address.
     * - `initialFeeCollector` cannot be the zero address.
     * - `initialDefaultTokenFee` must not exceed 10000 BPS.
     *
     * @param _implementation The deployed {ConfidentialVestingManager} implementation address.
     * @param admin The address that receives `DEFAULT_ADMIN_ROLE` and `FEE_MANAGER_ROLE`.
     * @param initialFeeCollector The initial fee collector address for new managers.
     * @param initialDefaultGasFee The initial default gas fee in wei.
     * @param initialDefaultTokenFee The initial default token fee in basis points.
     * @param initialDefaultFeeType The initial default fee type for new managers.
     */
    constructor(
        address _implementation,
        address admin,
        address initialFeeCollector,
        uint256 initialDefaultGasFee,
        uint256 initialDefaultTokenFee,
        FeeType initialDefaultFeeType
    ) {
        if (_implementation == address(0)) revert InvalidImplementation();
        if (admin == address(0)) revert InvalidAdmin();
        if (initialFeeCollector == address(0)) revert InvalidFeeCollector();
        if (initialDefaultTokenFee > MAX_FEE_BPS) revert InvalidFeeBps();

        // Initialize FHE coprocessor
        FHE.setCoprocessor(ZamaConfig.getEthereumCoprocessorConfig());

        // Store externally-deployed implementation
        implementation = _implementation;

        // Set initial state
        feeCollector = initialFeeCollector;
        defaultGasFee = initialDefaultGasFee;
        defaultTokenFee = initialDefaultTokenFee;
        defaultFeeType = initialDefaultFeeType;

        // Grant roles
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(FEE_MANAGER_ROLE, admin);
    }

    // ============================================================
    //                      WRITE FUNCTIONS
    // ============================================================

    /// @inheritdoc IConfidentialVestingFactory
    function createManager(address token, bytes32 userSalt) external returns (address manager) {
        manager = _deployManager(token, userSalt, msg.sender, true, true);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function createManagerWithOptions(
        address token,
        bytes32 userSalt,
        bool splitEnabled,
        bool pausableEnabled
    ) external returns (address manager) {
        manager = _deployManager(token, userSalt, msg.sender, splitEnabled, pausableEnabled);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function setDefaultGasFee(uint256 fee) external onlyRole(FEE_MANAGER_ROLE) {
        uint256 oldFee = defaultGasFee;
        defaultGasFee = fee;
        emit DefaultGasFeeUpdated(oldFee, fee);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function setDefaultTokenFee(uint256 fee) external onlyRole(FEE_MANAGER_ROLE) {
        if (fee > MAX_FEE_BPS) revert InvalidFeeBps();
        uint256 oldFee = defaultTokenFee;
        defaultTokenFee = fee;
        emit DefaultTokenFeeUpdated(oldFee, fee);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function setDefaultFeeType(FeeType feeType) external onlyRole(FEE_MANAGER_ROLE) {
        FeeType oldType = defaultFeeType;
        defaultFeeType = feeType;
        emit DefaultFeeTypeChanged(oldType, feeType);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function resetGasFee() external onlyRole(FEE_MANAGER_ROLE) {
        uint256 oldFee = defaultGasFee;
        defaultGasFee = 0;
        emit DefaultGasFeeUpdated(oldFee, 0);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function resetTokenFee() external onlyRole(FEE_MANAGER_ROLE) {
        uint256 oldFee = defaultTokenFee;
        defaultTokenFee = 0;
        emit DefaultTokenFeeUpdated(oldFee, 0);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function setCustomFee(
        address creator,
        FeeType feeType,
        uint256 gasFee,
        uint256 tokenFee
    ) external onlyRole(FEE_MANAGER_ROLE) {
        if (tokenFee > MAX_FEE_BPS) revert InvalidFeeBps();
        _customFees[creator] = CustomFee({
            enabled: true,
            preferredFeeType: feeType,
            gasFee: gasFee,
            tokenFee: tokenFee
        });
        emit CustomFeeSet(creator, feeType, gasFee, tokenFee);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function disableCustomFee(address creator) external onlyRole(FEE_MANAGER_ROLE) {
        delete _customFees[creator];
        emit CustomFeeDisabled(creator);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function setFeeCollector(address newCollector) external onlyRole(FEE_MANAGER_ROLE) {
        if (newCollector == address(0)) revert InvalidFeeCollector();
        address oldCollector = feeCollector;
        feeCollector = newCollector;
        emit FeeCollectorUpdated(oldCollector, newCollector);
    }

    // ============================================================
    //                       VIEW FUNCTIONS
    // ============================================================

    /// @inheritdoc IConfidentialVestingFactory
    function predictManagerAddress(address token, bytes32 userSalt, address deployer) external view returns (address) {
        return _predictAddress(token, userSalt, deployer, true, true);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function predictManagerAddressWithOptions(
        address token,
        bytes32 userSalt,
        address deployer,
        bool splitEnabled,
        bool pausableEnabled
    ) external view returns (address) {
        return _predictAddress(token, userSalt, deployer, splitEnabled, pausableEnabled);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function getInitCodeHash(address token, address deployer) external view returns (bytes32) {
        (FeeType feeType, uint256 fee) = _resolveFee(deployer);
        bytes memory args = _packImmutableArgs(token, feeType, fee, true, true);
        return LibClone.initCodeHash(implementation, args);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function getInitCodeHashWithOptions(
        address token,
        address deployer,
        bool splitEnabled,
        bool pausableEnabled
    ) external view returns (bytes32) {
        (FeeType feeType, uint256 fee) = _resolveFee(deployer);
        bytes memory args = _packImmutableArgs(token, feeType, fee, splitEnabled, pausableEnabled);
        return LibClone.initCodeHash(implementation, args);
    }

    /// @inheritdoc IConfidentialVestingFactory
    function getCustomFee(address creator) external view returns (CustomFee memory) {
        return _customFees[creator];
    }

    // ============================================================
    //                     INTERNAL FUNCTIONS
    // ============================================================

    /**
     * @dev Resolves the fee type and amount for a given creator in a single storage read.
     *
     * If the creator has a custom fee enabled, returns their preferred fee type and the
     * matching fee amount (gasFee for type 0, tokenFee for type 1). Otherwise returns the
     * factory defaults.
     */
    function _resolveFee(address creator) internal view returns (FeeType feeType, uint256 fee) {
        CustomFee storage custom = _customFees[creator];
        if (custom.enabled) {
            feeType = custom.preferredFeeType;
            fee = feeType == FeeType.Gas ? custom.gasFee : custom.tokenFee;
        } else {
            feeType = defaultFeeType;
            fee = feeType == FeeType.Gas ? defaultGasFee : defaultTokenFee;
        }
    }

    /**
     * @notice Deploys and initializes a new manager clone with deterministic addressing.
     * @dev Deploys a new manager clone with immutable arguments and initializes it.
     *
     * Validates parameters, resolves fees, packs immutable args, deploys the clone
     * deterministically, and calls {ConfidentialVestingManager-initialize} on the new clone.
     *
     * Emits a {ManagerCreated} event.
     *
     * @param token The ERC-7984 token address for the vesting manager.
     * @param userSalt The user-provided salt for deterministic address generation.
     * @param deployer The address deploying the manager (used for salt derivation).
     * @param splitEnabled Whether {ConfidentialVestingManagerExtension-splitVesting} is
     * callable on this clone. Baked into clone bytecode and immutable thereafter.
     * @param pausableEnabled Whether {ConfidentialVestingManagerExtension-pause} and
     * {ConfidentialVestingManagerExtension-unpause} are callable on this clone. When `false`,
     * the clone does not grant `PAUSER_ROLE` at initialization and the pause entry points
     * revert with `PausableDisabled`. Baked into clone bytecode and immutable thereafter.
     * @return manager The address of the newly deployed manager clone.
     */
    function _deployManager(
        address token,
        bytes32 userSalt,
        address deployer,
        bool splitEnabled,
        bool pausableEnabled
    ) internal returns (address manager) {
        if (token == address(0)) revert InvalidToken();

        (FeeType feeType, uint256 fee) = _resolveFee(deployer);
        bytes memory args = _packImmutableArgs(token, feeType, fee, splitEnabled, pausableEnabled);
        bytes32 salt = _deriveSalt(deployer, userSalt);

        manager = LibClone.cloneDeterministic(implementation, args, salt);

        emit ManagerCreated(manager, deployer, token, feeType, fee, userSalt);

        ConfidentialVestingManager(payable(manager)).initialize(deployer, feeCollector);
    }

    /**
     * @notice Predicts the deterministic address of a clone before deployment.
     * @dev Predicts the deterministic address of a clone before deployment.
     *
     * @param token The ERC-7984 token address for the vesting manager.
     * @param userSalt The user-provided salt for address prediction.
     * @param deployer The address that will deploy the manager.
     * @param splitEnabled Whether the predicted clone will allow splitting vestings.
     * @param pausableEnabled Whether the predicted clone will honor pause/unpause calls.
     * @return The predicted deterministic address of the clone.
     */
    function _predictAddress(
        address token,
        bytes32 userSalt,
        address deployer,
        bool splitEnabled,
        bool pausableEnabled
    ) internal view returns (address) {
        (FeeType feeType, uint256 fee) = _resolveFee(deployer);
        bytes memory args = _packImmutableArgs(token, feeType, fee, splitEnabled, pausableEnabled);
        bytes32 salt = _deriveSalt(deployer, userSalt);
        return LibClone.predictDeterministicAddress(implementation, args, salt, address(this));
    }

    /**
     * @notice Packs immutable arguments into bytes for clone bytecode.
     * @dev Packs immutable arguments into bytes for clone bytecode.
     *
     * Layout: TOKEN (20) | FEE_TYPE (1) | FEE (32) | BLOCK_NUMBER (32) | SPLIT_ENABLED (1) | PAUSABLE_ENABLED (1)
     *
     * @param token The ERC-7984 token address.
     * @param feeType The fee model (Gas or DistributionToken).
     * @param fee The fee amount (wei or basis points).
     * @param splitEnabled Whether `splitVesting` is callable on the deployed clone.
     * @param pausableEnabled Whether `pause`/`unpause` and `PAUSER_ROLE` are active on the deployed clone.
     * @return The packed immutable arguments as raw bytes.
     */
    function _packImmutableArgs(
        address token,
        FeeType feeType,
        uint256 fee,
        bool splitEnabled,
        bool pausableEnabled
    ) internal view returns (bytes memory) {
        return abi.encodePacked(token, feeType, fee, _getBlockNumberish(), splitEnabled, pausableEnabled);
    }

    /**
     * @notice Returns the current block number, with Arbitrum L2 support.
     * @dev Returns the current block number, with Arbitrum L2 block number support.
     *
     * On Arbitrum chains, `block.number` returns the L1 block number approximation. This
     * function detects the ArbSys precompile at `0x64` and uses `arbBlockNumber()` for the
     * actual L2 block number.
     *
     * @return The current block number (L2 on Arbitrum, L1 elsewhere).
     */
    function _getBlockNumberish() internal view returns (uint256) {
        address arbSys = 0x0000000000000000000000000000000000000064;

        if (arbSys.code.length > 0) {
            // solhint-disable-next-line avoid-low-level-calls
            (bool success, bytes memory data) = arbSys.staticcall(abi.encodeWithSelector(0xa3b1b31d));
            if (success && data.length >= 32) {
                return abi.decode(data, (uint256));
            }
        }

        return block.number;
    }

    /**
     * @notice Derives a frontrun-protected salt from the deployer and user-provided salt.
     * @dev Derives a frontrun-protected salt from the deployer address and user-provided salt.
     *
     * @param deployer The address of the deployer.
     * @param userSalt The user-provided salt component.
     * @return The derived salt combining deployer and user salt.
     */
    function _deriveSalt(address deployer, bytes32 userSalt) internal pure returns (bytes32) {
        return keccak256(abi.encode(deployer, userSalt));
    }
}
