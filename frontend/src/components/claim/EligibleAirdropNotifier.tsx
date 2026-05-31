import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { getAddress, isAddress } from 'viem';
import { useAccount, useChainId } from 'wagmi';
import { EligibleAirdropModal } from '@/components/claim/EligibleAirdropModal';
import { NotEligibleAirdropModal } from '@/components/claim/NotEligibleAirdropModal';
import { SEPOLIA_CHAIN_ID } from '@/lib/chains';
import {
  isEligibleModalDismissed,
  isIneligibleModalDismissed,
} from '@/lib/eligibleAirdropHint';
import { parseClaimLinkParams } from '@/lib/claimLinks';
import { resolveCampaignClaimForWallet } from '@/lib/resolveCampaignClaim';
import {
  isSupabaseConfigured,
  listClaimsForRecipientFromDb,
  type StoredClaimRow,
} from '@/lib/supabase/claimsRepository';
import { useAppRole } from '@/providers/AppRoleProvider';

function parseCampaignAddress(raw: string | null): `0x${string}` | null {
  const trimmed = raw?.trim();
  if (!trimmed || !isAddress(trimmed)) return null;
  return getAddress(trimmed);
}

function shouldSkipDiscoveryOnClaimPage(pathname: string, rows: StoredClaimRow[]): boolean {
  return pathname === '/claim' && rows.length === 1;
}

type LinkModalState =
  | { kind: 'eligible'; claim: StoredClaimRow }
  | { kind: 'ineligible'; tokenSymbol?: string }
  | null;

function canShowEligibilityModals(
  isConnected: boolean,
  address: `0x${string}` | undefined,
  role: string | null,
  showRolePicker: boolean,
  chainId: number,
): address is `0x${string}` {
  return (
    isConnected &&
    Boolean(address) &&
    role === 'recipient' &&
    !showRolePicker &&
    chainId === SEPOLIA_CHAIN_ID &&
    isSupabaseConfigured()
  );
}

export function EligibleAirdropNotifier() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { role, showRolePicker } = useAppRole();

  const [rows, setRows] = useState<StoredClaimRow[]>([]);
  const [linkModal, setLinkModal] = useState<LinkModalState>(null);
  const [discoveryOpen, setDiscoveryOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [paused, setPaused] = useState(false);

  const airdropParam = searchParams.get('airdrop');
  const payloadParam = searchParams.get('payload');
  const campaignAddress = useMemo(() => parseCampaignAddress(airdropParam), [airdropParam]);
  const linkClaimParams = useMemo(
    () => parseClaimLinkParams(airdropParam, payloadParam),
    [airdropParam, payloadParam],
  );

  const eligibleRows = useMemo(() => {
    if (!address) return [];
    return rows.filter((row) => !isEligibleModalDismissed(address, row.airdropAddress));
  }, [rows, address]);

  const discoveryClaim = discoveryOpen ? eligibleRows[activeIndex] : undefined;

  const refreshClaims = useCallback(async () => {
    if (!address || !isSupabaseConfigured()) {
      setRows([]);
      return;
    }
    setLoading(true);
    try {
      const next = await listClaimsForRecipientFromDb(address);
      setRows(next);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    void refreshClaims();
  }, [refreshClaims]);

  useEffect(() => {
    setPaused(false);
    setActiveIndex(0);
    setLinkModal(null);
  }, [address, campaignAddress, payloadParam]);

  useEffect(() => {
    if (!canShowEligibilityModals(isConnected, address, role, showRolePicker, chainId)) {
      setLinkModal(null);
      return;
    }
    if (!campaignAddress) return;

    let cancelled = false;

    void (async () => {
      try {
        const { claim, tokenSymbol } = await resolveCampaignClaimForWallet(
          campaignAddress,
          address,
          linkClaimParams?.payload,
        );

        if (cancelled) return;

        if (claim) {
          if (isEligibleModalDismissed(address, campaignAddress)) {
            setLinkModal(null);
            return;
          }
          setLinkModal({ kind: 'eligible', claim });
          return;
        }

        if (isIneligibleModalDismissed(address, campaignAddress)) {
          setLinkModal(null);
          return;
        }
        setLinkModal({ kind: 'ineligible', tokenSymbol });
      } catch {
        if (cancelled) return;
        if (isIneligibleModalDismissed(address, campaignAddress)) {
          setLinkModal(null);
          return;
        }
        setLinkModal({ kind: 'ineligible' });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isConnected,
    address,
    role,
    showRolePicker,
    chainId,
    campaignAddress,
    linkClaimParams?.payload,
  ]);

  useEffect(() => {
    if (!canShowEligibilityModals(isConnected, address, role, showRolePicker, chainId)) {
      setDiscoveryOpen(false);
      return;
    }
    if (campaignAddress) {
      setDiscoveryOpen(false);
      return;
    }

    if (paused || loading) {
      setDiscoveryOpen(false);
      return;
    }

    if (eligibleRows.length === 0) {
      setDiscoveryOpen(false);
      setActiveIndex(0);
      return;
    }

    if (shouldSkipDiscoveryOnClaimPage(location.pathname, eligibleRows)) {
      setDiscoveryOpen(false);
      return;
    }

    setActiveIndex((index) => Math.min(index, eligibleRows.length - 1));
    setDiscoveryOpen(true);
  }, [
    isConnected,
    address,
    role,
    showRolePicker,
    chainId,
    campaignAddress,
    paused,
    loading,
    eligibleRows,
    location.pathname,
  ]);

  const handleDiscoveryClose = () => {
    setDiscoveryOpen(false);
    setPaused(true);
  };

  const handleDiscoverySkip = () => {
    setDiscoveryOpen(false);
    setActiveIndex(0);
  };

  const handleLinkClose = () => {
    setLinkModal(null);
  };

  if (linkModal?.kind === 'eligible' && address) {
    return (
      <EligibleAirdropModal
        claim={linkModal.claim}
        onClose={handleLinkClose}
        onSkip={handleLinkClose}
      />
    );
  }

  if (linkModal?.kind === 'ineligible' && address && campaignAddress) {
    return (
      <NotEligibleAirdropModal
        airdropAddress={campaignAddress}
        tokenSymbol={linkModal.tokenSymbol}
        walletAddress={address}
        onClose={handleLinkClose}
      />
    );
  }

  if (!discoveryOpen || !discoveryClaim) return null;

  return (
    <EligibleAirdropModal
      claim={discoveryClaim}
      onClose={handleDiscoveryClose}
      onSkip={handleDiscoverySkip}
    />
  );
}
