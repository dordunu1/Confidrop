import type { DisperseMode } from '@/lib/disperseModes';

type Props = {
  mode: DisperseMode;
};

/** Copy for the protocol-fee info popover on preflight. */
export function DisperseFeeInfoContent({ mode }: Props) {
  const ethModes = mode === 'wallet' || mode === 'direct';

  return (
    <div className="info-popover__article">
      <p className="info-popover__title">Where protocol fees go</p>
      {ethModes ? (
        <>
          <p className="info-popover__lead">
            The protocol ETH fee is sent with your disperse transaction and held by the disperse
            singleton contract — not paid to recipients.
          </p>
          <p className="info-popover__footer">
            The fee collector (set at deploy time) withdraws accumulated ETH from the contract
            treasury. This is separate from your confidential token payout and from network gas.
          </p>
        </>
      ) : (
        <>
          <p className="info-popover__lead">
            Wallet (token fee) mode charges a percentage of your payout in the same confidential
            token. No ETH protocol fee is attached to the disperse transaction.
          </p>
          <p className="info-popover__footer">
            The fee is withheld into the contract’s confidential fee reserve. The fee collector
            withdraws it after decrypting the reserve balance.
          </p>
        </>
      )}
      <p className="info-popover__footer">
        <span className="font-semibold text-[var(--color-text-secondary)]">Network gas </span>
        is always paid separately in ETH to validators.
      </p>
    </div>
  );
}
