import { ConnectButton } from '@rainbow-me/rainbowkit';
import { HugeiconsIcon } from '@hugeicons/react';
import { Wallet01Icon } from '@hugeicons/core-free-icons';
import { Loader2 } from 'lucide-react';
import { useAccount } from 'wagmi';
import { cn } from '@/lib/utils';

type Props = {
  /** Shown when disconnected. Defaults to uppercase label matching ConfiDrop marketing. */
  connectLabel?: string;
  className?: string;
};

function formatAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function ConfidropConnectButton({
  connectLabel = 'Connect wallet',
  className,
}: Props) {
  const { status, address } = useAccount();
  const reconnecting = status === 'reconnecting';
  const connecting = status === 'connecting';

  return (
    <ConnectButton.Custom>
      {({
        account,
        chain,
        openAccountModal,
        openConnectModal,
        authenticationStatus,
        mounted,
      }) => {
        const ready = mounted && authenticationStatus !== 'loading';
        const connected =
          ready &&
          account &&
          chain &&
          (!authenticationStatus || authenticationStatus === 'authenticated');

        if (!ready || reconnecting || connecting) {
          const pendingLabel = address
            ? formatAddress(address)
            : reconnecting
              ? 'Reconnecting…'
              : connecting
                ? 'Connecting…'
                : connectLabel;

          return (
            <button
              type="button"
              disabled
              aria-busy="true"
              className={cn(
                'confidrop-rainbow-connect-btn confidrop-rainbow-connect-btn--pending',
                address && 'confidrop-rainbow-connect-btn--connected',
                className,
              )}
            >
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
              <span>{pendingLabel}</span>
            </button>
          );
        }

        return (
          <div className={className}>
            {connected ? (
              <button
                type="button"
                onClick={openAccountModal}
                className="confidrop-rainbow-connect-btn confidrop-rainbow-connect-btn--connected"
              >
                {account.displayName}
              </button>
            ) : (
              <button
                type="button"
                onClick={openConnectModal}
                className="confidrop-rainbow-connect-btn"
              >
                <HugeiconsIcon icon={Wallet01Icon} size={18} aria-hidden />
                <span>{connectLabel}</span>
              </button>
            )}
          </div>
        );
      }}
    </ConnectButton.Custom>
  );
}
