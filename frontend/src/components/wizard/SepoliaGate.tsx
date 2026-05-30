import type { ReactNode } from 'react';
import { sepolia } from 'viem/chains';
import { useAccount, useChainId, useSwitchChain } from 'wagmi';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SEPOLIA_CHAIN_ID } from '@/lib/chains';

export function SepoliaGate({ children }: { children: ReactNode }) {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChain, isPending } = useSwitchChain();

  if (!isConnected) return <>{children}</>;

  if (chainId !== SEPOLIA_CHAIN_ID) {
    return (
      <Card className="mt-8 text-center">
        <p className="text-sm text-[var(--color-text-secondary)]">
          ConfiDrop runs on Sepolia for this demo. Switch network to continue.
        </p>
        <div className="mt-4 flex justify-center">
          <Button
            variant="secondary"
            loading={isPending}
            onClick={() => switchChain?.({ chainId: sepolia.id })}
          >
            Switch to Sepolia
          </Button>
        </div>
      </Card>
    );
  }

  return <>{children}</>;
}
