import { ConfidropConnectButton } from '@/components/ConfidropConnectButton';
import { NetworkSwitcher } from './NetworkSwitcher';

export function WalletConnectControl() {
  return (
    <div className="confidrop-header-wallet flex items-center gap-2">
      <NetworkSwitcher />
      <ConfidropConnectButton connectLabel="Connect wallet" />
    </div>
  );
}
