import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Address, Hex } from 'viem';
import { getAddress, isAddress } from 'viem';
import { useAccount, usePublicClient } from 'wagmi';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  useAirdropIsClaimWindowActive,
  useAirdropIsSignatureClaimed,
  useAirdropIsSignatureValid,
  useAirdropEndTime,
  useAirdropHasClaimStarted,
  useAirdropStartTime,
  useClaim,
  useGetClaimAmount,
} from '@tokenops/sdk/fhe-airdrop/react';
import { CONFIDENTIAL_DECIMALS } from '@/lib/tokenDecimals';
import {
  parseClaimInput,
  pickClaimForRecipient,
  type ClaimPayload,
  type IssuedClaim,
} from '@/lib/claimPayload';
import {
  type CampaignManifest,
  fetchCampaignManifest,
  getCampaignManifest,
  getManifestUrl,
  saveCampaignManifest,
} from '@/lib/claimManifest';
import { parseClaimLinkParams } from '@/lib/claimLinks';
import { listClaimsForRecipient, saveSingleClaim } from '@/lib/claimStorage';
import {
  fetchClaimForRecipient,
  fetchCampaignTokenSymbol,
  resolveCampaignTokenSymbol,
  isSupabaseConfigured,
  listClaimsForRecipientFromDb,
  toIssuedClaim,
  type StoredClaimRow,
} from '@/lib/supabase/claimsRepository';
import { recordClaimActivity } from '@/lib/supabase/activityRepository';
import { waitForConfirmedTransaction } from '@/lib/transactionReceipt';
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { humanizeError } from '@/lib/humanizeError';
import { useAirdropTokenMeta } from '@/hooks/useAirdropTokenMeta';
import { useCampaignTokenSymbol } from '@/hooks/useCampaignTokenSymbol';
import { useDecryptHandle } from '@/hooks/useDecryptHandle';
import { ZamaGate } from '@/components/wizard/ZamaGate';
import { WizardSection } from '@/components/wizard/WizardStepGrid';
import { ClaimCampaignTable } from '@/components/claim/ClaimCampaignTable';
import { ClaimEligibilitySection } from '@/components/claim/ClaimEligibilitySection';
import { listObserverAirdropCampaigns } from '@/lib/supabase/observerRepository';
import { ClaimNotEligibleCard } from '@/components/claim/ClaimNotEligibleCard';
import { Button } from '@/components/ui/Button';
import { DetailCardsPanel } from '@/components/ui/DetailCardsPanel';
import { ClaimLookupSkeleton } from '@/components/ui/Skeleton';
import { ClaimAllocationSummary } from '@/components/claim/ClaimAllocationSummary';
import { AlreadyClaimedAirdropModal } from '@/components/claim/AlreadyClaimedAirdropModal';
import { ClaimModalBackdrop } from '@/components/claim/ClaimModalBackdrop';
import { ClaimActionPanel } from '@/components/claim/ClaimActionPanel';
import { ClaimFlowLayout, ClaimFlowTokenHeader } from '@/components/claim/ClaimFlowLayout';
import { useClaimWindowCountdown } from '@/components/claim/ClaimWindowCountdown';
import { TokenAvatar } from '@/components/tokens/TokenAvatar';
import { shieldedLabel } from '@/lib/tokenLabels';
import { iconSlugFromSymbol } from '@/lib/tokenIcons';

const CONFIDENTIAL_AMOUNT_MASK = '••••••';

type ActiveClaim = {
  airdropAddress: Address;
  claim: IssuedClaim;
  source: 'supabase' | 'campaign' | 'saved' | 'link' | 'manual';
  tokenSymbol?: string;
};

function parseCampaignAddress(raw: string | null | undefined): Address | null {
  const trimmed = raw?.trim();
  return trimmed && isAddress(trimmed) ? getAddress(trimmed) : null;
}

function TokenWithIcon({
  symbol,
  iconSymbol,
  size = 'sm',
}: {
  symbol: string;
  iconSymbol?: string;
  size?: 'sm' | 'md';
}) {
  const slugSource = iconSymbol ?? symbol;
  return (
    <span className="inline-flex items-center gap-2">
      <TokenAvatar
        label={symbol}
        shielded
        iconSlug={iconSlugFromSymbol(slugSource)}
        size={size}
      />
      <span>{symbol}</span>
    </span>
  );
}

function ClaimFlow({
  active,
  campaignTokenSymbol,
  onDismiss,
}: {
  active: ActiveClaim;
  campaignTokenSymbol?: string;
  onDismiss?: () => void;
}) {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const queryClient = useQueryClient();
  const { decrypt } = useDecryptHandle();

  const parsedPayload: ClaimPayload = {
    encryptedInput: active.claim.encryptedInput,
    signature: active.claim.signature,
  };

  const [revealedAmount, setRevealedAmount] = useState<bigint | null>(null);
  const [claimDone, setClaimDone] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isRevealing, setIsRevealing] = useState(false);

  const windowActive = useAirdropIsClaimWindowActive({ address: active.airdropAddress });
  const claimStartTime = useAirdropStartTime({ address: active.airdropAddress });
  const claimEndTime = useAirdropEndTime({ address: active.airdropAddress });
  const claimHasStarted = useAirdropHasClaimStarted({ address: active.airdropAddress });
  const claimWindowLabel = useClaimWindowCountdown({
    startTime: claimStartTime.data,
    endTime: claimEndTime.data,
    windowActive: windowActive.data,
    hasStarted: claimHasStarted.data,
  });
  const sigValid = useAirdropIsSignatureValid({
    address: active.airdropAddress,
    encryptedAmountHandle: parsedPayload.encryptedInput.handle,
    signature: parsedPayload.signature,
    caller: address,
  });
  const alreadyClaimed = useAirdropIsSignatureClaimed({
    address: active.airdropAddress,
    user: address,
    encryptedAmountHandle: parsedPayload.encryptedInput.handle,
  });

  const claim = useClaim({ address: active.airdropAddress });
  const getClaimAmount = useGetClaimAmount({ address: active.airdropAddress });
  const isClaimInFlight = claim.isPending || isConfirming;
  const isClaimedOnChain = alreadyClaimed.data === true || claimDone;
  const { data: campaignTokenFromDb, isLoading: campaignTokenLoading } = useCampaignTokenSymbol(
    active.airdropAddress,
    address,
  );
  const dbOrActiveSymbol =
    active.tokenSymbol ?? campaignTokenSymbol ?? campaignTokenFromDb ?? undefined;
  const {
    label: tokenLabel,
    symbol: resolvedSymbol,
    registryPair,
  } = useAirdropTokenMeta(active.airdropAddress, dbOrActiveSymbol);
  const displayToken = dbOrActiveSymbol ?? resolvedSymbol ?? registryPair?.symbol;
  const displayTokenLabel = registryPair
    ? shieldedLabel(registryPair)
    : (tokenLabel ?? displayToken ?? dbOrActiveSymbol);

  const walletMatches = Boolean(
    address && active.claim.recipient.toLowerCase() === address.toLowerCase(),
  );

  const checkingClaimStatus =
    walletMatches && alreadyClaimed.isLoading && alreadyClaimed.data === undefined;

  const hasRevealedAllocation = revealedAmount != null;

  const canClaim =
    walletMatches &&
    windowActive.data === true &&
    sigValid.data === true &&
    alreadyClaimed.data === false &&
    !isClaimInFlight;

  const onReveal = async () => {
    if (hasRevealedAllocation) return;
    setIsRevealing(true);
    try {
      toast.loading('Granting decrypt access…', { id: 'reveal' });
      const { handle } = await getClaimAmount.mutateAsync(parsedPayload);
      const plain = await decrypt({ handle, contractAddress: active.airdropAddress });
      setRevealedAmount(plain);
      toast.success(
        plain != null
          ? displayTokenLabel
            ? `Your allocation: ${formatBalanceDisplay(plain, CONFIDENTIAL_DECIMALS)} ${displayTokenLabel}`
            : `Your allocation: ${formatBalanceDisplay(plain, CONFIDENTIAL_DECIMALS)} tokens`
          : 'Handle retrieved',
        { id: 'reveal' },
      );
    } catch (e) {
      toast.error(humanizeError(e), { id: 'reveal' });
    } finally {
      setIsRevealing(false);
    }
  };

  const onClaim = async () => {
    if (!address) return;
    try {
      toast.loading('Confirm the claim in your wallet…', { id: 'claim' });
      const hash = await claim.mutateAsync(parsedPayload);
      setIsConfirming(true);
      toast.loading('Waiting for on-chain confirmation…', { id: 'claim' });
      await waitForConfirmedTransaction(publicClient, hash as Hex);
      setClaimDone(true);
      queryClient.invalidateQueries({ queryKey: ['tokenops-sdk', 'fhe-airdrop'] });
      if (isSupabaseConfigured()) {
        try {
          await recordClaimActivity({
            recipient: address,
            claimType: 'airdrop',
            txHash: hash as Hex,
            tokenSymbol: displayToken ?? displayTokenLabel,
            airdropAddress: active.airdropAddress,
            encryptedHandle: parsedPayload.encryptedInput.handle,
          });
        } catch {
          /* history is best-effort */
        }
      }
      toast.success('Tokens claimed to your wallet', { id: 'claim' });
    } catch (e) {
      toast.error(humanizeError(e), { id: 'claim' });
    } finally {
      setIsConfirming(false);
    }
  };

  const timelineSteps = [
    {
      step: 1,
      title: 'Allocation found',
      subtitle: 'Wallet matched',
      done: true,
    },
    {
      step: 2,
      title: 'Reveal amount',
      subtitle: isClaimedOnChain ? 'Not available after claim' : 'Decrypt allocation',
      done: isClaimedOnChain || revealedAmount != null,
      active: !isClaimedOnChain && revealedAmount == null,
    },
    {
      step: 3,
      title: 'Claim',
      subtitle: 'Receive tokens',
      done: claimDone || isClaimedOnChain,
      active: canClaim && !isClaimInFlight && !isClaimedOnChain,
    },
  ];

  const allocationLabel =
    revealedAmount != null ? (
      <span className="text-base font-semibold tabular-nums sm:text-lg">
        {formatBalanceDisplay(revealedAmount, CONFIDENTIAL_DECIMALS)}
        {displayTokenLabel ? ` ${displayTokenLabel}` : ''}
      </span>
    ) : undefined;

  const claimWindowFooter = claimEndTime.data ? (
    <>
      Claim window closes{' '}
      {new Date(claimEndTime.data * 1000).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })}
      {claimWindowLabel !== 'Closed' && claimWindowLabel !== 'Checking…'
        ? ` · ${claimWindowLabel}`
        : ''}
    </>
  ) : null;

  return (
    <>
      {checkingClaimStatus ? <ClaimModalBackdrop /> : null}

      {isClaimedOnChain ? (
        <AlreadyClaimedAirdropModal
          claim={{
            airdropAddress: active.airdropAddress,
            recipient: active.claim.recipient,
            tokenSymbol: displayToken ?? active.tokenSymbol,
            payload: parsedPayload,
          }}
          fromClaimNavigation
          onClose={() => onDismiss?.()}
        />
      ) : null}

      {!isClaimedOnChain && onDismiss ? (
        <div className="claim-flow-shell__toolbar">
          <Button variant="secondary" size="sm" onClick={onDismiss}>
            Choose a different campaign
          </Button>
        </div>
      ) : null}

      {!isClaimedOnChain && !checkingClaimStatus ? (
        <div className="claim-flow-shell">
          <ClaimFlowLayout
            header={
              displayTokenLabel ? (
                <ClaimFlowTokenHeader
                  symbol={displayTokenLabel}
                  iconSymbol={displayToken}
                  subtitle="Confidential airdrop allocation"
                />
              ) : undefined
            }
            steps={timelineSteps}
            summaryTitle="Your allocation"
            summary={
              <ClaimAllocationSummary
                airdropAddress={active.airdropAddress}
                recipient={active.claim.recipient}
                allocationLabel={allocationLabel}
                tokenSymbol={displayTokenLabel ?? displayToken ?? campaignTokenFromDb ?? undefined}
                tokenLoading={campaignTokenLoading}
                claimWindowLabel={claimWindowLabel}
                windowActive={windowActive.data}
                sigValid={sigValid.data}
                alreadyClaimed={alreadyClaimed.data}
                isClaimedOnChain={isClaimedOnChain}
                walletMatches={walletMatches}
                address={address}
              />
            }
            action={
              walletMatches ? (
                <ClaimActionPanel
                  lead={
                    hasRevealedAllocation
                      ? 'Your allocation is decrypted. Claim tokens to this wallet before the window closes.'
                      : 'Decrypt your confidential allocation, then claim tokens to this wallet before the window closes.'
                  }
                  revealedAmount={
                    revealedAmount != null
                      ? formatBalanceDisplay(revealedAmount, CONFIDENTIAL_DECIMALS)
                      : undefined
                  }
                  revealedToken={
                    displayTokenLabel ? (
                      <TokenWithIcon symbol={displayTokenLabel} iconSymbol={displayToken} size="md" />
                    ) : undefined
                  }
                  maskedHint={`${CONFIDENTIAL_AMOUNT_MASK}`}
                  footer={claimWindowFooter}
                >
                  <ZamaGate>
                    {!hasRevealedAllocation ? (
                      <Button
                        variant="secondary"
                        loading={isRevealing}
                        disabled={isRevealing}
                        onClick={() => void onReveal()}
                      >
                        Reveal my allocation
                      </Button>
                    ) : null}
                    <Button
                      loading={isClaimInFlight}
                      disabled={!canClaim || isClaimInFlight || claimDone}
                      onClick={() => void onClaim()}
                    >
                      {claimDone ? 'Claimed ✓' : isClaimInFlight ? 'Confirming…' : 'Claim tokens'}
                    </Button>
                  </ZamaGate>
                </ClaimActionPanel>
              ) : undefined
            }
          />
        </div>
      ) : null}
    </>
  );
}

type AirdropClaimPanelProps = {
  campaignSearch?: string;
  searchNonce?: number;
};

export function AirdropClaimPanel({
  campaignSearch: externalSearch,
  searchNonce = 0,
}: AirdropClaimPanelProps = {}) {
  const { address, isConnected } = useAccount();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const campaignFromUrl = searchParams.get('airdrop');
  const manifestFromUrl = searchParams.get('manifest');

  const [airdropInput, setAirdropInput] = useState(externalSearch ?? campaignFromUrl ?? '');
  /** Campaign used for lookup — set from URL or when user clicks Find my allocation. */
  const [submittedCampaign, setSubmittedCampaign] = useState<Address | null>(() =>
    parseCampaignAddress(campaignFromUrl),
  );
  const [lookupNonce, setLookupNonce] = useState(0);
  const [campaignTokenSymbol, setCampaignTokenSymbol] = useState<string | undefined>();
  const [active, setActive] = useState<ActiveClaim | null>(null);
  const [manifest, setManifest] = useState<CampaignManifest | null>(null);
  const [manifestLoading, setManifestLoading] = useState(false);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [supabaseLoading, setSupabaseLoading] = useState(false);
  const [supabaseRows, setSupabaseRows] = useState<StoredClaimRow[]>([]);
  const [airdropStatsByAddress, setAirdropStatsByAddress] = useState<
    Record<string, { claimedCount: number; recipientCount: number }>
  >({});
  /** Stops auto-fetch from immediately re-opening the same campaign after dismiss. */
  const [lookupDismissed, setLookupDismissed] = useState(false);

  const linkClaim = useMemo(
    () => parseClaimLinkParams(searchParams.get('airdrop'), searchParams.get('payload')),
    [searchParams],
  );

  const savedClaims = useMemo(() => listClaimsForRecipient(address), [address]);

  const loadClaim = useCallback(
    (airdropAddress: Address, claim: IssuedClaim, source: ActiveClaim['source'], tokenSymbol?: string) => {
      saveSingleClaim(airdropAddress, claim);
      if (tokenSymbol) setCampaignTokenSymbol(tokenSymbol);
      setActive({ airdropAddress, claim, source, tokenSymbol });
      setLookupDismissed(false);
      setManifestError(null);
    },
    [],
  );

  const dismissActiveClaim = useCallback(() => {
    setActive(null);
    setLookupDismissed(true);
  }, []);

  useEffect(() => {
    const fromUrl = parseCampaignAddress(campaignFromUrl);
    if (!fromUrl) return;
    setAirdropInput(fromUrl);
    setSubmittedCampaign(fromUrl);
    setLookupDismissed(false);
    setLookupNonce((n) => n + 1);
  }, [campaignFromUrl]);

  useEffect(() => {
    if (externalSearch != null) setAirdropInput(externalSearch);
  }, [externalSearch]);

  const onFindAllocation = useCallback(() => {
    const campaign = parseCampaignAddress(airdropInput);
    if (!campaign) {
      toast.error('Enter a valid campaign address (0x…)');
      return;
    }
    setSubmittedCampaign(campaign);
    setLookupDismissed(false);
    setManifestError(null);
    setCampaignTokenSymbol(undefined);
    setLookupNonce((n) => n + 1);
    const params = new URLSearchParams(searchParams);
    params.set('tab', 'airdrop');
    params.set('airdrop', campaign);
    setSearchParams(params, { replace: true });
  }, [airdropInput, searchParams, setSearchParams]);

  useEffect(() => {
    if (searchNonce < 1) return;
    onFindAllocation();
  }, [searchNonce, onFindAllocation]);

  const loadFromSupabaseRow = useCallback(
    (row: StoredClaimRow, tokenSymbolOverride?: string) => {
      const symbol = tokenSymbolOverride ?? row.tokenSymbol ?? campaignTokenSymbol;
      if (symbol) setCampaignTokenSymbol(symbol);
      const enriched = symbol ? { ...row, tokenSymbol: symbol } : row;
      loadClaim(enriched.airdropAddress, toIssuedClaim(enriched), 'supabase', symbol);
    },
    [loadClaim, campaignTokenSymbol],
  );

  const applyManifest = useCallback(
    (next: CampaignManifest) => {
      saveCampaignManifest(next);
      setManifest(next);
      setAirdropInput(next.airdropAddress);
    },
    [],
  );

  useEffect(() => {
    if (!isSupabaseConfigured() || supabaseRows.length <= 1) {
      setAirdropStatsByAddress({});
      return;
    }

    let cancelled = false;
    void listObserverAirdropCampaigns().then((campaigns) => {
      if (cancelled) return;
      const eligible = new Set(supabaseRows.map((row) => row.airdropAddress.toLowerCase()));
      const next: Record<string, { claimedCount: number; recipientCount: number }> = {};
      for (const campaign of campaigns) {
        const key = campaign.airdropAddress.toLowerCase();
        if (!eligible.has(key)) continue;
        next[key] = {
          claimedCount: campaign.claimedCount,
          recipientCount: campaign.recipientCount,
        };
      }
      setAirdropStatsByAddress(next);
    });

    return () => {
      cancelled = true;
    };
  }, [supabaseRows]);

  useEffect(() => {
    if (!isSupabaseConfigured() || !submittedCampaign) {
      setCampaignTokenSymbol(undefined);
      return;
    }
    let cancelled = false;
    void fetchCampaignTokenSymbol(submittedCampaign).then((sym) => {
      if (!cancelled && sym) setCampaignTokenSymbol(sym);
    });
    return () => {
      cancelled = true;
    };
  }, [submittedCampaign, lookupNonce]);

  useEffect(() => {
    if (!isSupabaseConfigured() || !address || active || lookupDismissed) return;

    let cancelled = false;

    void (async () => {
      setSupabaseLoading(true);
      setManifestError(null);
      try {
        if (submittedCampaign) {
          const campaignToken = address
            ? await resolveCampaignTokenSymbol(submittedCampaign, address)
            : await fetchCampaignTokenSymbol(submittedCampaign);
          if (!cancelled && campaignToken) setCampaignTokenSymbol(campaignToken);

          const row = await fetchClaimForRecipient(submittedCampaign, address);
          const rows = await listClaimsForRecipientFromDb(address);
          if (cancelled) return;
          const tokenSymbol =
            row?.tokenSymbol ??
            rows.find(
              (r) => r.airdropAddress.toLowerCase() === submittedCampaign.toLowerCase(),
            )?.tokenSymbol ??
            campaignToken ??
            undefined;
          if (tokenSymbol) setCampaignTokenSymbol(tokenSymbol);
          if (row) {
            loadFromSupabaseRow(row, tokenSymbol);
            return;
          }

          const savedForCampaign = listClaimsForRecipient(address).find(
            (r) => r.airdropAddress.toLowerCase() === submittedCampaign.toLowerCase(),
          );
          if (savedForCampaign) {
            loadClaim(
              submittedCampaign,
              savedForCampaign,
              'saved',
              tokenSymbol ?? campaignToken ?? undefined,
            );
            return;
          }

          setSupabaseRows(rows);
          setManifestError('No encrypted allocation for your wallet in this campaign.');
        } else {
          const rows = await listClaimsForRecipientFromDb(address);
          if (cancelled) return;
          setSupabaseRows(rows);
          if (rows.length === 1) {
            loadFromSupabaseRow(rows[0]!, rows[0]!.tokenSymbol);
          }
        }
      } catch {
        if (!cancelled) {
          setManifestError('Could not load your allocation. Please try again.');
        }
      } finally {
        if (!cancelled) setSupabaseLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [address, submittedCampaign, lookupNonce, active, lookupDismissed, loadFromSupabaseRow]);

  useEffect(() => {
    if (!submittedCampaign) {
      setManifest(null);
      return;
    }
    if (active || lookupDismissed) return;
    if (isSupabaseConfigured() && address) return;

    let cancelled = false;

    void (async () => {
      setManifestLoading(true);
      setManifestError(null);

      const remoteUrl = manifestFromUrl ?? getManifestUrl(submittedCampaign);
      if (remoteUrl) {
        try {
          const fetched = await fetchCampaignManifest(remoteUrl);
          if (!cancelled && fetched) {
            applyManifest(fetched);
            setManifestLoading(false);
            return;
          }
        } catch {
          if (!cancelled) {
            setManifestError('Could not load campaign data from the manifest URL.');
          }
        }
      }

      const local = getCampaignManifest(submittedCampaign);
      if (!cancelled) {
        if (local) {
          setManifest(local);
        } else if (!remoteUrl) {
          setManifest(null);
        }
        setManifestLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [submittedCampaign, lookupNonce, manifestFromUrl, applyManifest, active, lookupDismissed]);

  useEffect(() => {
    if (active || lookupDismissed || !manifest || !address) return;
    const claim = pickClaimForRecipient(manifest.claims, address);
    if (!claim) {
      setManifestError('No allocation for your wallet in this campaign.');
      return;
    }
    if (claim.recipient.toLowerCase() !== address.toLowerCase()) return;
    loadClaim(manifest.airdropAddress, claim, 'campaign', manifest.token ?? campaignTokenSymbol);
  }, [active, lookupDismissed, manifest, address, loadClaim, campaignTokenSymbol]);

  useEffect(() => {
    if (!linkClaim?.airdropAddress || !linkClaim.payload || active || lookupDismissed) return;
    if (address) {
      loadClaim(
        linkClaim.airdropAddress,
        {
          recipient: address,
          amount: '—',
          encryptedInput: linkClaim.payload.encryptedInput,
          signature: linkClaim.payload.signature,
        },
        'link',
      );
    }
  }, [linkClaim, address, loadClaim, active, lookupDismissed]);

  useEffect(() => {
    if (active || lookupDismissed || !address || savedClaims.length !== 1 || submittedCampaign) return;
    const record = savedClaims[0]!;
    loadClaim(record.airdropAddress, record, 'saved');
  }, [active, lookupDismissed, address, savedClaims, loadClaim, submittedCampaign]);

  const onManifestFile = async (file: File) => {
    setManifestError(null);
    try {
      const text = await file.text();
      const parsed = parseClaimInput(text);
      if (!parsed?.claims.length) {
        setManifestError('Invalid campaign file.');
        return;
      }
      const airdrop = submittedCampaign ?? parseCampaignAddress(airdropInput) ?? parsed.airdropAddress;
      if (!airdrop) {
        setManifestError('Set the campaign address, or use a manifest that includes airdropAddress.');
        return;
      }
      applyManifest({
        version: 1,
        airdropAddress: airdrop,
        claims: parsed.claims,
        publishedAt: Date.now(),
      });
      toast.success('Campaign loaded — checking your wallet…');
    } catch {
      setManifestError('Could not read that file.');
    }
  };

  const waitingForWallet = Boolean(manifest && !active && isConnected && manifestLoading === false);
  const draftCampaign = parseCampaignAddress(airdropInput);

  const showAirdropCampaignIneligible =
    !active &&
    isConnected &&
    Boolean(address) &&
    Boolean(submittedCampaign) &&
    Boolean(manifestError) &&
    !supabaseLoading &&
    (isSupabaseConfigured() ? true : !manifestLoading);

  const showAirdropWalletIneligible =
    !active &&
    isConnected &&
    Boolean(address) &&
    isSupabaseConfigured() &&
    !supabaseLoading &&
    !submittedCampaign &&
    supabaseRows.length === 0 &&
    !manifestError &&
    !lookupDismissed;

  return (
    <>
          {!active && airdropInput.trim() && !draftCampaign ? (
            <p className="claim-hub-inline-hint text-[var(--color-error)]">
              Enter a full Ethereum address (42 characters starting with 0x).
            </p>
          ) : null}

          {!active && submittedCampaign && !isConnected ? (
            <p className="claim-hub-inline-hint text-[var(--color-text-tertiary)]">
              Connect the recipient wallet to load your allocation for this campaign.
            </p>
          ) : null}

          {!active && isSupabaseConfigured() && submittedCampaign && address && supabaseLoading ? (
            <ClaimLookupSkeleton />
          ) : null}

          {!active && !isSupabaseConfigured() && submittedCampaign ? (
            <div className="claim-hub-manifest-fallback">
              {manifestLoading ? (
                <ClaimLookupSkeleton />
              ) : manifest ? (
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Campaign file loaded · {manifest.claims.length} allocations
                  {manifest.token ? ` · ${manifest.token}` : ''}
                </p>
              ) : (
                <>
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    No online registry — upload the campaign manifest (.json) your admin shared.
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void onManifestFile(file);
                    }}
                  />
                  <Button
                    className="mt-3"
                    variant="secondary"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Upload campaign manifest
                  </Button>
                </>
              )}
            </div>
          ) : null}

          {!active && isSupabaseConfigured() && address && !supabaseLoading && supabaseRows.length > 1 ? (
            <ClaimEligibilitySection
              title="Your airdrops"
              description="Select an airdrop you are eligible for to claim."
            >
              <ClaimCampaignTable
                variant="airdrop"
                rows={supabaseRows.map((row) => {
                  const stats = airdropStatsByAddress[row.airdropAddress.toLowerCase()];
                  return {
                    id: `${row.airdropAddress}-${row.payload.encryptedInput.handle}`,
                    campaignId: row.airdropAddress,
                    tokenSymbol: row.tokenSymbol,
                    claimedCount: stats?.claimedCount,
                    recipientCount: stats?.recipientCount,
                    onSelect: () => loadFromSupabaseRow(row),
                  };
                })}
              />
            </ClaimEligibilitySection>
          ) : null}

          {!active && !isSupabaseConfigured() && waitingForWallet && !manifestError && submittedCampaign ? (
            <p className="text-sm text-[var(--color-text-tertiary)]">
              Connect the wallet that was allocated tokens to continue.
            </p>
          ) : null}

          {lookupDismissed && !active && submittedCampaign ? (
            <WizardSection title="Campaign">
              <DetailCardsPanel
                items={[
                  {
                    id: 'campaign',
                    label: 'Campaign',
                    value: submittedCampaign,
                    mono: true,
                  },
                ]}
              />
              <div className="mt-4 flex flex-wrap gap-3">
                <Button size="sm" onClick={() => setLookupDismissed(false)}>
                  Open this campaign
                </Button>
                {supabaseRows.length > 1 ? (
                  <p className="self-center text-xs text-[var(--color-text-tertiary)]">
                    Or pick another campaign below.
                  </p>
                ) : null}
              </div>
            </WizardSection>
          ) : null}

          {active ? (
            <ClaimFlow
              active={active}
              campaignTokenSymbol={campaignTokenSymbol ?? active.tokenSymbol}
              onDismiss={dismissActiveClaim}
            />
          ) : showAirdropCampaignIneligible && address ? (
            <ClaimNotEligibleCard
              variant="airdrop-campaign"
              walletAddress={address}
              campaignId={submittedCampaign ?? undefined}
              tokenSymbol={campaignTokenSymbol}
              detail={manifestError ?? undefined}
            />
          ) : showAirdropWalletIneligible && address ? (
            <ClaimNotEligibleCard variant="airdrop-empty" walletAddress={address} />
          ) : null}

    </>
  );
}
