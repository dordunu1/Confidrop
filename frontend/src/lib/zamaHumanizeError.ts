import {
  EncryptionFailedError,
  matchZamaError,
  type ConfigurationError,
  type InsufficientConfidentialBalanceError,
  type InsufficientERC20BalanceError,
  type RelayerRequestFailedError,
  type TransactionRevertedError,
  type ZamaError,
} from '@zama-fhe/sdk';
import { walletHumanizeError } from './walletHumanizeError';

function messageFromUnknown(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return '';
}

export function zamaHumanizeError(err: unknown): string {
  const wallet = walletHumanizeError(err);
  if (wallet) return wallet;
  if (err instanceof EncryptionFailedError) return 'Encryption failed — please retry.';

  const raw = messageFromUnknown(err);
  if (/contractAddresses max length of 10 exceeded/i.test(raw)) {
    return 'Decrypt session has too many contracts (max 10). Hard-refresh, then decrypt one token again.';
  }
  if (/failed to decrypt handles/i.test(raw)) {
    return 'No confidential balance for this wallet on this token (empty or never received).';
  }

  if (!(err instanceof Error)) return 'Something went wrong.';
  const m = matchZamaError(err, {
    SIGNING_REJECTED: () => 'You rejected the wallet request.',
    ENCRYPTION_FAILED: () => 'Encryption failed — please retry.',
    INSUFFICIENT_ERC20_BALANCE: (e: ZamaError) => {
      const x = e as InsufficientERC20BalanceError;
      return `Not enough public tokens (have ${x.available}, need ${x.requested}).`;
    },
    INSUFFICIENT_CONFIDENTIAL_BALANCE: (e: ZamaError) => {
      const x = e as InsufficientConfidentialBalanceError;
      return `Not enough confidential balance (have ${x.available}, need ${x.requested}).`;
    },
    RELAYER_REQUEST_FAILED: (e: ZamaError) => {
      const x = e as RelayerRequestFailedError;
      const code = x.statusCode != null ? ` (${String(x.statusCode)})` : '';
      return `Relayer request failed${code}. Check relayer configuration.`;
    },
    TRANSACTION_REVERTED: (e: ZamaError) =>
      `Transaction reverted: ${(e as TransactionRevertedError).message}`,
    CONFIGURATION: (e: ZamaError) =>
      `Configuration error: ${(e as ConfigurationError).message}`,
    _: () => err.message,
  });
  return m ?? err.message;
}
