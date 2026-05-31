import type { Address } from 'viem';

const ELIGIBLE_PREFIX = 'confidrop-eligible-modal-dismissed';
const INELIGIBLE_PREFIX = 'confidrop-ineligible-modal-dismissed';
const ALREADY_CLAIMED_PREFIX = 'confidrop-already-claimed-modal-dismissed';

export function eligibleModalStorageKey(wallet: Address, airdrop: Address): string {
  return `${ELIGIBLE_PREFIX}:${wallet.toLowerCase()}:${airdrop.toLowerCase()}`;
}

export function ineligibleModalStorageKey(wallet: Address, airdrop: Address): string {
  return `${INELIGIBLE_PREFIX}:${wallet.toLowerCase()}:${airdrop.toLowerCase()}`;
}

export function isEligibleModalDismissed(wallet: Address, airdrop: Address): boolean {
  try {
    return localStorage.getItem(eligibleModalStorageKey(wallet, airdrop)) === '1';
  } catch {
    return false;
  }
}

export function isIneligibleModalDismissed(wallet: Address, airdrop: Address): boolean {
  try {
    return localStorage.getItem(ineligibleModalStorageKey(wallet, airdrop)) === '1';
  } catch {
    return false;
  }
}

export function markEligibleModalDismissed(wallet: Address, airdrop: Address): void {
  try {
    localStorage.setItem(eligibleModalStorageKey(wallet, airdrop), '1');
  } catch {
    /* ignore */
  }
}

export function markIneligibleModalDismissed(wallet: Address, airdrop: Address): void {
  try {
    localStorage.setItem(ineligibleModalStorageKey(wallet, airdrop), '1');
  } catch {
    /* ignore */
  }
}

export function alreadyClaimedModalStorageKey(wallet: Address, airdrop: Address): string {
  return `${ALREADY_CLAIMED_PREFIX}:${wallet.toLowerCase()}:${airdrop.toLowerCase()}`;
}

export function isAlreadyClaimedModalDismissed(wallet: Address, airdrop: Address): boolean {
  try {
    return localStorage.getItem(alreadyClaimedModalStorageKey(wallet, airdrop)) === '1';
  } catch {
    return false;
  }
}

export function markAlreadyClaimedModalDismissed(wallet: Address, airdrop: Address): void {
  try {
    localStorage.setItem(alreadyClaimedModalStorageKey(wallet, airdrop), '1');
  } catch {
    /* ignore */
  }
}
