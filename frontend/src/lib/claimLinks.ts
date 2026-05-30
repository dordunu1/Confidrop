import type { Address } from 'viem';
import type { ClaimPayload, IssuedClaim } from './claimPayload';

type LinkPayload = ClaimPayload;

function toBase64Url(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
  const binary = atob(padded + pad);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Per-recipient deep link (legacy). Prefer campaign URL + manifest for large drops. */
export function buildClaimLink(airdropAddress: Address, claim: IssuedClaim, origin = window.location.origin): string {
  const payload: LinkPayload = {
    encryptedInput: claim.encryptedInput,
    signature: claim.signature,
  };
  const url = new URL('/claim', origin);
  url.searchParams.set('airdrop', airdropAddress);
  url.searchParams.set('payload', toBase64Url(JSON.stringify(payload)));
  return url.toString();
}

export function parseClaimLinkParams(
  airdropParam: string | null,
  payloadParam: string | null,
): { airdropAddress?: Address; payload?: ClaimPayload } | null {
  if (!airdropParam || !payloadParam) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(payloadParam)) as LinkPayload;
    if (!parsed.encryptedInput?.handle || !parsed.signature) return null;
    return {
      airdropAddress: airdropParam as Address,
      payload: parsed,
    };
  } catch {
    return null;
  }
}

export { buildCampaignClaimUrl } from './claimManifest';
