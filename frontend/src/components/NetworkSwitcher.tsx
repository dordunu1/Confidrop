import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useChainId, useSwitchChain } from 'wagmi';
import { sepolia } from 'viem/chains';
import { cn } from '@/lib/utils';
import { chainLabel, SEPOLIA_CHAIN_ID } from '@/lib/chains';

const CHAINS = [{ id: sepolia.id, label: 'Sepolia', testnet: true }] as const;

export function NetworkSwitcher() {
  const chainId = useChainId();
  const { switchChain, isPending } = useSwitchChain();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const active = CHAINS.find((c) => c.id === chainId) ?? {
    id: chainId,
    label: chainLabel(chainId),
    testnet: chainId === SEPOLIA_CHAIN_ID,
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        disabled={isPending}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex h-9 min-w-[7.5rem] items-center gap-2 border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-2.5 text-sm font-medium',
          'hover:border-[var(--color-text-tertiary)] disabled:opacity-50',
        )}
      >
        <img src="/icons/sepolia.svg" alt="" className="h-5 w-5 shrink-0 rounded-full" />
        <span className="truncate">{active.label}</span>
        <ChevronDown className={cn('ml-auto h-4 w-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open ? (
        <ul className="absolute right-0 z-50 mt-1 min-w-full border border-[var(--color-border-light)] bg-[var(--color-bg-white)] py-1 shadow-lg">
          {CHAINS.map((chain) => (
            <li key={chain.id}>
              <button
                type="button"
                className="flex w-full px-3 py-2.5 text-left text-sm hover:bg-[var(--color-bg-light)]"
                onClick={() => {
                  switchChain?.({ chainId: chain.id });
                  setOpen(false);
                }}
              >
                {chain.label}
                <span className="ml-auto text-xs text-[var(--color-text-tertiary)]">Testnet</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
