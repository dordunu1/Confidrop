import { getAddress, isAddress, type Address } from 'viem';
import type { IssuedClaim } from './claimPayload';
import { parseClaimInput } from './claimPayload';

export type CampaignManifest = {
  version: 1;
  airdropAddress: Address;
  token?: string;
  claims: IssuedClaim[];
  publishedAt: number;
};

const MANIFEST_KEY_PREFIX = 'confidrop-manifest-v1:';
const MANIFEST_URL_KEY_PREFIX = 'confidrop-manifest-url-v1:';

function manifestStorageKey(airdrop: Address): string {
  return `${MANIFEST_KEY_PREFIX}${airdrop.toLowerCase()}`;
}

function manifestUrlKey(airdrop: Address): string {
  return `${MANIFEST_URL_KEY_PREFIX}${airdrop.toLowerCase()}`;
}

export function buildCampaignManifest(
  airdropAddress: Address,
  claims: IssuedClaim[],
  token?: string,
): CampaignManifest {
  return {
    version: 1,
    airdropAddress,
    token,
    claims,
    publishedAt: Date.now(),
  };
}

export function saveCampaignManifest(manifest: CampaignManifest): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(manifestStorageKey(manifest.airdropAddress), JSON.stringify(manifest));
}

export function getCampaignManifest(airdropAddress: Address): CampaignManifest | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(manifestStorageKey(airdropAddress));
    if (!raw) return null;
    return parseManifestJson(raw);
  } catch {
    return null;
  }
}

export function saveManifestUrl(airdropAddress: Address, url: string): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(manifestUrlKey(airdropAddress), url);
}

export function getManifestUrl(airdropAddress: Address): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(manifestUrlKey(airdropAddress));
}

export function parseManifestJson(raw: string): CampaignManifest | null {
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const bundle = parseClaimInput(raw);
    if (!bundle?.claims.length) return null;

    const airdropRaw = data.airdropAddress ?? data.airdrop;
    if (typeof airdropRaw !== 'string' || !isAddress(airdropRaw)) return null;

    return {
      version: 1,
      airdropAddress: getAddress(airdropRaw),
      token: typeof data.token === 'string' ? data.token : undefined,
      claims: bundle.claims,
      publishedAt: typeof data.publishedAt === 'number' ? data.publishedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export async function fetchCampaignManifest(url: string): Promise<CampaignManifest | null> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) return null;
  const text = await res.text();
  return parseManifestJson(text);
}

/** Short recipient URL — one link for the whole campaign. */
export function buildCampaignClaimUrl(
  airdropAddress: Address,
  manifestUrl?: string,
  origin = typeof window !== 'undefined' ? window.location.origin : '',
): string {
  const url = new URL('/claim', origin);
  url.searchParams.set('airdrop', airdropAddress);
  if (manifestUrl?.trim()) {
    url.searchParams.set('manifest', manifestUrl.trim());
  }
  return url.toString();
}

export function downloadCampaignManifest(manifest: CampaignManifest): void {
  const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = `confidrop-campaign-${manifest.airdropAddress.slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(href);
}
