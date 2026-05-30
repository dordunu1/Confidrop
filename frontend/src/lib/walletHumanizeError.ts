import { BaseError } from 'viem';

const REJECTION_MARKERS = [
  'user rejected',
  'user denied',
  'rejected the request',
  'denied transaction',
  'request rejected',
  '4001',
] as const;

function isWalletRejection(text: string): boolean {
  const lower = text.toLowerCase();
  return REJECTION_MARKERS.some((m) => lower.includes(m));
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
