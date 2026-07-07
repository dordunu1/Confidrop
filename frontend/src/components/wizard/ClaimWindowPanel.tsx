import { Info } from 'lucide-react';
import { claimWindowValidationWarning } from '@/lib/claimWindow';
import { cn } from '@/lib/utils';

type Props = {
  openDate: string;
  closeDate: string;
  onOpenChange: (value: string) => void;
  onCloseChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
};

export function ClaimWindowPanel({
  openDate,
  closeDate,
  onOpenChange,
  onCloseChange,
  disabled,
  className,
}: Props) {
  const warning = claimWindowValidationWarning(openDate, closeDate);

  return (
    <div className={cn('claim-window-panel', className)}>
      <div className="claim-window-panel__head">
        <h3 className="claim-window-panel__title">Claim window</h3>
        <button
          type="button"
          className="claim-window-panel__info"
          title="Control when recipients can start and stop claiming. Leave blank for open immediately with a 30-day expiry."
          aria-label="About claim window"
        >
          <Info size={15} aria-hidden />
        </button>
      </div>
      <p className="claim-window-panel__lead">
        Optional. Leave blank for immediate open · 30-day expiry.
      </p>
      <div className="claim-window-panel__grid">
        <label className="claim-window-panel__field">
          <span className="claim-window-panel__label">Opens</span>
          <input
            type="datetime-local"
            className="confidrop-input claim-window-panel__input"
            value={openDate}
            onChange={(e) => onOpenChange(e.target.value)}
            disabled={disabled}
          />
          <span className="claim-window-panel__hint">Default: now (immediately)</span>
        </label>
        <label className="claim-window-panel__field">
          <span className="claim-window-panel__label">Expires</span>
          <input
            type="datetime-local"
            className="confidrop-input claim-window-panel__input"
            value={closeDate}
            onChange={(e) => onCloseChange(e.target.value)}
            disabled={disabled}
          />
          <span className="claim-window-panel__hint">Default: 30 days from now</span>
        </label>
      </div>
      {warning ? (
        <p className="claim-window-panel__warning" role="status">
          {warning}
        </p>
      ) : null}
    </div>
  );
}
