// SPDX-License-Identifier: MIT
// OpenZeppelin Confidential Contracts (last updated v0.3.0) (interfaces/IERC7984.sol)
// Vendored from @openzeppelin/confidential-contracts@0.3.1 to remove peer dependency on @fhevm/solidity@0.9-0.10
pragma solidity ^0.8.24;

import {euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {IERC165} from "@openzeppelin/contracts/interfaces/IERC165.sol";

/// @title IERC7984
/// @author OpenZeppelin
/// @notice Interface for a confidential fungible token using fully homomorphic encryption (ERC-7984).
/// @dev Draft interface for a confidential fungible token standard utilizing the Zama FHE library.
interface IERC7984 is IERC165 {
    /// @notice Emitted when an operator approval is set or updated for a token holder.
    /**
     * @dev Emitted when the expiration timestamp for an operator `operator` is updated for a given `holder`.
     * The operator may move any amount of tokens on behalf of the holder until the timestamp `until`.
     */
    /// @param holder The token holder granting operator approval.
    /// @param operator The address approved to transfer tokens on behalf of the holder.
    /// @param until The Unix timestamp until which the operator approval is valid.
    event OperatorSet(address indexed holder, address indexed operator, uint48 until);

    /// @notice Emitted when a confidential token transfer occurs.
    /// @dev Emitted when a confidential transfer is made from `from` to `to` of encrypted amount `amount`.
    /// @param from The sender of the tokens.
    /// @param to The recipient of the tokens.
    /// @param amount The encrypted amount transferred.
    event ConfidentialTransfer(address indexed from, address indexed to, euint64 indexed amount);

    /// @notice Emitted when an encrypted amount is disclosed (decrypted) on-chain.
    /**
     * @dev Emitted when an encrypted amount is disclosed.
     *
     * Accounts with access to the encrypted amount `encryptedAmount` that is also accessible to this contract
     * should be able to disclose the amount. This functionality is implementation specific.
     */
    /// @param encryptedAmount The encrypted amount handle being disclosed.
    /// @param amount The plaintext value of the disclosed amount.
    event AmountDisclosed(euint64 indexed encryptedAmount, uint64 amount);

    /// @notice Returns the human-readable name of the token.
    /// @dev Returns the name of the token.
    /// @return The token name.
    function name() external view returns (string memory);

    /// @notice Returns the ticker symbol of the token.
    /// @dev Returns the symbol of the token.
    /// @return The token symbol.
    function symbol() external view returns (string memory);

    /// @notice Returns the number of decimal places used by the token.
    /// @dev Returns the number of decimals of the token. Recommended to be 6.
    /// @return The number of decimals.
    function decimals() external view returns (uint8);

    /// @notice Returns the contract-level metadata URI per ERC-7572.
    /// @dev Returns the contract URI. See https://eips.ethereum.org/EIPS/eip-7572[ERC-7572] for details.
    /// @return The contract metadata URI.
    function contractURI() external view returns (string memory);

    /// @notice Returns the encrypted total supply of the token.
    /// @dev Returns the confidential total supply of the token.
    /// @return The encrypted total supply as an FHE-encrypted 64-bit unsigned integer.
    function confidentialTotalSupply() external view returns (euint64);

    /// @notice Returns the encrypted token balance of a given account.
    /// @dev Returns the confidential balance of the account `account`.
    /// @param account The address whose encrypted balance is queried.
    /// @return The encrypted balance as an FHE-encrypted 64-bit unsigned integer.
    function confidentialBalanceOf(address account) external view returns (euint64);

    /// @notice Checks whether an address is an active operator for a given token holder.
    /// @dev Returns true if `spender` is currently an operator for `holder`.
    /// @param holder The token holder address.
    /// @param spender The potential operator address to check.
    /// @return True if `spender` is currently an approved operator for `holder`.
    function isOperator(address holder, address spender) external view returns (bool);

    /// @notice Approves an operator to transfer tokens on the caller's behalf until a given timestamp.
    /**
     * @dev Sets `operator` as an operator for `holder` until the timestamp `until`.
     *
     * NOTE: An operator may transfer any amount of tokens on behalf of a holder while approved.
     */
    /// @param operator The address to approve as an operator.
    /// @param until The Unix timestamp until which the operator approval is valid.
    function setOperator(address operator, uint48 until) external;

    /// @notice Transfers an encrypted amount to a recipient, validated by an input proof.
    /**
     * @dev Transfers the encrypted amount `encryptedAmount` to `to` with the given input proof `inputProof`.
     *
     * Returns the encrypted amount that was actually transferred.
     */
    /// @param to The recipient address.
    /// @param encryptedAmount The FHE-encrypted amount to transfer.
    /// @param inputProof The KMS-signed proof binding the ciphertext to the sender.
    /// @return The encrypted amount actually transferred.
    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64);

    /// @notice Transfers an encrypted amount to a recipient without an input proof.
    /**
     * @dev Similar to {confidentialTransfer-address-externalEuint64-bytes} but without an input proof. The caller
     * *must* already be allowed by ACL for the given `amount`.
     */
    /// @param to The recipient address.
    /// @param amount The FHE-encrypted amount to transfer (caller must have ACL access).
    /// @return transferred The encrypted amount actually transferred.
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred);

    /// @notice Transfers an encrypted amount from one address to another, validated by an input proof.
    /**
     * @dev Transfers the encrypted amount `encryptedAmount` from `from` to `to` with the given input proof
     * `inputProof`. `msg.sender` must be either `from` or an operator for `from`.
     *
     * Returns the encrypted amount that was actually transferred.
     */
    /// @param from The sender address (caller must be `from` or an approved operator).
    /// @param to The recipient address.
    /// @param encryptedAmount The FHE-encrypted amount to transfer.
    /// @param inputProof The KMS-signed proof binding the ciphertext to the sender.
    /// @return The encrypted amount actually transferred.
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64);

    /// @notice Transfers an encrypted amount from one address to another without an input proof.
    /**
     * @dev Similar to {confidentialTransferFrom-address-address-externalEuint64-bytes} but without an input proof.
     * The caller *must* be already allowed by ACL for the given `amount`.
     */
    /// @param from The sender address (caller must be `from` or an approved operator).
    /// @param to The recipient address.
    /// @param amount The FHE-encrypted amount to transfer (caller must have ACL access).
    /// @return transferred The encrypted amount actually transferred.
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64 transferred);

    /// @notice Transfers an encrypted amount to a recipient and invokes a callback on the receiver.
    /**
     * @dev Similar to {confidentialTransfer-address-externalEuint64-bytes} but with a callback to `to` after
     * the transfer.
     *
     * The callback is made to the {IERC7984Receiver-onConfidentialTransferReceived} function on the
     * to address with the actual transferred amount (may differ from the given `encryptedAmount`) and the given
     * data `data`.
     */
    /// @param to The recipient address (must implement {IERC7984Receiver}).
    /// @param encryptedAmount The FHE-encrypted amount to transfer.
    /// @param inputProof The KMS-signed proof binding the ciphertext to the sender.
    /// @param data Additional data forwarded to the receiver callback.
    /// @return transferred The encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Transfers an encrypted amount to a recipient and invokes a callback, without an input proof.
    /// @dev Similar to {confidentialTransfer-address-euint64} but with a callback to `to` after the transfer.
    /// @param to The recipient address (must implement {IERC7984Receiver}).
    /// @param amount The FHE-encrypted amount to transfer (caller must have ACL access).
    /// @param data Additional data forwarded to the receiver callback.
    /// @return transferred The encrypted amount actually transferred.
    function confidentialTransferAndCall(
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Transfers an encrypted amount between addresses and invokes a callback on the receiver.
    /**
     * @dev Similar to {confidentialTransferFrom-address-address-externalEuint64-bytes} but with a callback to `to`
     * after the transfer.
     */
    /// @param from The sender address (caller must be `from` or an approved operator).
    /// @param to The recipient address (must implement {IERC7984Receiver}).
    /// @param encryptedAmount The FHE-encrypted amount to transfer.
    /// @param inputProof The KMS-signed proof binding the ciphertext to the sender.
    /// @param data Additional data forwarded to the receiver callback.
    /// @return transferred The encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes calldata data
    ) external returns (euint64 transferred);

    /// @notice Transfers an encrypted amount between addresses and invokes a callback, without an input proof.
    /**
     * @dev Similar to {confidentialTransferFrom-address-address-euint64} but with a callback to `to`
     * after the transfer.
     *
     */
    /// @param from The sender address (caller must be `from` or an approved operator).
    /// @param to The recipient address (must implement {IERC7984Receiver}).
    /// @param amount The FHE-encrypted amount to transfer (caller must have ACL access).
    /// @param data Additional data forwarded to the receiver callback.
    /// @return transferred The encrypted amount actually transferred.
    function confidentialTransferFromAndCall(
        address from,
        address to,
        euint64 amount,
        bytes calldata data
    ) external returns (euint64 transferred);
}
