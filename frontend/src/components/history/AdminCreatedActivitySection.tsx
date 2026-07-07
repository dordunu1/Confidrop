import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAccount } from 'wagmi';
import {
  buildAdminActivityRows,
  computeAdminHistoryStats,
  adminActivityReference,
  type AdminActivityRow,
} from '@/lib/adminActivityHistory';
import { formatActivityDateShort, sepoliaTxUrl } from '@/lib/activityFormat';
import type { AdminAirdropCampaign, AdminVestingSchedule } from '@/lib/supabase/adminRepository';
import type { AdminDisperseRow } from '@/lib/supabase/disperseRepository';
import { iconUrlForSymbol } from '@/lib/tokenIcons';
import { shortenAddress } from '@/lib/utils';
import { ActivityTypeCell } from '@/components/history/ActivityTypeCell';
import { AdminClaimLinkActions } from '@/components/history/AdminClaimLinkActions';
import { AdminPrivateAmountCell } from '@/components/history/AdminPrivateAmountCell';
import { AdminPrivateValueStat } from '@/components/history/AdminPrivateValueStat';
import { AdminActivityRecipientsCell } from '@/components/history/AdminActivityRecipientsCell';
import { Button } from '@/components/ui/Button';
import {
  HISTORY_PAGE_SIZE,
  paginateSlice,
  TablePagination,
} from '@/components/ui/TablePagination';

type Props = {
  campaigns: AdminAirdropCampaign[];
  vestings: AdminVestingSchedule[];
  disperses: AdminDisperseRow[];
  page: number;
  onPageChange: (page: number) => void;
};

function FlowTokenMark({ symbol }: { symbol?: string }) {
  const iconSrc = symbol ? iconUrlForSymbol(symbol) : null;

  if (iconSrc) {
    return <img className="admin-history-flow__token" src={iconSrc} alt="" aria-hidden="true" />;
  }

  return (
    <span className="admin-history-flow__token" aria-hidden="true">
      {(symbol ?? 'c').replace(/^c/i, '').slice(0, 2)}
    </span>
  );
}

function AdminActivityActions({ row }: { row: AdminActivityRow }) {
  if (row.kind === 'airdrop' && row.airdropAddress) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to={`/history/airdrop/${row.airdropAddress}`}
          className="text-xs font-semibold underline underline-offset-2"
        >
          Manage
        </Link>
        <AdminClaimLinkActions airdropAddress={row.airdropAddress} />
      </div>
    );
  }

  if (row.kind === 'vesting' && row.managerAddress && row.vestingId) {
    return (
      <Link
        to={`/vesting?manager=${row.managerAddress}&vesting=${row.vestingId}`}
        className="text-xs font-semibold underline underline-offset-2"
      >
        Manage
      </Link>
    );
  }

  if (row.kind === 'disperse' && row.txHash) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={sepoliaTxUrl(row.txHash)}
          target="_blank"
          rel="noreferrer"
          className="font-mono text-xs underline underline-offset-2"
        >
          {shortenAddress(row.txHash, 8, 6)}
        </a>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            void navigator.clipboard
              .writeText(row.txHash!)
              .then(
                () => toast.success('Transaction hash copied'),
                () => toast.error('Could not copy'),
              );
          }}
        >
          Copy
        </Button>
      </div>
    );
  }

  return null;
}

export function AdminCreatedActivitySection({
  campaigns,
  vestings,
  disperses,
  page,
  onPageChange,
}: Props) {
  const { address: adminAddress } = useAccount();
  const rows = buildAdminActivityRows(campaigns, vestings, disperses);
  const stats = computeAdminHistoryStats(campaigns, vestings, disperses);
  const paginatedRows = paginateSlice(rows, page, HISTORY_PAGE_SIZE);

  if (rows.length === 0) {
    return null;
  }

  return (
    <section>
      <div className="admin-history-section__header">
        <div>
          <p className="admin-history-section__eyebrow">Admin</p>
          <h2 className="text-lg font-semibold">Distributions created</h2>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Airdrops, vesting schedules, and confidential disperses from this wallet. Open an airdrop
            to manage claims, recipients, and the claim window on a dedicated page.
          </p>
        </div>
      </div>

      <div className="admin-history-stats">
        <div>
          <span>Active campaigns</span>
          <strong>{stats.activeCampaigns.toLocaleString()}</strong>
        </div>
        <div>
          <span>Total private value</span>
          <AdminPrivateValueStat
            maskedLabel={stats.totalPrivateValueLabel}
            privateValueBySymbol={stats.privateValueBySymbol}
          />
        </div>
        <div>
          <span>Recipients served</span>
          <strong>{stats.recipientsServed.toLocaleString()}</strong>
        </div>
      </div>

      <div className="admin-history-table">
        <div className="admin-history-table__head">
          <span>Flow</span>
          <span>Type</span>
          <span>Total sent</span>
          <span>Status</span>
          <span>Action</span>
        </div>
        {paginatedRows.map((row) => {
          const isAirdrop = row.kind === 'airdrop' && Boolean(row.airdropAddress);

          return (
            <div key={row.id} className="admin-history-table__group">
              {isAirdrop && row.airdropAddress ? (
                <Link
                  to={`/history/airdrop/${row.airdropAddress}`}
                  className="admin-history-table__row admin-history-table__row--link"
                >
                  <div className="admin-history-flow">
                    <FlowTokenMark symbol={row.tokenSymbol} />
                    <span>
                      <strong>{row.title}</strong>
                      <small>
                        {adminAddress ? (
                          <AdminActivityRecipientsCell row={row} adminAddress={adminAddress} />
                        ) : (
                          row.recipientsLabel
                        )}
                        {' · '}
                        {formatActivityDateShort(row.createdAt)} · {adminActivityReference(row)}
                      </small>
                    </span>
                  </div>
                  <span>
                    <ActivityTypeCell type={row.kind} />
                  </span>
                  {row.totalSentIsPrivate ? (
                    <AdminPrivateAmountCell
                      maskedLabel={row.totalSentLabel}
                      amount={row.totalSentAmount}
                      tokenSymbol={row.tokenSymbol}
                    />
                  ) : (
                    <strong className="admin-history-amount">{row.totalSentLabel}</strong>
                  )}
                  <span className={`admin-history-status admin-history-status--${row.statusTone}`}>
                    {row.status}
                  </span>
                  <span className="admin-history-table__action">
                    <AdminActivityActions row={row} />
                  </span>
                </Link>
              ) : (
                <div className="admin-history-table__row">
                  <div className="admin-history-flow">
                    <FlowTokenMark symbol={row.tokenSymbol} />
                    <span>
                      <strong>{row.title}</strong>
                      <small>
                        {adminAddress ? (
                          <AdminActivityRecipientsCell row={row} adminAddress={adminAddress} />
                        ) : (
                          row.recipientsLabel
                        )}
                        {' · '}
                        {formatActivityDateShort(row.createdAt)} · {adminActivityReference(row)}
                      </small>
                    </span>
                  </div>
                  <span>
                    <ActivityTypeCell type={row.kind} />
                  </span>
                  {row.totalSentIsPrivate ? (
                    <AdminPrivateAmountCell
                      maskedLabel={row.totalSentLabel}
                      amount={row.totalSentAmount}
                      tokenSymbol={row.tokenSymbol}
                    />
                  ) : (
                    <strong className="admin-history-amount">{row.totalSentLabel}</strong>
                  )}
                  <span className={`admin-history-status admin-history-status--${row.statusTone}`}>
                    {row.status}
                  </span>
                  <span className="admin-history-table__action">
                    <AdminActivityActions row={row} />
                  </span>
                </div>
              )}
            </div>
          );
        })}
        <TablePagination
          page={page}
          totalItems={rows.length}
          pageSize={HISTORY_PAGE_SIZE}
          onPageChange={onPageChange}
        />
      </div>
    </section>
  );
}
