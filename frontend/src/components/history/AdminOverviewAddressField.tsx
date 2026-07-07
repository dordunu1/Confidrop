import { Copy, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import { sepoliaAddressUrl, sepoliaTxUrl } from '@/lib/activityFormat';
import { shortenAddress } from '@/lib/utils';

type Props = {
  label: string;
  value?: string;
  mono?: boolean;
  explorer?: 'address' | 'tx';
};

export function AdminOverviewAddressField({ label, value, mono = true, explorer = 'address' }: Props) {
  const display = value?.trim();
  const explorerUrl = display
    ? explorer === 'tx'
      ? sepoliaTxUrl(display)
      : sepoliaAddressUrl(display)
    : undefined;

  const copy = () => {
    if (!display) return;
    void navigator.clipboard.writeText(display).then(
      () => toast.success('Copied'),
      () => toast.error('Could not copy'),
    );
  };

  return (
    <div className="admin-distribution-overview__field">
      <p className="admin-distribution-overview__label">{label}</p>
      {display ? (
        <div className="admin-distribution-overview__value-row">
          <span
            className={mono ? 'admin-distribution-overview__mono' : 'admin-distribution-overview__text'}
            title={display}
          >
            {mono ? shortenAddress(display, 6, 4) : display}
          </span>
          <div className="admin-distribution-overview__actions">
            <button type="button" className="admin-distribution-overview__icon-btn" onClick={copy} aria-label={`Copy ${label}`}>
              <Copy size={14} aria-hidden />
            </button>
            {explorerUrl ? (
              <a
                href={explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="admin-distribution-overview__icon-btn"
                aria-label={`View ${label} on Blockscout`}
              >
                <ExternalLink size={14} aria-hidden />
              </a>
            ) : null}
          </div>
        </div>
      ) : (
        <span className="admin-distribution-overview__muted">—</span>
      )}
    </div>
  );
}
