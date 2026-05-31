import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { GiftIcon, TimeScheduleIcon } from '@hugeicons/core-free-icons';
import { cn } from '@/lib/utils';
import { FLOW_PAGE_CLASS } from '@/lib/pageLayout';
import { WalletGate } from '@/components/wizard/WalletGate';
import { SepoliaGate } from '@/components/wizard/SepoliaGate';
import { VestingClaimPanel } from '@/components/claim/VestingClaimPanel';
import { AirdropClaimPanel } from './ClaimPage';

type ClaimTab = 'airdrop' | 'vesting';

function ClaimTypeCard({
  active,
  icon: Icon,
  title,
  description,
  onClick,
}: {
  active: boolean;
  icon: typeof GiftIcon;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'landing-feature-card w-full text-left transition-all duration-200',
        active
          ? 'claim-tab-card--active'
          : 'border-[var(--color-border-light)] opacity-75 hover:opacity-100 hover:!border-[var(--color-primary)]/35',
      )}
    >
      <HugeiconsIcon icon={Icon} size={32} className="text-[var(--color-primary)]" />
      <h2 className="mt-4 text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">{description}</p>
    </button>
  );
}

export function ClaimHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = searchParams.get('tab');
  const initialTab: ClaimTab = tabFromUrl === 'vesting' ? 'vesting' : 'airdrop';
  const [tab, setTab] = useState<ClaimTab>(initialTab);

  useEffect(() => {
    const t = searchParams.get('tab');
    setTab(t === 'vesting' ? 'vesting' : 'airdrop');
  }, [searchParams]);

  useEffect(() => {
    if (searchParams.get('tab')) return;
    const params = new URLSearchParams(searchParams);
    params.set('tab', 'airdrop');
    setSearchParams(params, { replace: true });
  }, [searchParams, setSearchParams]);

  const selectTab = (next: ClaimTab) => {
    setTab(next);
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    if (next === 'vesting') {
      params.delete('airdrop');
      params.delete('manifest');
      params.delete('payload');
    }
    setSearchParams(params, { replace: true });
  };

  return (
    <div className={FLOW_PAGE_CLASS}>
      <section className="hero-gradient p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
          Recipients
        </p>
        <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Claim confidential tokens</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Connect the wallet that received an allocation. We look up your airdrop campaigns and vesting
          schedules automatically when the registry is enabled.
        </p>
      </section>

      <div className="mt-8 grid gap-4 sm:grid-cols-2" role="tablist" aria-label="Claim type">
        <ClaimTypeCard
          active={tab === 'airdrop'}
          icon={GiftIcon}
          title="Airdrop claim"
          description="EIP-712 gated campaigns — find your allocation and claim in one flow."
          onClick={() => selectTab('airdrop')}
        />
        <ClaimTypeCard
          active={tab === 'vesting'}
          icon={TimeScheduleIcon}
          title="Vesting claim"
          description="Linear unlock schedules — claim vested tokens as they become available."
          onClick={() => selectTab('vesting')}
        />
      </div>

      <WalletGate>
        <SepoliaGate>
          <div className="mt-8">
            {tab === 'airdrop' ? <AirdropClaimPanel /> : <VestingClaimPanel />}
          </div>
        </SepoliaGate>
      </WalletGate>
    </div>
  );
}
