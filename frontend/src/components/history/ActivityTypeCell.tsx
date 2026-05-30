import { HugeiconsIcon } from '@hugeicons/react';
import {
  GiftIcon,
  Sent02Icon,
  TimeScheduleIcon,
} from '@hugeicons/core-free-icons';

export type ActivityTypeKind = 'airdrop' | 'vesting' | 'disperse';

const CONFIG: Record<
  ActivityTypeKind,
  { label: string; icon: typeof GiftIcon }
> = {
  airdrop: { label: 'Airdrop', icon: GiftIcon },
  vesting: { label: 'Vesting', icon: TimeScheduleIcon },
  disperse: { label: 'Disperse', icon: Sent02Icon },
};

export function ActivityTypeCell({ type }: { type: ActivityTypeKind }) {
  const { label, icon } = CONFIG[type];

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <HugeiconsIcon
        icon={icon}
        size={16}
        className="shrink-0 text-[var(--color-primary)]"
        aria-hidden
      />
      <span className="font-medium text-[var(--color-text-primary)]">{label}</span>
    </span>
  );
}
