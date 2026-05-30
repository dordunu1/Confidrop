import { walletHumanizeError } from './walletHumanizeError';
import { zamaHumanizeError } from './zamaHumanizeError';
import { isTokenOpsSdkError } from '@tokenops/sdk/fhe-airdrop/react';

const CONTRACT_REVERT_HINTS: { pattern: RegExp; message: string }[] = [
  {
    pattern: /0x79f2cb38|ERC7984UnauthorizedSpender/i,
    message:
      'The disperse contract is not allowed to move this confidential token. In Step 2, run both actions for the same token you selected: allow the disperse contract on your balance, then approve your subwallets.',
  },
  {
    pattern: /InsufficientAmount|InsufficientBalance|INSUFFICIENT_BALANCE/i,
    message:
      'Not enough confidential token balance (or subwallet balance) to complete this disperse.',
  },
  {
    pattern: /INSUFFICIENT_FEE|InsufficientFee/i,
    message:
      'Not enough Sepolia ETH in your wallet for the disperse protocol fee. Top up ETH and try again.',
  },
  {
    pattern: /gas limit too high|gas limit exceeded/i,
    message:
      'Your RPC rejected the transaction gas limit. Set VITE_SEPOLIA_RPC_URL in .env to a private endpoint (Alchemy or Infura free tier), then restart the dev server.',
  },
  {
    pattern: /already been redeemed|already claimed/i,
    message:
      'This airdrop was already claimed with your wallet. You cannot reveal the allocation again from this page.',
  },
];

function contractRevertHumanize(err: unknown): string | null {
  const msg =
    err instanceof Error
      ? `${err.message} ${'shortMessage' in err ? String((err as { shortMessage?: string }).shortMessage ?? '') : ''}`
      : String(err ?? '');
  for (const { pattern, message } of CONTRACT_REVERT_HINTS) {
    if (pattern.test(msg)) return message;
  }
  return null;
}

export function humanizeError(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  return (
    walletHumanizeError(err) ??
    contractRevertHumanize(err) ??
    zamaHumanizeError(err) ??
    (isTokenOpsSdkError(err) ? err.message : null) ??
    (err instanceof Error && err.message.length <= 200 ? err.message : null) ??
    fallback
  );
}
