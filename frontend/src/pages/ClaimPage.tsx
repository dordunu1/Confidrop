import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Address, Hex } from 'viem';
import { getAddress, isAddress } from 'viem';
import { useAccount } from 'wagmi';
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
import { listClaimsForRecipient, saveSingleClaim, type SavedClaimRecord } from '@/lib/claimStorage';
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
import { formatBalanceDisplay } from '@/lib/formatBalance';
import { humanizeError } from '@/lib/humanizeError';
import { shortenAddress } from '@/lib/utils';
import { useAirdropTokenMeta } from '@/hooks/useAirdropTokenMeta';
import { useCampaignTokenSymbol } from '@/hooks/useCampaignTokenSymbol';
import { useDecryptHandle } from '@/hooks/useDecryptHandle';
import { ZamaGate } from '@/components/wizard/ZamaGate';
import { WizardSection } from '@/components/wizard/WizardStepGrid';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StepCard } from '@/components/ui/StepCard';
import { DetailCardsPanel } from '@/components/ui/DetailCardsPanel';
import { ClaimLookupSkeleton } from '@/components/ui/Skeleton';
import { ClaimAllocationSummary } from '@/components/claim/ClaimAllocationSummary';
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

/** DB `token_symbol` → local icon under `public/icons/` (no icons stored in Supabase). */
function CampaignTokenFromDb({ tokenSymbol }: { tokenSymbol: string }) {
  return (
    <div className="mt-4 flex items-center gap-3 border border-[var(--color-border-light)] bg-[var(--color-surface)] px-4 py-3">
      <TokenAvatar
        label={tokenSymbol}
        shielded
        iconSlug={iconSlugFromSymbol(tokenSymbol)}
        size="sm"
      />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[var(--color-text-primary)]">{tokenSymbol}</p>
        <p className="text-xs text-[var(--color-text-tertiary)]">Confidential token for this campaign</p>
      </div>
    </div>
  );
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

function ClaimTokenHighlight({
  symbol,
  subtitle,
  iconSymbol,
}: {
  symbol: string;
  subtitle: string;
  iconSymbol?: string;
}) {
  const slugSource = iconSymbol ?? symbol;
  return (
    <div className="flex items-center gap-3 border border-[var(--color-border-light)] bg-[var(--color-surface)] px-4 py-3">
      <TokenAvatar
        label={symbol}
        shielded
        iconSlug={iconSlugFromSymbol(slugSource)}
        size="md"
      />
      <div className="min-w-0">
        <p className="text-lg font-semibold text-[var(--color-text-primary)]">{symbol}</p>
        <p className="text-xs text-[var(--color-text-tertiary)]">{subtitle}</p>
      </div>
    </div>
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
  const queryClient = useQueryClient();
  const { decrypt } = useDecryptHandle();

  const parsedPayload: ClaimPayload = {
    encryptedInput: active.claim.encryptedInput,
    signature: active.claim.signature,
  };

  const [revealedAmount, setRevealedAmount] = useState<bigint | null>(null);
  const [claimDone, setClaimDone] = useState(false);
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

  const canClaim =
    walletMatches &&
    windowActive.data === true &&
    sigValid.data === true &&
    alreadyClaimed.data === false;

  const onReveal = async () => {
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
      toast.loading('Claiming…', { id: 'claim' });
      const hash = await claim.mutateAsync(parsedPayload);
      setClaimDone(true);
      queryClient.invalidateQueries({ queryKey: ['tokenops-sdk', 'fhe-airdrop'] });
      if (isSupabaseConfigured() && hash) {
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
    }
  };

  const isClaimedOnChain = alreadyClaimed.data === true || claimDone;

  const tokenDetailValue = displayTokenLabel ? (
    <TokenWithIcon symbol={displayTokenLabel} iconSymbol={displayToken ?? displayTokenLabel} />
  ) : null;

  return (
    <>
      {isClaimedOnChain ? (
        <div className="mt-6 space-y-4">
          {displayToken ? (
            <ClaimTokenHighlight
              symbol={displayToken}
              subtitle="Already claimed with this wallet"
            />
          ) : null}
          <DetailCardsPanel
            items={[
              {
                id: 'campaign',
                label: 'Campaign',
                value: active.airdropAddress,
                mono: true,
              },
              ...(tokenDetailValue
                ? [
                    {
                      id: 'token',
                      label: 'Claimed token',
                      value: tokenDetailValue,
                    },
                  ]
                : [
                    {
                      id: 'status',
                      label: 'Status',
                      value: 'Already claimed with this wallet',
                    },
                  ]),
            ]}
          />
        </div>
      ) : null}

      {onDismiss ? (
        <Button className="mt-4" variant="secondary" size="sm" onClick={onDismiss}>
          Choose a different campaign
        </Button>
      ) : null}

      {!isClaimedOnChain && displayTokenLabel ? (
        <div className="mt-6">
          <ClaimTokenHighlight
            symbol={displayTokenLabel}
            iconSymbol={displayToken}
            subtitle="Confidential airdrop allocation"
          />
        </div>
      ) : null}

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <StepCard step={1} title="Allocation found" subtitle="Wallet matched" done />
        <StepCard
          step={2}
          title="Reveal amount"
          subtitle={isClaimedOnChain ? 'Not available after claim' : 'Decrypt allocation'}
          done={isClaimedOnChain || revealedAmount != null}
          active={!isClaimedOnChain && revealedAmount == null}
        />
        <StepCard
          step={3}
          title="Claim"
          subtitle="Receive tokens"
          done={claimDone || isClaimedOnChain}
          active={canClaim && !claimDone && !isClaimedOnChain}
        />
      </div>

      <WizardSection title="Your allocation">
        <ClaimAllocationSummary
          airdropAddress={active.airdropAddress}
          recipient={active.claim.recipient}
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
      </WizardSection>

      {walletMatches && !isClaimedOnChain ? (
        <section className="hero-gradient mt-6 p-6 sm:p-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-secondary)]">
            Reveal & claim
          </p>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Decrypt your confidential allocation, then claim tokens to this wallet before the window
            closes.
          </p>
          <ZamaGate>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                variant="secondary"
                loading={isRevealing}
                disabled={isRevealing}
                onClick={() => void onReveal()}
              >
                Reveal my allocation
              </Button>
              <Button
                loading={claim.isPending}
                disabled={!canClaim || claimDone}
                onClick={() => void onClaim()}
              >
                {claimDone ? 'Claimed ✓' : 'Claim tokens'}
              </Button>
            </div>
            {revealedAmount != null ? (
              <div className="mt-8 flex flex-wrap items-end gap-x-4 gap-y-3">
                <p className="text-4xl font-semibold tabular-nums tracking-tight text-[var(--color-text-primary)] sm:text-5xl">
                  {formatBalanceDisplay(revealedAmount, CONFIDENTIAL_DECIMALS)}
                </p>
                {displayTokenLabel ? (
                  <div className="pb-1 text-lg font-semibold sm:text-xl">
                    <TokenWithIcon symbol={displayTokenLabel} iconSymbol={displayToken} size="md" />
                  </div>
                ) : (
                  <span className="pb-1 text-lg text-[var(--color-text-secondary)]">tokens</span>
                )}
              </div>
            ) : (
              <p className="mt-4 text-sm text-[var(--color-text-secondary)]">
                Allocation stays encrypted ({CONFIDENTIAL_AMOUNT_MASK}) until you reveal.
              </p>
            )}
            {claimEndTime.data ? (
              <p className="mt-4 text-xs text-[var(--color-text-tertiary)]">
                Claim window closes{' '}
                {new Date(claimEndTime.data * 1000).toLocaleString(undefined, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
                {claimWindowLabel !== 'Closed' && claimWindowLabel !== 'Checking…'
                  ? ` · ${claimWindowLabel}`
                  : ''}
              </p>
            ) : null}
          </ZamaGate>
        </section>
      ) : null}
    </>
  );
}

function CampaignClaimCard({
  row,
  onSelect,
}: {
  row: StoredClaimRow;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className="flex w-full items-start gap-3 border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-4 py-3 text-left transition-colors hover:border-[var(--color-primary)]"
      onClick={onSelect}
    >
      {row.tokenSymbol ? (
        <TokenAvatar
          label={row.tokenSymbol}
          shielded
          iconSlug={iconSlugFromSymbol(row.tokenSymbol)}
          size="sm"
        />
      ) : null}
      <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold text-[var(--color-text-primary)]">
        Campaign {shortenAddress(row.airdropAddress, 8, 6)}
        {row.tokenSymbol ? ` · ${row.tokenSymbol}` : ''}
      </p>
      <p className="mt-1 text-xs text-[var(--color-text-tertiary)]">
        Encrypted allocation ready — reveal after opening
      </p>
      </div>
    </button>
  );
}

function PendingClaimCard({
  record,
  onSelect,
}: {
  record: SavedClaimRecord;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className="w-full border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-4 py-3 text-left transition-colors hover:border-[var(--color-primary)]"
      onClick={onSelect}
    >
      <p className="text-sm font-semibold text-[var(--color-text-primary)]">
        Campaign {shortenAddress(record.airdropAddress, 8, 6)}
      </p>
      <p className="mt-1 text-xs text-[var(--color-text-tertiary)]">
        Allocation {record.amount} · saved {new Date(record.savedAt).toLocaleDateString()}
      </p>
    </button>
  );
}

export function AirdropClaimPanel() {
  const { address, isConnected } = useAccount();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const campaignFromUrl = searchParams.get('airdrop');
  const manifestFromUrl = searchParams.get('manifest');

  const [airdropInput, setAirdropInput] = useState(campaignFromUrl ?? '');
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

  return (
    <>
          {!active ? (
            <WizardSection
              title="Find your allocation"
              description={
                isSupabaseConfigured()
                  ? 'Paste the campaign ID (contract address), connect your wallet, then click Find my allocation to check eligibility.'
                  : 'Paste the campaign ID, click Find my allocation, then connect your wallet or upload the campaign manifest file.'
              }
            >
              <Input
                label="Campaign address"
                placeholder="0x…"
                value={airdropInput}
                onChange={(e) => {
                  const value = e.target.value;
                  setAirdropInput(value);
                  setManifestError(null);
                  const draft = parseCampaignAddress(value);
                  if (submittedCampaign && draft !== submittedCampaign) {
                    setSubmittedCampaign(null);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onFindAllocation();
                }}
                hint="The 0x address from your admin—the same ID used in /claim?airdrop=0x… links."
              />
              {airdropInput.trim() && !draftCampaign ? (
                <p className="mt-2 text-xs text-[var(--color-error)]">
                  Enter a full Ethereum address (42 characters starting with 0x).
                </p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button disabled={!draftCampaign} onClick={onFindAllocation}>
                  Find my allocation
                </Button>
              </div>
              {campaignTokenSymbol ? (
                <CampaignTokenFromDb tokenSymbol={campaignTokenSymbol} />
              ) : null}

              {submittedCampaign && !isConnected ? (
                <p className="mt-3 text-sm text-[var(--color-text-tertiary)]">
                  Connect the recipient wallet to load your allocation for this campaign.
                </p>
              ) : null}

              {isSupabaseConfigured() && submittedCampaign && address && supabaseLoading ? (
                <div className="mt-4">
                  <ClaimLookupSkeleton />
                </div>
              ) : null}

              {submittedCampaign &&
              manifestError &&
              !supabaseLoading &&
              (isSupabaseConfigured() ? Boolean(address) : true) ? (
                <div className="mt-4 border border-[var(--color-border-light)] bg-[var(--color-surface)] p-4">
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                    No allocation found
                  </p>
                  <p className="mt-1 text-sm text-[var(--color-error)]">{manifestError}</p>
                </div>
              ) : null}

              {!isSupabaseConfigured() && submittedCampaign ? (
                <div className="mt-6 border-t border-[var(--color-border-light)] pt-5">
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
            </WizardSection>
          ) : null}

          {!active && isSupabaseConfigured() && address && !supabaseLoading && supabaseRows.length > 1 ? (
            <WizardSection
              title="Your campaigns"
              description="Select a campaign to claim. Amounts stay encrypted until you reveal."
            >
              <div className="space-y-2">
                {supabaseRows.map((row) => (
                  <CampaignClaimCard
                    key={`${row.airdropAddress}-${row.payload.encryptedInput.handle}`}
                    row={row}
                    onSelect={() => loadFromSupabaseRow(row)}
                  />
                ))}
              </div>
            </WizardSection>
          ) : null}

          {!active && !isSupabaseConfigured() && waitingForWallet && !manifestError && submittedCampaign ? (
            <p className="text-sm text-[var(--color-text-tertiary)]">
              Connect the wallet that was allocated tokens to continue.
            </p>
          ) : null}

          {!active && savedClaims.length > 0 && !submittedCampaign ? (
            <WizardSection title="Saved claims in this browser">
              <div className="space-y-2">
                {savedClaims.map((record) => (
                  <PendingClaimCard
                    key={`${record.airdropAddress}-${record.encryptedInput.handle}`}
                    record={record}
                    onSelect={() => loadClaim(record.airdropAddress, record, 'saved')}
                  />
                ))}
              </div>
            </WizardSection>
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
          ) : (
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              <StepCard
                step={1}
                title="Connect wallet"
                subtitle="Match allocation"
                active={!isConnected}
                done={Boolean(active) || (Boolean(submittedCampaign) && Boolean(address))}
              />
              <StepCard step={2} title="Reveal amount" subtitle="Optional decrypt" />
              <StepCard step={3} title="Claim" subtitle="Receive tokens" />
            </div>
          )}

    </>
  );
}
