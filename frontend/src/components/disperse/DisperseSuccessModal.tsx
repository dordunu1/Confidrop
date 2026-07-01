import { CheckCircle2, ExternalLink } from 'lucide-react';
import { ConfidropModal } from '@/components/ui/ConfidropModal';
import { Button } from '@/components/ui/Button';
import { sepoliaTxUrl } from '@/lib/activityFormat';
import { getDisperseModeMeta, type DisperseMode } from '@/lib/disperseModes';
import { shortenAddress } from '@/lib/utils';

type Props = {
  open: boolean;
  onClose: () => void;
  txHash: string;
  recipientCount: number;
  totalPayoutLabel: string;
  tokenLabel: string;
  mode: DisperseMode;
};

export function DisperseSuccessModal({
  open,
  onClose,
  txHash,
  recipientCount,
  totalPayoutLabel,
  tokenLabel,
  mode,
}: Props) {
  const modeMeta = getDisperseModeMeta(mode);

  return (
    <ConfidropModal open={open} onClose={onClose} title="Disperse complete">
      <div className="confidrop-modal-section confidrop-modal-section--hero text-center">
        <CheckCircle2
          className="mx-auto h-10 w-10 text-[var(--color-success)]"
          strokeWidth={2}
          aria-hidden
        />
        <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
          All done
        </p>
        <h3 className="mt-2 text-xl font-semibold text-[var(--color-text-primary)]">
          Confidential disperse confirmed
        </h3>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {recipientCount} recipient{recipientCount === 1 ? '' : 's'} received encrypted payouts in a
          single transaction. Individual amounts stay private on-chain.
        </p>
      </div>

      <div className="confidrop-modal-card__body">
        <dl className="disperse-success-modal__facts">
          <div>
            <dt>Recipients</dt>
            <dd>{recipientCount}</dd>
          </div>
          <div>
            <dt>Total payout</dt>
            <dd>
              {totalPayoutLabel} {tokenLabel}
            </dd>
          </div>
          <div>
            <dt>Mode</dt>
            <dd>{modeMeta.title}</dd>
          </div>
        </dl>

        <div className="disperse-success-modal__explorer">
          <a
            href={sepoliaTxUrl(txHash)}
            target="_blank"
            rel="noreferrer"
            className="confidrop-link-btn"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
            View transaction on Blockscout
          </a>
          <p className="disperse-success-modal__tx-ref">{shortenAddress(txHash, 12, 10)}</p>
        </div>

        <div className="confidrop-actions disperse-success-modal__actions">
          <Button className="w-full max-w-none sm:max-w-[14rem]" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </ConfidropModal>
  );
}
