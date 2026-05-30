import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';

export function AdminTokenCell({ symbol }: { symbol?: string }) {
  if (!symbol) {
    return <span className="text-[var(--color-text-tertiary)]">—</span>;
  }

  return (
    <span className="inline-flex items-center gap-2">
      <TokenAvatar
        label={symbol}
        shielded
        iconSlug={iconSlugFromSymbol(symbol)}
        size="sm"
      />
      {symbol}
    </span>
  );
}
