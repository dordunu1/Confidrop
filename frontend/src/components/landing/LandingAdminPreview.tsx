import { HugeiconsIcon } from '@hugeicons/react';
import {
  Chart01Icon,
  GiftIcon,
  Sent02Icon,
  TimeScheduleIcon,
  Tick02Icon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons';
import { iconUrlForSymbol } from '@/lib/tokenIcons';

const NAV_ITEMS = [
  { label: 'Dashboard', icon: Chart01Icon, active: false },
  { label: 'Airdrop', icon: GiftIcon, active: false },
  { label: 'Vesting', icon: TimeScheduleIcon, active: false },
  { label: 'Disperse', icon: Sent02Icon, active: false },
  { label: 'History', icon: Tick02Icon, active: true },
] as const;

const ACTIVITY_ROWS = [
  {
    token: 'cUSDT',
    title: 'Investor vesting schedule',
    type: 'Vesting',
    status: 'Unlocking',
    recipients: '18 wallets',
    amount: '•••••• cUSDT',
    date: 'Today',
  },
  {
    token: 'cUSDC',
    title: 'Community airdrop round',
    type: 'Airdrop',
    status: 'Funded',
    recipients: '428 claims',
    amount: '•••••• cUSDC',
    date: 'Jun 11',
  },
  {
    token: 'cBRON',
    title: 'Contributor bulk payout',
    type: 'Disperse',
    status: 'Settled',
    recipients: '64 wallets',
    amount: '•••••• cBRON',
    date: 'Jun 10',
  },
  {
    token: 'cUSDT',
    title: 'Recipient claim room',
    type: 'Claim',
    status: 'Claimed',
    recipients: '1 wallet',
    amount: '•••••• cUSDT',
    date: 'Jun 09',
  },
] as const;

function TokenMark({ symbol }: { symbol: string }) {
  const iconSrc = iconUrlForSymbol(symbol);

  return iconSrc ? (
    <img className="landing-admin-preview__token" src={iconSrc} alt="" aria-hidden="true" />
  ) : (
    <span className="landing-admin-preview__token" aria-hidden="true">
      {symbol.replace(/^c/i, '').slice(0, 2)}
    </span>
  );
}

export function LandingAdminPreview() {
  return (
    <div className="landing-admin-preview" aria-hidden="true">
      <div className="landing-admin-preview__browser">
        <span />
        <span />
        <span />
        <strong>app.confidrop.xyz</strong>
      </div>

      <div className="landing-admin-preview__shell">
        <aside className="landing-admin-preview__sidebar">
          <div className="landing-admin-preview__brand">
            <span className="landing-brand__mark" aria-hidden="true" />
            <strong>ConfiDrop</strong>
          </div>
          <p>Admin mode</p>
          <nav>
            {NAV_ITEMS.map((item) => (
              <span
                key={item.label}
                className={item.active ? 'landing-admin-preview__nav-item landing-admin-preview__nav-item--active' : 'landing-admin-preview__nav-item'}
              >
                <HugeiconsIcon icon={item.icon} size={16} className="landing-admin-preview__nav-icon" />
                <span className="landing-admin-preview__nav-label">{item.label}</span>
              </span>
            ))}
          </nav>
        </aside>

        <section className="landing-admin-preview__main">
          <header className="landing-admin-preview__header">
            <div>
              <p>Encrypted activity</p>
              <h3>History</h3>
            </div>
            <div className="landing-admin-preview__wallet">
              <HugeiconsIcon icon={Wallet01Icon} size={14} />
              0x7eA...9c42
            </div>
          </header>

          <div className="landing-admin-preview__stats">
            <div>
              <span>Active campaigns</span>
              <strong>12</strong>
            </div>
            <div>
              <span>Total private value</span>
              <strong>••••••</strong>
            </div>
            <div>
              <span>Recipients served</span>
              <strong>1,284</strong>
            </div>
          </div>

          <div className="landing-admin-preview__table">
            <div className="landing-admin-preview__table-head">
              <span>Flow</span>
              <span>Type</span>
              <span>Amount</span>
              <span>Status</span>
            </div>
            {ACTIVITY_ROWS.map((row) => (
              <div key={`${row.title}-${row.date}`} className="landing-admin-preview__row">
                <div className="landing-admin-preview__asset">
                  <TokenMark symbol={row.token} />
                  <span>
                    <strong>{row.title}</strong>
                    <small>
                      {row.recipients} · {row.date}
                    </small>
                  </span>
                </div>
                <span>{row.type}</span>
                <strong>{row.amount}</strong>
                <span className="landing-admin-preview__status">{row.status}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
