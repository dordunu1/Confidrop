import { getAddress, isAddress, type Address } from 'viem';

/**
 * On-chain claim authorizer (DEFAULT_ADMIN on the airdrop clone).
 * EIP-712 signatures must recover to this address — typically the backend key,
 * not the connected operator wallet that deploys and funds.
 */
export function getAirdropClaimAdminAddress(operatorAddress?: Address): Address {
  const raw = import.meta.env.VITE_AIRDROP_CLAIM_ADMIN_ADDRESS?.trim();
  if (raw && isAddress(raw)) {
    return getAddress(raw);
  }
  if (operatorAddress) {
    return operatorAddress;
  }
  throw new Error(
    'Connect a wallet or set VITE_AIRDROP_CLAIM_ADMIN_ADDRESS for the claim authorizer.',
  );
}

/** True when deploy/fund wallet differs from the env claim authorizer (Ledger + backend). */
export function isSplitClaimAdmin(operatorAddress?: Address): boolean {
  if (!operatorAddress) return false;
  const raw = import.meta.env.VITE_AIRDROP_CLAIM_ADMIN_ADDRESS?.trim();
  if (!raw || !isAddress(raw)) return false;
  return getAddress(raw).toLowerCase() !== operatorAddress.toLowerCase();
}

export function isClaimAdminConfigured(): boolean {
  const raw = import.meta.env.VITE_AIRDROP_CLAIM_ADMIN_ADDRESS?.trim();
  return Boolean(raw && isAddress(raw));
}
