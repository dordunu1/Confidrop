import { HugeiconsIcon } from '@hugeicons/react';
import {
  Cancel01Icon,
  GiftIcon,
  Sent02Icon,
  Tick02Icon,
  TimeScheduleIcon,
} from '@hugeicons/core-free-icons';
import type { AppRole } from '@/lib/appRole';

type Props = {
  onSelect: (role: AppRole) => void;
  onClose: () => void;
};

function RoleCard({
  title,
  description,
  bullets,
  icon: Icon,
  onClick,
}: {
  title: string;
  description: string;
  bullets: string[];
  icon: typeof GiftIcon;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="landing-feature-card w-full text-left transition-colors hover:border-[var(--color-primary)]"
    >
      <HugeiconsIcon icon={Icon} size={32} className="text-[var(--color-primary)]" />
      <h3 className="mt-4 text-lg font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">{description}</p>
      <ul className="mt-4 space-y-1.5 text-xs text-[var(--color-text-secondary)]">
        {bullets.map((item) => (
          <li key={item} className="flex gap-2">
            <span className="text-[var(--color-primary)]">·</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </button>
  );
}

export function RolePickerModal({ onSelect, onClose }: Props) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-picker-title"
    >
      <div className="relative max-h-[90dvh] w-full max-w-2xl overflow-y-auto border border-[var(--color-border-light)] bg-[var(--color-bg-white)] p-6 shadow-xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 border border-[var(--color-border-light)] p-2"
          aria-label="Close"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={18} />
        </button>

        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
          Get started
        </p>
        <h2 id="role-picker-title" className="mt-2 pr-10 text-2xl font-semibold">
          How are you using ConfiDrop?
        </h2>
        <p className="mt-2 max-w-lg text-sm text-[var(--color-text-secondary)]">
          Pick a path — we&apos;ll tailor the sidebar to what you need. You can switch anytime.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <RoleCard
            icon={GiftIcon}
            title="I'm issuing a drop"
            description="Create and fund confidential airdrops, vesting, or bulk disperses."
            bullets={[
              'Airdrop, disperse & vesting wizards',
              'History of campaigns you created',
              'Shield & decrypt to fund programs',
            ]}
            onClick={() => onSelect('issuer')}
          />
          <RoleCard
            icon={Tick02Icon}
            title="I'm a recipient"
            description="Someone sent you a claim link — connect and decrypt your allocation."
            bullets={[
              'Claim airdrop or vesting allocations',
              'History of claims you received',
              'Shield & decrypt your cTokens',
            ]}
            onClick={() => onSelect('recipient')}
          />
        </div>

        <p className="mt-6 text-center text-xs text-[var(--color-text-tertiary)]">
          Issuing covers{' '}
          <HugeiconsIcon icon={GiftIcon} size={12} className="mr-0.5 inline align-[-2px]" />
          airdrop,{' '}
          <HugeiconsIcon icon={Sent02Icon} size={12} className="mr-0.5 inline align-[-2px]" />
          disperse &{' '}
          <HugeiconsIcon icon={TimeScheduleIcon} size={12} className="mr-0.5 inline align-[-2px]" />
          vesting tools.
        </p>
      </div>
    </div>
  );
}
