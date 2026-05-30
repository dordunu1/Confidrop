import { getAddress, isAddress, type Address } from 'viem';

export type ClaimPayload = {
  encryptedInput: { handle: `0x${string}`; inputProof: `0x${string}` };
  signature: `0x${string}`;
};

export type IssuedClaim = ClaimPayload & {
  recipient: `0x${string}`;
  amount: string;
};

export type ParsedClaimBundle = {
  airdropAddress?: Address;
  claims: IssuedClaim[];
  source: 'single' | 'export' | 'array';
};

const ZERO = '0x0000000000000000000000000000000000000000' as Address;

function normalizeClaim(row: Partial<IssuedClaim>): IssuedClaim | null {
  if (!row.encryptedInput?.handle || !row.encryptedInput.inputProof || !row.signature) {
    return null;
  }
  const recipient =
    row.recipient && isAddress(row.recipient) ? getAddress(row.recipient) : ZERO;
  return {
    recipient,
    amount: row.amount ?? '—',
    encryptedInput: {
      handle: row.encryptedInput.handle as `0x${string}`,
      inputProof: row.encryptedInput.inputProof as `0x${string}`,
    },
    signature: row.signature as `0x${string}`,
  };
}

/** Accepts single claim, full export `{ airdropAddress, claims }`, or a claims array. */
export function parseClaimInput(raw: string): ParsedClaimBundle | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const data = JSON.parse(trimmed) as Record<string, unknown>;

    if (Array.isArray(data)) {
      const claims = data.map((row) => normalizeClaim(row as Partial<IssuedClaim>)).filter(Boolean) as IssuedClaim[];
      return claims.length ? { claims, source: 'array' } : null;
    }

    if (Array.isArray(data.claims)) {
      const claims = (data.claims as Partial<IssuedClaim>[])
        .map(normalizeClaim)
        .filter(Boolean) as IssuedClaim[];
      const airdropRaw = data.airdropAddress ?? data.airdrop;
      const airdropAddress =
        typeof airdropRaw === 'string' && isAddress(airdropRaw)
          ? getAddress(airdropRaw)
          : undefined;
      return claims.length ? { airdropAddress, claims, source: 'export' } : null;
    }

    const single = normalizeClaim(data as Partial<IssuedClaim>);
    if (single) {
      const airdropRaw = data.airdropAddress ?? data.airdrop;
      const airdropAddress =
        typeof airdropRaw === 'string' && isAddress(airdropRaw)
          ? getAddress(airdropRaw)
          : undefined;
      return { airdropAddress, claims: [single], source: 'single' };
    }

    return null;
  } catch {
    return null;
  }
}

export function pickClaimForRecipient(
  claims: IssuedClaim[],
  recipient: Address | undefined,
): IssuedClaim | null {
  if (!claims.length) return null;
  if (recipient) {
    const match = claims.find((c) => c.recipient.toLowerCase() === recipient.toLowerCase());
    if (match) return match;
    if (claims.length === 1 && claims[0]!.recipient === ZERO) {
      return { ...claims[0]!, recipient };
    }
  }
  return claims.length === 1 ? claims[0]! : null;
}

/** @deprecated use parseClaimInput */
export function parseClaimPayloadJson(raw: string): Partial<IssuedClaim> | null {
  const bundle = parseClaimInput(raw);
  if (!bundle?.claims[0]) return null;
  return bundle.claims[0];
}

export function claimPayloadToJson(claim: IssuedClaim): string {
  return JSON.stringify(
    {
      recipient: claim.recipient,
      amount: claim.amount,
      encryptedInput: claim.encryptedInput,
      signature: claim.signature,
    },
    null,
    2,
  );
}
