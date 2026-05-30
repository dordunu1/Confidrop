import { useAirdropTokenMeta } from '@/hooks/useAirdropTokenMeta';
import { shieldedLabel } from '@/lib/tokenLabels';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';
import type { ClaimActivityRow } from '@/lib/supabase/activityRepository';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';

export function ActivityTokenCell({ row }: { row: ClaimActivityRow }) {
  const airdropForLookup =
    row.claimType === 'airdrop' ? row.airdropAddress : undefined;
  const { symbol: resolvedSymbol, registryPair, isLoading } = useAirdropTokenMeta(
    airdropForLookup,
    row.tokenSymbol,
  );

  const displaySymbol =
    row.tokenSymbol ?? resolvedSymbol ?? registryPair?.symbol;
  const displayLabel = registryPair
    ? shieldedLabel(registryPair)
    : displaySymbol;

  if (isLoading && !displaySymbol) {
    return <span className="text-[var(--color-text-tertiary)]">…</span>;
  }

  if (!displayLabel) {
    return <span className="text-[var(--color-text-tertiary)]">—</span>;
  }

  const iconSource = displaySymbol ?? displayLabel;

  return (
    <span className="inline-flex items-center gap-2">
      <TokenAvatar
        label={displayLabel}
        shielded
        iconSlug={iconSlugFromSymbol(iconSource)}
        size="sm"
      />
      {displayLabel}
    </span>
  );
}
