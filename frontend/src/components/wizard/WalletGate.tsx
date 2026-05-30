import type { ReactNode } from 'react';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useAccount } from 'wagmi';
import { Card } from '@/components/ui/Card';

export function WalletGate({ children }: { children: ReactNode }) {
  const { isConnected } = useAccount();
  if (!isConnected) {
    return (
      <Card className="mt-8 flex flex-col items-center gap-4 text-center">
        <p className="text-sm text-[var(--color-text-secondary)]">
          Connect your wallet to continue.
        </p>
        <ConnectButton />
      </Card>
    );
  }
  return <>{children}</>;
}
