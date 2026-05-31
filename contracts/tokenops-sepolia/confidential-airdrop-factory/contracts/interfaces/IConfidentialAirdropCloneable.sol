// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";

/// @title IConfidentialAirdropCloneable
/// @author TokenOps
/// @notice Interface for ConfidentialAirdropCloneable using EIP-1167 minimal proxies with immutable args
interface IConfidentialAirdropCloneable {
    //==============================================================
    // ERRORS
    //==============================================================

    error InvalidAddress();
    error SignatureAlreadyClaimed();
    error InvalidSignature();
    error ZeroBalance();
    error TransferFailed();
    error ClaimsPaused();
    error ClaimNotStarted();
    error ClaimWindowFinished();
    error InvalidStartTime();
    error EndTimeInPast();
    error InvalidDuration();
    error InsufficientFee();
    error ExtensionNotAllowed();

    //==============================================================
    // EVENTS
    //==============================================================

    /// @notice Emitted when a user successfully claims tokens
    /// @param user The address of the user claiming tokens
    /// @param signatureHash The hash of the claim signature
    event Claimed(address indexed user, bytes32 signatureHash);

    /// @notice Emitted when admin withdraws airdrop tokens
    /// @param admin The admin address that initiated the withdrawal
    /// @param recipient The address receiving the withdrawn tokens
    event Withdrawn(address indexed admin, address indexed recipient);

    /// @notice Emitted when fee collector withdraws gas fees
    /// @param recipient The address receiving the gas fees
    /// @param amount The amount of gas fees withdrawn
    event GasFeeWithdrawn(address indexed recipient, uint256 amount);

    /// @notice Emitted when claims are paused or unpaused
    /// @param isPaused True if claims are now paused, false if unpaused
    event PauseToggled(bool isPaused);

    /// @notice Emitted when admin extends the claim window
    /// @param admin The admin address that extended the window
    /// @param oldEndTime The previous end time
    /// @param newEndTime The new end time
    event ClaimWindowExtended(address indexed admin, uint32 oldEndTime, uint32 newEndTime);

    /// @notice Emitted when other ERC20 tokens are rescued from the contract
    /// @param admin The admin address that initiated the rescue
    /// @param token The address of the rescued token
    /// @param amount The amount of tokens rescued
    event OtherTokenWithdrawn(address indexed admin, address indexed token, uint256 amount);

    /// @notice Emitted when other confidential tokens are rescued from the contract
    /// @param admin The admin address that initiated the rescue
    /// @param token The address of the rescued confidential token
    /// @param recipient The address receiving the rescued tokens
    event OtherConfidentialTokenWithdrawn(address indexed admin, address indexed token, address indexed recipient);

    /// @notice Emitted when the clone is initialized
    /// @param admin The admin address with DEFAULT_ADMIN_ROLE
    /// @param feeCollector The address authorized to collect gas fees
    /// @param endTime The timestamp when claims end
    event Initialized(address indexed admin, address indexed feeCollector, uint32 endTime);

    //==============================================================
    // INITIALIZATION
    //==============================================================

    /// @notice Initialize the clone with admin and timing parameters
    /// @param _admin The admin address with DEFAULT_ADMIN_ROLE (can sign claims and manage contract)
    /// @param _feeCollector The address that can collect gas fees
    /// @param _endTime When claims end
    function initialize(address _admin, address _feeCollector, uint32 _endTime) external;

    //==============================================================
    // IMMUTABLE ARGS GETTERS
    //==============================================================

    /// @notice Returns the confidential token address (immutable arg)
    /// @return The IERC7984 confidential token used for this airdrop
    function TOKEN() external view returns (IERC7984);

    /// @notice Returns the gas fee amount (immutable arg)
    /// @return The gas fee in wei required to claim
    function GAS_FEE() external view returns (uint256);

    /// @notice Returns the claim start time (immutable arg)
    /// @return The Unix timestamp when claims become available
    function START_TIME() external view returns (uint32);

    /// @notice Returns whether claim window can be extended (immutable arg)
    /// @return True if admin can extend the claim window, false otherwise
    function CAN_EXTEND_CLAIM_WINDOW() external view returns (bool);

    //==============================================================
    // STATE VARIABLES
    //==============================================================

    /// @notice Returns the claim end time
    /// @return The Unix timestamp when claims end
    function endTime() external view returns (uint32);

    /// @notice Returns whether claims are paused
    /// @return True if claims are paused, false otherwise
    function isPaused() external view returns (bool);

    /// @notice Returns the block number when the contract was deployed
    /// @return The block number of deployment
    function deploymentBlockNumber() external view returns (uint256);

    /// @notice Returns whether a signature has been claimed
    /// @param signatureHash The hash of the claim signature to check
    /// @return True if the signature has been used, false otherwise
    function claimedSignatures(bytes32 signatureHash) external view returns (bool);

    //==============================================================
    // CLAIM FUNCTIONS
    //==============================================================

    /// @notice Claim tokens using an EIP712 signature from an address with DEFAULT_ADMIN_ROLE
    /// @param inputAmount The external encrypted amount to claim
    /// @param inputProof The input proof for the encrypted amount
    /// @param signature The EIP712 signature from an address with DEFAULT_ADMIN_ROLE
    function claim(externalEuint64 inputAmount, bytes calldata inputProof, bytes memory signature) external payable;

    /// @notice Check if a signature has been claimed
    /// @param user The user address
    /// @param encryptedAmount The encrypted amount handle
    /// @return True if claimed, false otherwise
    function isSignatureClaimed(address user, externalEuint64 encryptedAmount) external view returns (bool);

    /// @notice Verify if a given encrypted amount is valid for the caller and allow them to access it
    /// @param inputAmount The external encrypted amount to verify
    /// @param inputProof The input proof for the encrypted amount
    /// @param signature The ECDSA signature from an address with DEFAULT_ADMIN_ROLE
    /// @return encryptedAmount The encrypted amount handle that the caller now has permission to use
    function getClaimAmount(
        externalEuint64 inputAmount,
        bytes calldata inputProof,
        bytes memory signature
    ) external returns (euint64 encryptedAmount);

    /// @notice Check if a the signature is valid for the caller without claiming
    /// @param inputAmount The external encrypted amount to verify
    /// @param signature The EIP712 signature from an address with DEFAULT_ADMIN_ROLE
    /// @return True if the signature is valid and unclaimed for the caller
    function isSignatureValid(externalEuint64 inputAmount, bytes memory signature) external view returns (bool);

    //==============================================================
    // ADMIN FUNCTIONS
    //==============================================================

    /// @notice Allows admin to withdraw all tokens from the airdrop contract at any time
    /// @param recipient Address to receive the withdrawn tokens
    function withdraw(address recipient) external;

    /// @notice Allows fee collector to withdraw collected gas fees
    /// @param recipient Address to receive the gas fees
    /// @param amount Amount to withdraw, if 0 withdraws all available fees
    function withdrawGasFee(address recipient, uint256 amount) external;

    /// @notice Toggles the pause state for claims
    function togglePause() external;

    /// @notice Allows admin to extend the claim window end time
    /// @param newEndTime New end timestamp (must be greater than current endTime)
    function extendClaimWindow(uint32 newEndTime) external;

    //==============================================================
    // VIEW FUNCTIONS
    //==============================================================

    /// @notice Check if the claim window is currently active
    /// @return True if claims can be made (within time window and not paused)
    function isClaimWindowActive() external view returns (bool);

    /// @notice Check if claims have started
    /// @return True if current time is past start time
    function hasClaimStarted() external view returns (bool);

    /// @notice Check if claim window has ended
    /// @return True if current time is past end time
    function hasClaimEnded() external view returns (bool);

    /// @notice Returns the domain separator used for EIP712 signatures
    /// @return The EIP712 domain separator
    function DOMAIN_SEPARATOR() external view returns (bytes32);

    //==============================================================
    // RESCUE FUNCTIONS
    //==============================================================

    /// @notice Withdraw accidentally sent ERC20 tokens
    /// @param tokenAddress Address of the ERC20 token to withdraw
    /// @param recipient Address to receive the tokens
    function withdrawOtherToken(address tokenAddress, address recipient) external;

    /// @notice Withdraw accidentally sent confidential ERC7984 tokens
    /// @param tokenAddress Address of the confidential token to withdraw
    /// @param recipient Address to receive the tokens
    function withdrawOtherConfidentialToken(address tokenAddress, address recipient) external;
}
