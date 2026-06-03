import { useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowRight01Icon,
  Cancel01Icon,
  GiftIcon,
  Menu01Icon,
  Sent02Icon,
  Shield01Icon,
  ShieldEnergyIcon,
  Tick02Icon,
  AccessIcon,
  Tap02Icon,
  TimeScheduleIcon,
  TransactionHistoryIcon,
} from '@hugeicons/core-free-icons';
import { SEPOLIA_CTOKEN_FAUCET_URL } from '@/lib/externalLinks';
import type { AppRole } from '@/lib/appRole';
import { cn } from '@/lib/utils';
import { useAppRole } from '@/providers/AppRoleProvider';
import { RolePickerModal } from './RolePickerModal';
import { SwitchRoleCoachMark } from './SwitchRoleCoachMark';
import { EligibleAirdropNotifier } from '../claim/EligibleAirdropNotifier';
import { ThemeModeToggle } from '../ThemeModeToggle';
import { WalletConnectControl } from '../WalletConnectControl';

type NavItem = {
  to: string;
  label: string;
  icon: typeof GiftIcon;
};

const RECIPIENT_TOOLS_NAV: NavItem[] = [
  { to: '/shield', label: 'Shield', icon: Shield01Icon },
  { to: '/unshield', label: 'Unshield', icon: ShieldEnergyIcon },
  { to: '/decrypt', label: 'Decrypt', icon: AccessIcon },
];

const ISSUER_NAV: NavItem[] = [
  { to: '/airdrop', label: 'Airdrop', icon: GiftIcon },
  { to: '/disperse', label: 'Disperse', icon: Sent02Icon },
  { to: '/vesting', label: 'Vesting', icon: TimeScheduleIcon },
  { to: '/history', label: 'History', icon: TransactionHistoryIcon },
  ...RECIPIENT_TOOLS_NAV,
];

const RECIPIENT_NAV: NavItem[] = [
  { to: '/claim', label: 'Claim', icon: Tick02Icon },
  { to: '/history', label: 'History', icon: TransactionHistoryIcon },
  ...RECIPIENT_TOOLS_NAV,
];

function navForRole(role: AppRole | null): NavItem[] {
  if (role === 'recipient') return RECIPIENT_NAV;
  return ISSUER_NAV;
}

function roleLabel(role: AppRole | null): string {
  if (role === 'recipient') return 'Recipient';
  if (role === 'issuer') return 'Admin mode';
  return 'ConfiDrop';
}

function SidebarNav({
  role,
  showSwitchRoleHint,
  onNavigate,
  onSwitchRole,
  onDismissSwitchRoleHint,
  showClose,
  onClose,
}: {
  role: AppRole | null;
  showSwitchRoleHint: boolean;
  onNavigate?: () => void;
  onSwitchRole: () => void;
  onDismissSwitchRoleHint: () => void;
  showClose?: boolean;
  onClose?: () => void;
}) {
  const location = useLocation();
  const navItems = useMemo(() => navForRole(role), [role]);

  return (
    <>
      <div className="flex items-start justify-between gap-2 border-b border-[var(--color-border-light)] px-5 py-5">
        <Link to="/" onClick={onNavigate} className="min-w-0">
          <div className="font-[family-name:var(--font-heading)] text-lg font-semibold">ConfiDrop</div>
          <div className="text-[11px] text-[var(--color-text-tertiary)]">
            {role ? `${roleLabel(role)} mode · TokenOps` : 'TokenOps · Zama FHE'}
          </div>
        </Link>
        {showClose ? (
          <button
            type="button"
            className="border border-[var(--color-border-light)] p-2"
            onClick={onClose}
            aria-label="Close menu"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={20} />
          </button>
        ) : null}
      </div>

      <nav className="flex flex-col gap-1 p-3" aria-label="Main">
        {navItems.map((item) => {
          const active =
            location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={cn(
                'flex items-center gap-3 px-3 py-3 text-sm font-semibold transition-colors',
                active
                  ? 'bg-[var(--color-primary)] text-[var(--color-text-on-primary)]'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-white)] hover:text-[var(--color-text-primary)]',
              )}
            >
              <HugeiconsIcon
                icon={item.icon}
                size={22}
                className={cn('shrink-0', active ? 'opacity-100' : 'opacity-85')}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="relative mt-auto space-y-1 border-t border-[var(--color-border-light)] p-3">
        {role ? (
          <SwitchRoleCoachMark
            role={role}
            active={showSwitchRoleHint}
            onDismiss={onDismissSwitchRoleHint}
            onSwitchRole={onSwitchRole}
            onNavigate={onNavigate}
          />
        ) : null}
        <a
          href={SEPOLIA_CTOKEN_FAUCET_URL}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-3 px-3 py-3 text-sm font-semibold text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-white)] hover:text-[var(--color-text-primary)]"
        >
          <HugeiconsIcon icon={Tap02Icon} size={22} className="shrink-0 opacity-85" />
          <span className="min-w-0 flex-1">Sepolia cToken faucet</span>
          <HugeiconsIcon icon={ArrowRight01Icon} size={16} className="shrink-0 opacity-70" />
        </a>
      </div>
    </>
  );
}

export function AppShell() {
  const location = useLocation();
  const { role, showRolePicker, showSwitchRoleHint, openRolePicker, selectRole, dismissRolePicker, dismissSwitchRoleHint } =
    useAppRole();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  return (
    <>
      {showRolePicker ? (
        <RolePickerModal onSelect={selectRole} onClose={dismissRolePicker} />
      ) : null}

      <EligibleAirdropNotifier />

      <div className="flex min-h-[100dvh] bg-[var(--color-bg-light)] lg:h-[100dvh] lg:overflow-hidden">
        <aside className="hidden w-[260px] shrink-0 flex-col border-r border-[var(--color-border-light)] bg-[var(--color-bg-sidebar)] lg:flex">
          <SidebarNav
            role={role}
            showSwitchRoleHint={showSwitchRoleHint}
            onSwitchRole={openRolePicker}
            onDismissSwitchRoleHint={dismissSwitchRoleHint}
          />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-hidden">
          <header className="sticky top-0 z-30 flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-border-light)] bg-[var(--color-bg-white)]/95 px-4 py-3 backdrop-blur-md">
            <div className="flex items-center gap-2 lg:hidden">
              <button
                type="button"
                className="border border-[var(--color-border-light)] p-2"
                onClick={() => setDrawerOpen((o) => !o)}
                aria-label="Open menu"
              >
                <HugeiconsIcon icon={drawerOpen ? Cancel01Icon : Menu01Icon} size={22} />
              </button>
              <span className="font-semibold">{roleLabel(role)}</span>
            </div>
            <div className="ml-auto flex items-center gap-3">
              {role === 'issuer' ? (
                <span className="hidden border border-[var(--color-primary)] bg-[#fffae6] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-primary)] sm:inline dark:bg-[#8756001f]">
                  Admin mode
                </span>
              ) : null}
              <ThemeModeToggle />
              <WalletConnectControl />
            </div>
          </header>

          {drawerOpen ? (
            <>
              <button
                type="button"
                className="fixed inset-0 z-40 bg-black/40 lg:hidden"
                aria-label="Close menu"
                onClick={() => setDrawerOpen(false)}
              />
              <aside className="fixed left-0 top-0 z-50 flex h-full w-[min(88vw,280px)] flex-col border-r border-[var(--color-border-light)] bg-[var(--color-bg-sidebar)] shadow-xl lg:hidden">
                <SidebarNav
                  role={role}
                  showSwitchRoleHint={showSwitchRoleHint}
                  onSwitchRole={openRolePicker}
                  onDismissSwitchRoleHint={dismissSwitchRoleHint}
                  showClose
                  onClose={() => setDrawerOpen(false)}
                  onNavigate={() => setDrawerOpen(false)}
                />
              </aside>
            </>
          ) : null}

          <main className="flex-1 overflow-x-clip px-4 py-8 lg:overflow-y-auto">
            <div className="mx-auto w-full max-w-6xl">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
