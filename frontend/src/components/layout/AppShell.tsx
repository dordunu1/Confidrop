import { useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Home } from 'lucide-react';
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
  ReverseWithdrawal01Icon,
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
  { to: '/withdraw', label: 'Withdraw', icon: ReverseWithdrawal01Icon },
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
  if (role === 'issuer') return 'Admin';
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
  showWalletFooter = false,
}: {
  role: AppRole | null;
  showSwitchRoleHint: boolean;
  onNavigate?: () => void;
  onSwitchRole: () => void;
  onDismissSwitchRoleHint: () => void;
  showClose?: boolean;
  onClose?: () => void;
  showWalletFooter?: boolean;
}) {
  const location = useLocation();
  const navItems = useMemo(() => navForRole(role), [role]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="app-shell-brand-bar shrink-0">
        <Link
          to="/"
          onClick={onNavigate}
          className="sidebar-brand min-w-0"
          aria-label="ConfiDrop home"
        >
          <span className="sidebar-brand__icon" aria-hidden>
            <Home className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.25} />
          </span>
          <span className="min-w-0">
            <span className="sidebar-brand__name">ConfiDrop</span>
            <span className="sidebar-brand__meta">
              {role ? `${roleLabel(role)} mode · TokenOps` : 'TokenOps · Zama FHE'}
            </span>
          </span>
        </Link>
        {showClose ? (
          <button
            type="button"
            className="confidrop-btn-icon"
            onClick={onClose}
            aria-label="Close menu"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={20} />
          </button>
        ) : null}
      </div>

      <nav
        className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3"
        aria-label="Main"
      >
        {navItems.map((item) => {
          const active =
            location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={cn(
                'sidebar-nav-link',
                active && 'sidebar-nav-link--active',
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

      <div className="relative shrink-0 space-y-1 border-t border-[var(--color-border-light)] p-3">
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
          className="sidebar-nav-link text-[var(--color-text-secondary)]"
        >
          <HugeiconsIcon icon={Tap02Icon} size={22} className="shrink-0 opacity-85" />
          <span>Sepolia cToken faucet</span>
          <HugeiconsIcon icon={ArrowRight01Icon} size={16} className="ml-auto shrink-0 opacity-70" />
        </a>
      </div>

      {showWalletFooter ? (
        <footer className="app-shell-drawer-footer shrink-0 border-t border-[var(--color-border-light)] p-4">
          <WalletConnectControl layout="drawer" />
          <div className="mt-3 flex justify-center">
            <ThemeModeToggle />
          </div>
        </footer>
      ) : null}
    </div>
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
        <aside className="app-sidebar hidden w-[260px] shrink-0 flex-col border-r border-[var(--color-border-light)] lg:flex">
          <SidebarNav
            role={role}
            showSwitchRoleHint={showSwitchRoleHint}
            onSwitchRole={openRolePicker}
            onDismissSwitchRoleHint={dismissSwitchRoleHint}
          />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-hidden">
          <header className="app-topbar-glass app-shell-topbar sticky top-0 z-30">
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
              <button
                type="button"
                className="confidrop-btn-icon"
                onClick={() => setDrawerOpen((o) => !o)}
                aria-label="Open menu"
              >
                <HugeiconsIcon icon={drawerOpen ? Cancel01Icon : Menu01Icon} size={22} />
              </button>
              <span className="truncate font-semibold">{roleLabel(role)}</span>
            </div>
            <div className="ml-auto hidden items-center gap-3 lg:flex">
              {role === 'issuer' ? (
                <span className="badge-accent">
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
              <aside className="app-sidebar app-shell-drawer fixed left-0 top-0 z-50 flex h-full w-[min(88vw,280px)] flex-col border-r border-[var(--color-border-light)] shadow-xl lg:hidden">
                <SidebarNav
                  role={role}
                  showSwitchRoleHint={showSwitchRoleHint}
                  onSwitchRole={openRolePicker}
                  onDismissSwitchRoleHint={dismissSwitchRoleHint}
                  showClose
                  showWalletFooter
                  onClose={() => setDrawerOpen(false)}
                  onNavigate={() => setDrawerOpen(false)}
                />
              </aside>
            </>
          ) : null}

          <main className="app-main-scroll flex-1 overflow-x-clip px-4 py-8 lg:overflow-y-auto">
            <div className="mx-auto w-full max-w-6xl">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
