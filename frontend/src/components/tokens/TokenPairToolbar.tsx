import { useSelectedPair } from '@/hooks/useSelectedPair';
import { shieldedLabel } from '@/lib/tokenLabels';
import { TokenPicker } from './TokenPicker';
import { ConfidentialBalanceCard } from './ConfidentialBalanceCard';

type Props = {
  description?: string;
};

export function TokenPairToolbar({ description }: Props) {
  const { pairs, selected, selectPair, isRegistrySyncing } = useSelectedPair();

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-tertiary)]">
            Confidential token
          </p>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            {description ??
              (selected
                ? `Using ${shieldedLabel(selected)} for this flow.`
                : 'Select a confidential token from the registry.')}
          </p>
        </div>
        <TokenPicker
          className="w-full sm:w-auto sm:min-w-[220px]"
          pairs={pairs}
          value={selected}
          mode="confidential"
          placeholder={isRegistrySyncing ? 'Loading tokens…' : 'Select token'}
          onChange={selectPair}
        />
      </div>
      <ConfidentialBalanceCard pair={selected} />
    </div>
  );
}
