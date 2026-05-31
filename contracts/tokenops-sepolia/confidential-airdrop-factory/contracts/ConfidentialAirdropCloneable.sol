// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712Upgradeable} from "@openzeppelin/contracts-upgradeable/utils/cryptography/EIP712Upgradeable.sol";
import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {LibClone} from "solady/src/utils/LibClone.sol";
import {IConfidentialAirdropCloneable} from "./interfaces/IConfidentialAirdropCloneable.sol";

/// @title ConfidentialAirdropCloneable
/// @author TokenOps
/// @notice Cloneable version of ConfidentialAirdrop using EIP-1167 minimal proxies with immutable args
/// @dev Uses EIP712 typed data signature verification to authorize claims of encrypted amounts
///      The contract uses FHEVM to maintain privacy of airdrop amounts while
///      enabling admin-signed claims via EIP712 signatures over the Claim struct
///
///      Immutable args layout (57 bytes total):
///      - bytes [0:20)   : TOKEN address (20 bytes)
///      - bytes [20:52)  : GAS_FEE uint256 (32 bytes)
///      - bytes [52:56)  : START_TIME uint32 (4 bytes)
///      - bytes [56:57)  : CAN_EXTEND_CLAIM_WINDOW bool (1 byte)
contract ConfidentialAirdropCloneable is
    Initializable,
    AccessControl,
    EIP712Upgradeable,
    IConfidentialAirdropCloneable
{
    using ECDSA for bytes32;

    /// @notice EIP712 type hash for the Claim struct used in signature verification
    bytes32 public constant CLAIM_TYPEHASH = keccak256("Claim(address recipient,bytes32 encryptedAmount)");

    /// @notice Role identifier for addresses authorized to collect gas fees
    bytes32 public constant FEE_COLLECTOR_ROLE = keccak256("FEE_COLLECTOR_ROLE");

    /// @notice Timestamp when the claim window ends
    uint32 public endTime;
    /// @notice Whether claims are currently paused
    bool public isPaused;
    /// @notice Block number when this clone was deployed
    uint256 public deploymentBlockNumber;

    /// @notice Tracks which claim signatures have been used to prevent replay attacks
    mapping(bytes32 signatureHash => bool isClaimed) public claimedSignatures;

    /// @notice Constructor for the implementation contract
    /// @dev The implementation contract should never be used directly
    constructor() {
        // Mark implementation as initialized to prevent direct use
        _disableInitializers();
    }

    /// @notice Initialize the clone with admin and timing parameters
    /// @param _admin The admin address with DEFAULT_ADMIN_ROLE (can sign claims and manage contract)
    /// @param _feeCollector The address that can collect gas fees
    /// @param _endTime When claims end
    /// @dev Can only be called once per clone
    ///      IMPORTANT: This sets up the FHE coprocessor config for the clone's storage
    function initialize(address _admin, address _feeCollector, uint32 _endTime) external initializer {
        // Initialize EIP712 with clone-specific domain (name and version stored in clone's storage)
        __EIP712_init("ConfidentialAirdrop", "1");

        if (_admin == address(0) || _feeCollector == address(0)) {
            revert InvalidAddress();
        }
        if (_endTime <= block.timestamp) revert EndTimeInPast();

        uint32 startTime = START_TIME();
        if (startTime > _endTime) revert InvalidStartTime();
        if (_endTime - startTime == 0) revert InvalidDuration();

        // CRITICAL: Initialize FHE coprocessor config for this clone's storage
        // Clones don't run constructors, so we must set this here
        FHE.setCoprocessor(ZamaConfig.getEthereumCoprocessorConfig());

        endTime = _endTime;
        deploymentBlockNumber = block.number;

        // Set up role-based access control
        _grantRole(DEFAULT_ADMIN_ROLE, _admin);
        _grantRole(FEE_COLLECTOR_ROLE, _feeCollector);
        _setRoleAdmin(FEE_COLLECTOR_ROLE, FEE_COLLECTOR_ROLE);

        emit Initialized(_admin, _feeCollector, _endTime);
    }

    //==============================================================
    // IMMUTABLE ARGS LAYOUT
    //==============================================================
    // These constants define the byte offsets for immutable args stored in the clone's bytecode.
    // IMPORTANT: If you modify the args layout, update BOTH these constants AND the factory's _packArgs()
    //
    // Current layout (57 bytes total):
    // ┌─────────────────┬────────┬──────────┐
    // │ Field           │ Offset │ Size     │
    // ├─────────────────┼────────┼──────────┤
    // │ TOKEN           │ 0      │ 20 bytes │
    // │ GAS_FEE         │ 20     │ 32 bytes │
    // │ START_TIME      │ 52     │ 4 bytes  │
    // │ CAN_EXTEND      │ 56     │ 1 byte   │
    // └─────────────────┴────────┴──────────┘
    uint256 private constant OFFSET_TOKEN = 0;
    uint256 private constant OFFSET_GAS_FEE = 20;
    uint256 private constant OFFSET_START_TIME = 52;
    uint256 private constant OFFSET_CAN_EXTEND = 56;

    //==============================================================
    // IMMUTABLE ARGS GETTERS
    //==============================================================

    /// @notice Returns the confidential token address (immutable arg)
    /// @return The IERC7984 confidential token used for this airdrop
    function TOKEN() public view returns (IERC7984) {
        return IERC7984(_getArgAddress(OFFSET_TOKEN));
    }

    /// @notice Returns the gas fee amount (immutable arg)
    /// @return The gas fee in wei required to claim
    function GAS_FEE() public view returns (uint256) {
        return _getArgUint256(OFFSET_GAS_FEE);
    }

    /// @notice Returns the claim start time (immutable arg)
    /// @return The Unix timestamp when claims become available
    function START_TIME() public view returns (uint32) {
        return _getArgUint32(OFFSET_START_TIME);
    }

    /// @notice Returns whether claim window can be extended (immutable arg)
    /// @return True if admin can extend the claim window, false otherwise
    function CAN_EXTEND_CLAIM_WINDOW() public view returns (bool) {
        return _getArgBool(OFFSET_CAN_EXTEND);
    }

    //==============================================================
    // INTERNAL ARG READERS (STANDARDIZED)
    //==============================================================
    // All readers use consistent pattern:
    // 1. Call LibClone.argsOnClone to extract bytes from clone bytecode
    // 2. Load 32-byte word from bytes array using mload(add(args, 32))
    // 3. Right-shift to extract the desired type from the left side of the word

    /// @notice Reads an address from immutable args at the given offset
    /// @param offset Byte offset in the immutable args data
    /// @return result The address value at the specified offset
    function _getArgAddress(uint256 offset) internal view returns (address result) {
        bytes memory args = LibClone.argsOnClone(address(this), offset, offset + 20);
        assembly {
            // Load 32 bytes: [20 bytes of address][12 bytes of next data]
            // Shift right 96 bits (12 bytes) to get address in lower 160 bits
            result := shr(96, mload(add(args, 32)))
        }
    }

    /// @notice Reads a uint256 from immutable args at the given offset
    /// @param offset Byte offset in the immutable args data
    /// @return result The uint256 value at the specified offset
    function _getArgUint256(uint256 offset) internal view returns (uint256 result) {
        bytes memory args = LibClone.argsOnClone(address(this), offset, offset + 32);
        assembly {
            // Load full 32 bytes, no shift needed
            result := mload(add(args, 32))
        }
    }

    /// @notice Reads a uint32 from immutable args at the given offset
    /// @param offset Byte offset in the immutable args data
    /// @return result The uint32 value at the specified offset
    function _getArgUint32(uint256 offset) internal view returns (uint32 result) {
        bytes memory args = LibClone.argsOnClone(address(this), offset, offset + 4);
        assembly {
            // Load 32 bytes: [4 bytes of uint32][28 bytes of next data]
            // Shift right 224 bits (28 bytes) to get uint32 in lower 32 bits
            result := shr(224, mload(add(args, 32)))
        }
    }

    /// @notice Reads a bool from immutable args at the given offset
    /// @param offset Byte offset in the immutable args data
    /// @return result The bool value at the specified offset
    function _getArgBool(uint256 offset) internal view returns (bool result) {
        bytes memory args = LibClone.argsOnClone(address(this), offset, offset + 1);
        assembly {
            // Load 32 bytes: [1 byte of bool][31 bytes of next data]
            // Shift right 248 bits (31 bytes) to get bool in lowest bit
            result := shr(248, mload(add(args, 32)))
        }
    }

    //==============================================================
    // CLAIM FUNCTIONS
    //==============================================================

    /// @notice Claim tokens using an EIP712 signature from an address with DEFAULT_ADMIN_ROLE
    /// @param inputAmount The external encrypted amount to claim
    /// @param inputProof The input proof for the encrypted amount
    /// @param signature The EIP712 signature from an address with DEFAULT_ADMIN_ROLE
    /// @dev The signature is an EIP712 typed data signature over the Claim struct:
    ///      Claim(address recipient, bytes32 encryptedAmount)
    ///      Requires exact gasFee amount to be sent as msg.value
    function claim(externalEuint64 inputAmount, bytes calldata inputProof, bytes memory signature) external payable {
        // Check if claims are paused
        if (isPaused) revert ClaimsPaused();

        // Check claim window
        if (block.timestamp < START_TIME()) revert ClaimNotStarted();
        if (block.timestamp > endTime) revert ClaimWindowFinished();

        // Validate gas fee payment
        if (msg.value != GAS_FEE()) revert InsufficientFee();

        // Create EIP712 struct hash using the EXTERNAL input (what admin signed off-chain)
        bytes32 structHash = keccak256(
            abi.encode(CLAIM_TYPEHASH, msg.sender, bytes32(externalEuint64.unwrap(inputAmount)))
        );

        // Check if this signature has already been claimed
        if (claimedSignatures[structHash]) revert SignatureAlreadyClaimed();

        // Verify the signature using EIP712
        bytes32 digest = _hashTypedDataV4(structHash);
        address signer = digest.recover(signature);

        // Verify signer has DEFAULT_ADMIN_ROLE
        if (!hasRole(DEFAULT_ADMIN_ROLE, signer)) revert InvalidSignature();

        // Mark the signature as claimed
        claimedSignatures[structHash] = true;

        // Convert external encrypted input to get the handle (this gives the contract permission to use it)
        euint64 encryptedAmount = FHE.fromExternal(inputAmount, inputProof);

        // Grant the token contract temporary permission to use the encrypted amount
        FHE.allowTransient(encryptedAmount, address(TOKEN()));

        emit Claimed(msg.sender, structHash);
        // Transfer the encrypted amount to the claimer
        // The contract now has permission to use encryptedAmount because of FHE.fromExternal()
        TOKEN().confidentialTransfer(msg.sender, encryptedAmount);
    }

    /// @notice Check if a signature has been claimed
    /// @param user The user address
    /// @param encryptedAmount The encrypted amount handle
    /// @return True if claimed, false otherwise
    function isSignatureClaimed(address user, externalEuint64 encryptedAmount) external view returns (bool) {
        bytes32 structHash = keccak256(
            abi.encode(CLAIM_TYPEHASH, user, bytes32(externalEuint64.unwrap(encryptedAmount)))
        );
        return claimedSignatures[structHash];
    }

    /// @notice Verify if a given encrypted amount is valid for the caller and allow them to access it
    /// @param inputAmount The external encrypted amount to verify
    /// @param inputProof The input proof for the encrypted amount
    /// @param signature The ECDSA signature from an address with DEFAULT_ADMIN_ROLE
    /// @return encryptedAmount The encrypted amount handle that the caller now has permission to use
    /// @dev This allows users to verify their claim allocation and get permission to view the amount
    ///      The signature must be an EIP712 signature over the Claim struct
    ///      Note: This is not a view function as it grants ACL permission to msg.sender
    function getClaimAmount(
        externalEuint64 inputAmount,
        bytes calldata inputProof,
        bytes memory signature
    ) external returns (euint64 encryptedAmount) {
        // Check if claims are paused
        if (isPaused) revert ClaimsPaused();

        // Check claim window, not letting recipients access before start or after end
        if (block.timestamp < START_TIME()) revert ClaimNotStarted();
        if (block.timestamp > endTime) revert ClaimWindowFinished();

        // Create EIP712 struct hash using the EXTERNAL input (what admin signed off-chain)
        bytes32 structHash = keccak256(
            abi.encode(CLAIM_TYPEHASH, msg.sender, bytes32(externalEuint64.unwrap(inputAmount)))
        );

        // Check if this signature has already been claimed
        if (claimedSignatures[structHash]) revert SignatureAlreadyClaimed();

        // Verify the signature using EIP712
        bytes32 digest = _hashTypedDataV4(structHash);
        address signer = digest.recover(signature);

        // Verify signer has DEFAULT_ADMIN_ROLE
        if (!hasRole(DEFAULT_ADMIN_ROLE, signer)) revert InvalidSignature();

        // Convert to internal handle AFTER signature verification
        encryptedAmount = FHE.fromExternal(inputAmount, inputProof);

        // Grant permission to the contract first
        FHE.allowThis(encryptedAmount);

        // Grant permission to decrypt
        FHE.allow(encryptedAmount, msg.sender);

        return encryptedAmount;
    }

    /// @notice Check if a the signature is valid for the caller without claiming
    /// @param inputAmount The external encrypted amount to verify
    /// @param signature The EIP712 signature from an address with DEFAULT_ADMIN_ROLE
    /// @return True if the signature is valid and unclaimed for the caller
    /// @dev Gas-optimized validation that only verifies signature without fhe operations
    function isSignatureValid(externalEuint64 inputAmount, bytes memory signature) external view returns (bool) {
        // Check if claims are paused
        if (isPaused) revert ClaimsPaused();

        // Check claim window
        if (block.timestamp < START_TIME()) revert ClaimNotStarted();
        if (block.timestamp > endTime) revert ClaimWindowFinished();

        // Create EIP712 struct hash using the EXTERNAL input (what admin signed off-chain)
        bytes32 structHash = keccak256(
            abi.encode(CLAIM_TYPEHASH, msg.sender, bytes32(externalEuint64.unwrap(inputAmount)))
        );

        // Check if this signature has already been claimed
        if (claimedSignatures[structHash]) return false;

        // Verify the signature using EIP712
        bytes32 digest = _hashTypedDataV4(structHash);
        address signer = digest.recover(signature);

        // Verify signer has DEFAULT_ADMIN_ROLE
        return hasRole(DEFAULT_ADMIN_ROLE, signer);
    }

    //==============================================================
    // ADMIN FUNCTIONS
    //==============================================================

    /// @notice Allows admin to withdraw all tokens from the airdrop contract at any time
    /// @dev Withdraws the entire encrypted balance to a specified recipient
    /// @param recipient Address to receive the withdrawn tokens
    function withdraw(address recipient) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (recipient == address(0)) revert InvalidAddress();

        // Get the encrypted balance of this contract
        euint64 encryptedBalance = TOKEN().confidentialBalanceOf(address(this));

        emit Withdrawn(msg.sender, recipient);

        // Grant temporary permission for the token contract to use the encrypted balance
        FHE.allowTransient(encryptedBalance, address(TOKEN()));

        // Transfer all encrypted tokens to recipient
        // The confidentialTransfer will move the entire balance
        TOKEN().confidentialTransfer(recipient, encryptedBalance);
    }

    /// @notice Allows fee collector to withdraw collected gas fees
    /// @param recipient Address to receive the gas fees
    /// @param amount Amount to withdraw, if 0 withdraws all available fees
    function withdrawGasFee(address recipient, uint256 amount) external onlyRole(FEE_COLLECTOR_ROLE) {
        if (recipient == address(0)) revert InvalidAddress();

        uint256 balance = address(this).balance;
        if (balance == 0) revert ZeroBalance();

        uint256 withdrawAmount = amount;
        // If amount is 0, withdraw all fees
        if (withdrawAmount == 0) {
            withdrawAmount = balance;
        }

        if (withdrawAmount > balance) revert ZeroBalance();

        emit GasFeeWithdrawn(recipient, withdrawAmount);

        // Transfer gas fees to recipient
        (bool success, ) = recipient.call{value: withdrawAmount}("");
        if (!success) revert TransferFailed();
    }

    /// @notice Toggles the pause state for claims
    /// @dev Only admin can toggle pause state
    function togglePause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        isPaused = !isPaused;
        emit PauseToggled(isPaused);
    }

    /// @notice Allows admin to extend the claim window end time
    /// @dev Can only extend forward, cannot shorten the window
    /// @dev Only works if CAN_EXTEND_CLAIM_WINDOW was set to true during deployment
    /// @param newEndTime New end timestamp (must be greater than current endTime)
    function extendClaimWindow(uint32 newEndTime) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (!CAN_EXTEND_CLAIM_WINDOW()) revert ExtensionNotAllowed();
        if (newEndTime <= endTime) revert InvalidDuration();

        uint32 oldEndTime = endTime;
        endTime = newEndTime;

        emit ClaimWindowExtended(msg.sender, oldEndTime, newEndTime);
    }

    //==============================================================
    // VIEW FUNCTIONS
    //==============================================================

    /// @notice Check if the claim window is currently active
    /// @return True if claims can be made (within time window and not paused)
    function isClaimWindowActive() external view returns (bool) {
        return block.timestamp >= START_TIME() && block.timestamp <= endTime && !isPaused;
    }

    /// @notice Check if claims have started
    /// @return True if current time is past start time
    function hasClaimStarted() external view returns (bool) {
        return block.timestamp >= START_TIME();
    }

    /// @notice Check if claim window has ended
    /// @return True if current time is past end time
    function hasClaimEnded() external view returns (bool) {
        return block.timestamp > endTime;
    }

    /// @notice Returns the domain separator used for EIP712 signatures
    /// @return The EIP712 domain separator
    /// @dev Useful for off-chain signature generation
    function DOMAIN_SEPARATOR() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    //==============================================================
    // RESCUE FUNCTIONS
    //==============================================================

    /// @notice Withdraw accidentally sent ERC20 tokens
    /// @param tokenAddress Address of the ERC20 token to withdraw
    /// @param recipient Address to receive the withdrawn tokens
    function withdrawOtherToken(address tokenAddress, address recipient) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (tokenAddress == address(TOKEN())) revert InvalidAddress();
        if (recipient == address(0)) revert InvalidAddress();

        uint256 balance = IERC20(tokenAddress).balanceOf(address(this));
        if (balance == 0) revert ZeroBalance();

        emit OtherTokenWithdrawn(recipient, tokenAddress, balance);

        IERC20(tokenAddress).transfer(recipient, balance);
    }

    /// @notice Withdraw accidentally sent confidential ERC7984 tokens
    /// @param tokenAddress Address of the confidential token to withdraw
    /// @param recipient Address to receive the tokens
    function withdrawOtherConfidentialToken(
        address tokenAddress,
        address recipient
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (tokenAddress == address(TOKEN())) revert InvalidAddress();
        if (recipient == address(0)) revert InvalidAddress();

        IERC7984 otherToken = IERC7984(tokenAddress);
        euint64 encryptedBalance = otherToken.confidentialBalanceOf(address(this));

        // Check if balance is initialized
        if (!FHE.isInitialized(encryptedBalance)) revert ZeroBalance();

        emit OtherConfidentialTokenWithdrawn(msg.sender, tokenAddress, recipient);

        // Grant temporary permission for the token contract to use the encrypted balance
        FHE.allowTransient(encryptedBalance, tokenAddress);

        // Transfer all balance
        otherToken.confidentialTransfer(recipient, encryptedBalance);
    }
}
