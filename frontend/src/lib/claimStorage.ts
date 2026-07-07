import type { Address } from 'viem';
import type { IssuedClaim } from './claimPayload';

const STORAGE_KEY = 'confidrop-saved-claims-v1';

export type SavedClaimRecord = IssuedClaim & {
  airdropAddress: Address;
  savedAt: number;
};

function readAll(): SavedClaimRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedClaimRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(records: SavedClaimRecord[]): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function claimKey(airdropAddress: Address, claim: IssuedClaim): string {
  return `${airdropAddress.toLowerCase()}:${claim.encryptedInput.handle.toLowerCase()}`;
}

export function saveClaimBundle(airdropAddress: Address, claims: IssuedClaim[]): void {
  const existing = readAll();
  const byKey = new Map(existing.map((r) => [claimKey(r.airdropAddress, r), r] as const));
  const now = Date.now();

  for (const claim of claims) {
    byKey.set(claimKey(airdropAddress, claim), {
      ...claim,
      airdropAddress,
      savedAt: now,
    });
  }

  writeAll([...byKey.values()].sort((a, b) => b.savedAt - a.savedAt));
}

export function listClaimsForRecipient(recipient: Address | undefined): SavedClaimRecord[] {
  if (!recipient) return [];
  const needle = recipient.toLowerCase();
  return readAll().filter((r) => r.recipient.toLowerCase() === needle);
}

export function listClaimsForCampaign(airdropAddress: Address): SavedClaimRecord[] {
  const needle = airdropAddress.toLowerCase();
  return readAll()
    .filter((r) => r.airdropAddress.toLowerCase() === needle)
    .sort((a, b) => a.recipient.localeCompare(b.recipient));
}

export function saveSingleClaim(airdropAddress: Address, claim: IssuedClaim): void {
  saveClaimBundle(airdropAddress, [claim]);
}
