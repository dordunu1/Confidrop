import { ConnectButton } from '@rainbow-me/rainbowkit';
import { HugeiconsIcon } from '@hugeicons/react';
import { Wallet01Icon } from '@hugeicons/core-free-icons';

type Props = {
  /** Shown when disconnected. Defaults to uppercase label matching ConfiDrop marketing. */
  connectLabel?: string;
  className?: string;
};

export function ConfidropConnectButton({
  connectLabel = 'Connect wallet',
  className,
}: Props) {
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

        return (
          <div
            className={className}
            {...(!ready && {
              'aria-hidden': true,
              style: {
                opacity: 0,
                pointerEvents: 'none',
                userSelect: 'none',
              },
            })}
          >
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
