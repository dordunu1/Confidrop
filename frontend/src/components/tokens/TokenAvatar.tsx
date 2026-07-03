import { useState } from 'react';
import { iconUrlForSlug } from '@/lib/tokenIcons';
import { tokenInitials } from '@/lib/tokenLabels';
import { cn } from '@/lib/utils';

type Props = {
  label: string;
  shielded?: boolean;
  iconSlug?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
};

export function TokenAvatar({ label, shielded, iconSlug, size = 'md', className }: Props) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = tokenInitials(label);
  const dim =
    size === 'xs'
      ? 'h-5 w-5 text-[9px]'
      : size === 'sm'
        ? 'h-6 w-6 text-[10px]'
        : 'h-8 w-8 text-xs';
  const iconSrc = iconSlug && !imgFailed ? iconUrlForSlug(iconSlug) : undefined;

  if (iconSrc) {
    return (
      <img
        src={iconSrc}
        alt=""
        className={cn('shrink-0 rounded-full object-cover', dim, className)}
        onError={() => setImgFailed(true)}
      />
    );
  }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-bold',
        shielded
          ? 'bg-[var(--color-primary)]/20 text-[var(--color-text-primary)]'
          : 'bg-[var(--color-bg-light)] text-[var(--color-text-secondary)]',
        dim,
        className,
      )}
      aria-hidden
    >
      {initials}
    </span>
  );
}
