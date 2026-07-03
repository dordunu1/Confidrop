import { ConfidropConnectButton } from '@/components/ConfidropConnectButton';
import { NetworkSwitcher } from './NetworkSwitcher';
import { cn } from '@/lib/utils';

type Props = {
  /** Stacked full-width controls for the mobile drawer footer. */
  layout?: 'inline' | 'drawer';
};

export function WalletConnectControl({ layout = 'inline' }: Props) {
  if (layout === 'drawer') {
    return (
      <div className="flex w-full flex-col gap-2.5">
        <NetworkSwitcher className="confidrop-network-pill--drawer" />
        <ConfidropConnectButton
          connectLabel="Connect wallet"
          className="w-full [&_.confidrop-rainbow-connect-btn]:w-full [&_.confidrop-rainbow-connect-btn]:justify-center"
        />
      </div>
    );
  }

  return (
    <div className={cn('confidrop-header-wallet flex items-center gap-2')}>
      <NetworkSwitcher />
      <ConfidropConnectButton connectLabel="Connect wallet" />
    </div>
  );
}
