import type { ReactNode } from 'react';
import { useAccount } from 'wagmi';
import { ConfidropConnectButton } from '@/components/ConfidropConnectButton';

const SHIELD_ICON = '/icons/shield.png';

export function WalletGate({ children }: { children: ReactNode }) {
  const { isConnected, status } = useAccount();
  const walletPending = status === 'connecting' || status === 'reconnecting';

  if (walletPending) {
    return (
      <section className="wallet-gate-panel mt-8" aria-label="Restoring wallet connection">
        <div className="wallet-gate-content">
          <p className="wallet-gate-message">Restoring your wallet connection…</p>
          <ConfidropConnectButton connectLabel="Connect wallet" />
        </div>
      </section>
    );
  }

  if (!isConnected) {
    return (
      <section className="wallet-gate-panel mt-8" aria-label="Connect wallet">
        <img
          src={SHIELD_ICON}
          alt=""
          className="wallet-gate-shield"
          width={480}
          height={480}
          decoding="async"
        />
        <div className="wallet-gate-content">
          <p className="wallet-gate-message">
            Connect your wallet to start using ConfiDrop.
          </p>
          <ConfidropConnectButton connectLabel="Connect wallet" />
        </div>
      </section>
    );
  }

  return <>{children}</>;
}
