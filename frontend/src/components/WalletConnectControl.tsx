import { ConnectButton } from '@rainbow-me/rainbowkit';
import { NetworkSwitcher } from './NetworkSwitcher';

export function WalletConnectControl() {
  return (
    <div className="flex items-center gap-2">
      <NetworkSwitcher />
      <ConnectButton
        chainStatus="none"
        showBalance={false}
        accountStatus={{ smallScreen: 'avatar', largeScreen: 'full' }}
      />
    </div>
  );
}
