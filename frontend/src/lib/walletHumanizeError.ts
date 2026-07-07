import { BaseError } from 'viem';

const REJECTION_MARKERS = [
  'user rejected',
  'user denied',
  'rejected the request',
  'denied transaction',
  'request rejected',
  '4001',
] as const;

export function isWalletRejection(text: string): boolean {
  const lower = text.toLowerCase();
  return REJECTION_MARKERS.some((m) => lower.includes(m));
}

/** Wagmi / Zama hooks before wallet client has hydrated (common right after refresh). */
export function isWalletNotReadyError(err: unknown): boolean {
  const parts: string[] = [];
  if (err instanceof Error) {
    parts.push(err.message);
    if ('shortMessage' in err && typeof err.shortMessage === 'string') {
      parts.push(err.shortMessage);
    }
  } else if (typeof err === 'string') {
    parts.push(err);
  }
  return /walletClient|read.only mode|read-only mode/i.test(parts.join(' '));
}

export function walletHumanizeError(err: unknown): string | null {
  if (err instanceof BaseError) {
    if (isWalletRejection(err.shortMessage) || isWalletRejection(err.message)) {
      return 'You cancelled the transaction in your wallet.';
    }
    if (err.shortMessage && err.shortMessage.length <= 160) return err.shortMessage;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (!msg) return null;
  if (isWalletRejection(msg)) return 'You cancelled the transaction in your wallet.';
  if (msg.length <= 160) return msg;
  return null;
}
