// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

/**
 * @title IConfidentialVestingFactory
 * @author TokenOps
 * @notice Interface for deploying and configuring confidential vesting manager clones.
 * @dev Interface for the {ConfidentialVestingFactory} contract.
 *
 * Defines the external API for deploying {ConfidentialVestingManager} clones via EIP-1167
 * minimal proxies with immutable arguments. Each clone is initialized with a specific
 * ERC-7984 token, fee configuration resolved by the factory, and deployment block number
 * baked into its bytecode.
 *
 * Fee resolution: the factory determines fee type and amount from defaults + per-creator
 * overrides. Callers only specify the token address; fee configuration is managed by
 * `FEE_MANAGER_ROLE` holders.
 *
 * @custom:security-contact security@zama.ai
 */
interface IConfidentialVestingFactory {
    // ============================================================
    //                           ENUMS
    // ============================================================

    /**
     * @notice Fee model applied to a vesting manager clone.
     * @dev Fee model applied to a vesting manager clone.
     *
     * - `Gas`: recipients pay a fixed ETH amount (`msg.value`) on each claim.
     * - `DistributionToken`: a percentage (in BPS) is deducted from each claim amount.
     */
    enum FeeType {
        Gas,
        DistributionToken
    }

    // ============================================================
    //                           STRUCTS
    // ============================================================

    /**
     * @notice Per-creator custom fee override configuration.
     * @dev Per-creator custom fee override, returned by {getCustomFee}.
     *
     * When `enabled` is true, the creator uses the custom fee configuration instead of
     * the factory defaults. `preferredFeeType` selects which fee model to use.
     * `gasFee` and `tokenFee` store the respective fee amounts.
     */
    struct CustomFee {
        bool enabled;
        FeeType preferredFeeType;
        uint256 gasFee;
        uint256 tokenFee;
    }

    // ============================================================
    //                           EVENTS
    // ============================================================

    /**
     * @notice Emitted when a new vesting manager clone is deployed.
     * @dev Emitted when a new vesting manager clone is deployed via {createManager}.
     * @param manager The address of the newly deployed manager clone.
     * @param creator The address that deployed the manager.
     * @param token The ERC-7984 confidential token address assigned to the clone.
     * @param feeType The fee model applied to the clone.
     * @param fee The fee amount (wei for Gas, BPS for DistributionToken).
     * @param salt The combined salt used for deterministic deployment.
     */
    event ManagerCreated(
        address indexed manager,
        address indexed creator,
        address indexed token,
        FeeType feeType,
        uint256 fee,
        bytes32 salt
    );

    /**
     * @notice Emitted when the default gas fee is updated.
     * @dev Emitted when the default gas fee is updated via {setDefaultGasFee}.
     * @param oldFee The previous default gas fee in wei.
     * @param newFee The new default gas fee in wei.
     */
    event DefaultGasFeeUpdated(uint256 oldFee, uint256 newFee);

    /**
     * @notice Emitted when the default token fee is updated.
     * @dev Emitted when the default token fee is updated via {setDefaultTokenFee}.
     * @param oldFee The previous default token fee in basis points.
     * @param newFee The new default token fee in basis points.
     */
    event DefaultTokenFeeUpdated(uint256 oldFee, uint256 newFee);

    /**
     * @notice Emitted when the default fee type is changed.
     * @dev Emitted when the default fee type is changed via {setDefaultFeeType}.
     * @param oldType The previous default fee type.
     * @param newType The new default fee type.
     */
    event DefaultFeeTypeChanged(FeeType oldType, FeeType newType);

    /**
     * @notice Emitted when a per-creator custom fee is configured.
     * @dev Emitted when a per-creator custom fee is configured via {setCustomFee}.
     * @param creator The creator address whose custom fee was set.
     * @param feeType The preferred fee type for this creator.
     * @param gasFee The custom gas fee in wei.
     * @param tokenFee The custom token fee in basis points.
     */
    event CustomFeeSet(address indexed creator, FeeType feeType, uint256 gasFee, uint256 tokenFee);

    /**
     * @notice Emitted when a per-creator custom fee is removed.
     * @dev Emitted when a per-creator custom fee is removed via {disableCustomFee}.
     * @param creator The creator address whose custom fee was disabled.
     */
    event CustomFeeDisabled(address indexed creator);

    /**
     * @notice Emitted when the fee collector address is updated.
     * @dev Emitted when the fee collector address is updated via {setFeeCollector}.
     * @param oldCollector The previous fee collector address.
     * @param newCollector The new fee collector address.
     */
    event FeeCollectorUpdated(address indexed oldCollector, address indexed newCollector);

    // ============================================================
    //                           ERRORS
    // ============================================================

    /**
     * @notice The provided token address is the zero address.
     * @dev The provided `token` address is the zero address.
     */
    error InvalidToken();

    /**
     * @notice The provided fee type is not a valid enum value.
     * @dev The provided `feeType` is not a valid fee type (must be 0 or 1).
     */
    error InvalidFeeType();

    /**
     * @notice The provided fee exceeds the maximum basis points (10000).
     * @dev The provided `fee` exceeds the maximum basis points (10000) for a
     * `DistributionToken` fee type.
     */
    error InvalidFeeBps();

    /**
     * @notice The provided fee collector address is the zero address.
     * @dev The provided `feeCollector` address is the zero address.
     */
    error InvalidFeeCollector();

    /**
     * @notice The provided admin address is the zero address.
     * @dev The provided `admin` address is the zero address.
     */
    error InvalidAdmin();

    /**
     * @notice The provided implementation address is the zero address.
     * @dev The provided `implementation` address is the zero address.
     */
    error InvalidImplementation();

    // ============================================================
    //                      WRITE FUNCTIONS
    // ============================================================

    /**
     * @notice Deploys a new vesting manager clone with deterministic addressing.
     * @dev Deploys a new {ConfidentialVestingManager} clone with immutable arguments.
     *
     * The clone is deployed at a deterministic address derived from:
     * `keccak256(abi.encode(msg.sender, userSalt))`. This provides frontrun protection
     * since only the original `msg.sender` can deploy to the predicted address.
     *
     * The clone is initialized with the caller as admin and the factory's current
     * {feeCollector} as fee collector. Fee type and amount are resolved from the factory's
     * defaults or the caller's custom fee override.
     *
     * Requirements:
     *
     * - `token` cannot be the zero address.
     * - The derived salt must not have been previously used.
     *
     * Emits a {ManagerCreated} event.
     *
     * @param token The ERC-7984 confidential token address for vesting distributions.
     * @param userSalt A user-provided salt for deterministic addressing.
     * @return manager The address of the deployed manager clone.
     */
    function createManager(address token, bytes32 userSalt) external returns (address manager);

    /**
     * @notice Deploys a new manager clone with explicit split and pause opt-outs.
     * @dev Same semantics as {createManager} but the `splitEnabled` and `pausableEnabled`
     * flags are baked into the clone's immutable args. The flags compose independently:
     *
     * - `splitEnabled = false` makes {ConfidentialVestingManagerExtension-splitVesting}
     *   revert with `SplitDisabled` on this clone.
     * - `pausableEnabled = false` withholds `PAUSER_ROLE` at initialization and makes
     *   {ConfidentialVestingManagerExtension-pause} / {ConfidentialVestingManagerExtension-unpause}
     *   revert with `PausableDisabled`. Combined with a non-pauser admin, this yields a
     *   trust-minimized vesting escrow that no party can freeze.
     *
     * Because the flags are baked into clone bytecode, a clone created with non-default
     * flags deploys to a different deterministic address than the same `(token, userSalt,
     * deployer)` triple passed to {createManager}; use {predictManagerAddressWithOptions}.
     *
     * Emits a {ManagerCreated} event.
     *
     * @param token The ERC-7984 confidential token address for vesting distributions.
     * @param userSalt A user-provided salt for deterministic addressing.
     * @param splitEnabled Whether `splitVesting` is callable on the deployed clone.
     * @param pausableEnabled Whether `pause`/`unpause` and `PAUSER_ROLE` are active on the deployed clone.
     * @return manager The address of the deployed manager clone.
     */
    function createManagerWithOptions(
        address token,
        bytes32 userSalt,
        bool splitEnabled,
        bool pausableEnabled
    ) external returns (address manager);

    /**
     * @notice Sets the default gas fee for new manager deployments.
     * @dev Sets the default gas fee for new manager deployments.
     *
     * Requirements:
     *
     * - The caller must have the `FEE_MANAGER_ROLE`.
     *
     * Emits a {DefaultGasFeeUpdated} event.
     *
     * @param fee The new default gas fee in wei.
     */
    function setDefaultGasFee(uint256 fee) external;

    /**
     * @notice Sets the default token fee for new manager deployments.
     * @dev Sets the default token fee for new manager deployments.
     *
     * Requirements:
     *
     * - The caller must have the `FEE_MANAGER_ROLE`.
     * - `fee` must not exceed 10000 BPS.
     *
     * Emits a {DefaultTokenFeeUpdated} event.
     *
     * @param fee The new default token fee in basis points.
     */
    function setDefaultTokenFee(uint256 fee) external;

    /**
     * @notice Sets the default fee type for new manager deployments.
     * @dev Sets the default fee type for new manager deployments.
     *
     * Requirements:
     *
     * - The caller must have the `FEE_MANAGER_ROLE`.
     * Emits a {DefaultFeeTypeChanged} event.
     *
     * @param feeType The new default fee type.
     */
    function setDefaultFeeType(FeeType feeType) external;

    /**
     * @notice Resets the default gas fee to zero.
     * @dev Resets the default gas fee to zero.
     *
     * Requirements:
     *
     * - The caller must have the `FEE_MANAGER_ROLE`.
     *
     * Emits a {DefaultGasFeeUpdated} event.
     */
    function resetGasFee() external;

    /**
     * @notice Resets the default token fee to zero.
     * @dev Resets the default token fee to zero.
     *
     * Requirements:
     *
     * - The caller must have the `FEE_MANAGER_ROLE`.
     *
     * Emits a {DefaultTokenFeeUpdated} event.
     */
    function resetTokenFee() external;

    /**
     * @notice Sets a custom fee override for a specific creator.
     * @dev Sets a custom fee override for a specific `creator`.
     *
     * When enabled, the `creator` uses the custom fee configuration instead of the
     * factory defaults for manager deployments.
     *
     * Requirements:
     *
     * - The caller must have the `FEE_MANAGER_ROLE`.
     * - `tokenFee` must not exceed 10000 BPS.
     *
     * Emits a {CustomFeeSet} event.
     *
     * @param creator The creator address to configure.
     * @param feeType The preferred fee type for this creator.
     * @param gasFee The custom gas fee in wei.
     * @param tokenFee The custom token fee in basis points.
     */
    function setCustomFee(address creator, FeeType feeType, uint256 gasFee, uint256 tokenFee) external;

    /**
     * @notice Removes a custom fee override, reverting to the factory defaults.
     * @dev Removes a custom fee override for `creator`, reverting to the factory defaults.
     *
     * Requirements:
     *
     * - The caller must have the `FEE_MANAGER_ROLE`.
     *
     * Emits a {CustomFeeDisabled} event.
     *
     * @param creator The creator address to reset.
     */
    function disableCustomFee(address creator) external;

    /**
     * @notice Updates the fee collector address for future manager deployments.
     * @dev Updates the fee collector address for future manager deployments.
     *
     * NOTE: This does not affect already-deployed managers. Each manager's fee collector
     * is set at initialization time and is controlled by its own `FEE_COLLECTOR_ROLE`.
     *
     * Requirements:
     *
     * - The caller must have the `FEE_MANAGER_ROLE`.
     * - `newCollector` cannot be the zero address.
     *
     * Emits a {FeeCollectorUpdated} event.
     *
     * @param newCollector The new fee collector address.
     */
    function setFeeCollector(address newCollector) external;

    // ============================================================
    //                       VIEW FUNCTIONS
    // ============================================================

    /**
     * @notice Returns the implementation contract address that all clones delegate to.
     * @dev Returns the address of the {ConfidentialVestingManager} implementation contract
     * that all clones delegate to.
     * @return The implementation contract address.
     */
    function implementation() external view returns (address);

    /**
     * @notice Returns the predicted address of a manager clone before deployment.
     * @dev Returns the predicted address of a manager clone before deployment.
     *
     * The address is deterministic based on the `token`, `userSalt`, and `deployer`.
     * Fee type and amount are resolved from the factory's current configuration for
     * the `deployer`. Useful for pre-computing addresses for off-chain systems.
     *
     * @param token The ERC-7984 confidential token address.
     * @param userSalt The user-provided salt.
     * @param deployer The address that will call {createManager}.
     * @return predicted The predicted clone address.
     */
    function predictManagerAddress(
        address token,
        bytes32 userSalt,
        address deployer
    ) external view returns (address predicted);

    /**
     * @notice Returns the predicted address of a manager clone with explicit option flags.
     * @dev Mirrors {predictManagerAddress} for clones deployed via
     * {createManagerWithOptions}. Each flag byte baked into clone bytecode changes the init
     * code hash, so every `(splitEnabled, pausableEnabled)` combination deploys to a
     * different deterministic address for the same `(token, userSalt, deployer)` triple.
     *
     * @param token The ERC-7984 confidential token address.
     * @param userSalt The user-provided salt.
     * @param deployer The address that will call {createManagerWithOptions}.
     * @param splitEnabled Whether the predicted clone will allow splitting vestings.
     * @param pausableEnabled Whether the predicted clone will honor pause/unpause calls.
     * @return predicted The predicted clone address for the specified option flags.
     */
    function predictManagerAddressWithOptions(
        address token,
        bytes32 userSalt,
        address deployer,
        bool splitEnabled,
        bool pausableEnabled
    ) external view returns (address predicted);

    /**
     * @notice Returns the init code hash for a clone with the given token and deployer.
     * @dev Returns the init code hash for a clone with the given `token` and `deployer`.
     *
     * Fee type and amount are resolved from the factory's current configuration for
     * the `deployer`. Useful for verifying clone deployments and for use with CREATE2
     * address prediction.
     *
     * @param token The ERC-7984 confidential token address.
     * @param deployer The address whose fee configuration to use.
     * @return hash The init code hash.
     */
    function getInitCodeHash(address token, address deployer) external view returns (bytes32 hash);

    /**
     * @notice Returns the init code hash for a clone with explicit option flags.
     * @dev Mirrors {getInitCodeHash} for clones deployed via {createManagerWithOptions}.
     * Each `(splitEnabled, pausableEnabled)` combination produces a distinct init code hash
     * because the flag bytes are baked into the clone's immutable args.
     *
     * @param token The ERC-7984 confidential token address.
     * @param deployer The address whose fee configuration to use.
     * @param splitEnabled Whether the target clone enables `splitVesting`.
     * @param pausableEnabled Whether the target clone enables the pause mechanism.
     * @return hash The init code hash for the specified option flags.
     */
    function getInitCodeHashWithOptions(
        address token,
        address deployer,
        bool splitEnabled,
        bool pausableEnabled
    ) external view returns (bytes32 hash);

    /**
     * @notice Returns the default gas fee in wei for new manager deployments.
     * @dev Returns the default gas fee in wei for new manager deployments.
     * @return The default gas fee in wei.
     */
    function defaultGasFee() external view returns (uint256);

    /**
     * @notice Returns the default token fee in basis points for new manager deployments.
     * @dev Returns the default token fee in basis points for new manager deployments.
     * @return The default token fee in basis points.
     */
    function defaultTokenFee() external view returns (uint256);

    /**
     * @notice Returns the default fee type for new manager deployments.
     * @dev Returns the default fee type for new manager deployments.
     * @return The default fee type.
     */
    function defaultFeeType() external view returns (FeeType);

    /**
     * @notice Returns the current fee collector address used for new manager deployments.
     * @dev Returns the current fee collector address used for new manager deployments.
     * @return The fee collector address.
     */
    function feeCollector() external view returns (address);

    /**
     * @notice Returns the custom fee configuration for a creator.
     * @dev Returns the custom fee configuration for `creator`.
     *
     * If `enabled` is false, the `creator` uses the factory defaults.
     *
     * @param creator The creator address to query.
     * @return The custom fee configuration struct for the given creator.
     */
    function getCustomFee(address creator) external view returns (CustomFee memory);
}
