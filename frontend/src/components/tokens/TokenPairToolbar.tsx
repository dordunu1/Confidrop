import { useEffect, useRef } from 'react';
import { useAccount, useWalletClient } from 'wagmi';
import { useSelectedPair } from '@/hooks/useSelectedPair';
import { useRevealedConfidentialBalance, type BalanceGateSnapshot } from '@/hooks/useRevealedConfidentialBalance';
import { shieldedLabel } from '@/lib/tokenLabels';
import { TokenPicker } from './TokenPicker';
import {
  ConfidentialBalanceCard,
  useBalanceDisplayText,
} from './ConfidentialBalanceCard';

type Props = {
  description?: string;
  balanceHint?: string;
  onBalanceGateChange?: (gate: BalanceGateSnapshot) => void;
  /** When true, prompt wallet decrypt once (e.g. on airdrop issue step). */
  autoReveal?: boolean;
};

export function TokenPairToolbar({
  description,
  balanceHint,
  onBalanceGateChange,
  autoReveal = false,
}: Props) {
  const { pairs, selected, selectPair, isRegistrySyncing } = useSelectedPair();
  const { isConnected } = useAccount();
  const { data: walletClient, isLoading: walletClientLoading } = useWalletClient();
  const revealInFlight = useRef(false);
  const balance = useRevealedConfidentialBalance(selected?.confidential);

  useEffect(() => {
    if (!autoReveal) {
      revealInFlight.current = false;
      return;
    }
    if (
      revealInFlight.current ||
      balance.revealed ||
      balance.isBusy ||
      !isConnected ||
      walletClientLoading ||
      !walletClient
    ) {
      return;
    }
    revealInFlight.current = true;
    void balance.reveal().finally(() => {
      revealInFlight.current = false;
    });
  }, [
    autoReveal,
    balance.revealed,
    balance.isBusy,
    balance.reveal,
    isConnected,
    walletClient,
    walletClientLoading,
  ]);

  useEffect(() => {
    onBalanceGateChange?.(balance.snapshot);
  }, [balance.snapshot, onBalanceGateChange]);

  const balanceText = useBalanceDisplayText(
    balance.isConnected,
    selected?.confidential,
    balance.revealed,
    balance.isBusy,
    balance.decryptedBalance,
  );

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
          className="w-full sm:w-auto sm:min-w-[180px]"
          pairs={pairs}
          value={selected}
          mode="confidential"
          placeholder={isRegistrySyncing ? 'Loading tokens…' : 'Select token'}
          onChange={selectPair}
        />
      </div>
      <ConfidentialBalanceCard
        pair={selected}
        isConnected={balance.isConnected}
        revealed={balance.revealed}
        isBusy={balance.isBusy}
        balanceText={balanceText}
        onToggleDecrypt={balance.toggleDecrypt}
        hint={balanceHint}
      />
    </div>
  );
}
