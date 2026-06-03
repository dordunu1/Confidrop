import { HugeiconsIcon } from '@hugeicons/react';
import { UserSwitchIcon } from '@hugeicons/core-free-icons';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import type { AppRole } from '@/lib/appRole';

type Props = {
  role: AppRole;
  active: boolean;
  onDismiss: () => void;
  onSwitchRole: () => void;
  onNavigate?: () => void;
};

export function SwitchRoleCoachMark({
  role,
  active,
  onDismiss,
  onSwitchRole,
  onNavigate,
}: Props) {
  const otherLabel = role === 'issuer' ? 'recipient (claim)' : 'admin mode (airdrop & disperse)';

  return (
    <div className="relative">
      {active ? (
        <div
          className="relative z-10 mb-2 confidrop-panel border-2 border-[var(--color-primary)] p-3 shadow-lg"
          role="status"
          aria-live="polite"
        >
          <p className="text-xs font-semibold text-[var(--color-text-primary)]">Switch roles anytime</p>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            You&apos;re in{' '}
            <span className="font-medium">{role === 'issuer' ? 'Admin' : 'recipient'}</span> mode.
            Use{' '}
            <span className="font-medium">Switch role</span> below to change to {otherLabel}.
          </p>
          <Button size="sm" className="mt-3 w-full" onClick={onDismiss}>
            Got it
          </Button>
          <span
            className="pointer-events-none absolute -bottom-2 left-8 h-3 w-3 rotate-45 border-r-2 border-b-2 border-[var(--color-primary)] bg-[var(--color-bg-white)]"
            aria-hidden
          />
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => {
          onSwitchRole();
          onNavigate?.();
        }}
        className={cn(
          'sidebar-nav-link relative w-[calc(100%-12px)]',
          active &&
            'z-10 !text-[var(--color-text-primary)] ring-2 ring-[var(--color-primary)] ring-offset-2 ring-offset-[var(--color-bg-sidebar)]',
        )}
      >
        <HugeiconsIcon icon={UserSwitchIcon} size={20} className="shrink-0 opacity-85" />
        <span>Switch role</span>
      </button>
    </div>
  );
}
