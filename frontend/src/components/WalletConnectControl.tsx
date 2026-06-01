import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useAccount } from 'wagmi';
import { ConfidropConnectButton } from '@/components/ConfidropConnectButton';
import { NetworkSwitcher } from './NetworkSwitcher';

export function WalletConnectControl() {
  const { isConnected } = useAccount();

  return (
    <div className="confidrop-header-wallet flex items-center gap-2">
      <NetworkSwitcher />
      {isConnected ? (
        <ConnectButton
          chainStatus="none"
          showBalance={false}
          accountStatus={{ smallScreen: 'avatar', largeScreen: 'full' }}
        />
      ) : (
        <ConfidropConnectButton connectLabel="Connect wallet" />
      )}
    </div>
  );
}
