export type AppRole = 'issuer' | 'recipient';

export const APP_ROLE_STORAGE_KEY = 'confidrop-app-role';
export const SWITCH_ROLE_HINT_STORAGE_KEY = 'confidrop-switch-role-hint-seen';

export const ISSUER_HOME = '/airdrop';
export const RECIPIENT_HOME = '/claim';

export const ISSUER_ONLY_PATHS = ['/airdrop', '/disperse', '/vesting'] as const;

export function readStoredAppRole(): AppRole | null {
  try {
    const raw = localStorage.getItem(APP_ROLE_STORAGE_KEY);
    if (raw === 'issuer' || raw === 'recipient') return raw;
  } catch {
    /* private mode */
  }
  return null;
}

export function persistAppRole(role: AppRole): void {
  try {
    localStorage.setItem(APP_ROLE_STORAGE_KEY, role);
  } catch {
    /* ignore */
  }
}

export function clearStoredAppRole(): void {
  try {
    localStorage.removeItem(APP_ROLE_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function homePathForRole(role: AppRole): string {
  return role === 'issuer' ? ISSUER_HOME : RECIPIENT_HOME;
}

/** Claim URLs should land in recipient mode without asking. */
export function isClaimDeepLink(pathname: string, search: string): boolean {
  if (pathname === '/claim' || pathname.startsWith('/claim/')) return true;
  const params = new URLSearchParams(search);
  return params.has('airdrop') || params.get('tab') === 'vesting';
}

export function isObserverPath(pathname: string): boolean {
  return pathname === '/observer' || pathname.startsWith('/observer/');
}

export function isAppShellPath(pathname: string): boolean {
  return pathname !== '/' && !isObserverPath(pathname) && !pathname.startsWith('/__');
}

export function hasSeenSwitchRoleHint(): boolean {
  try {
    return localStorage.getItem(SWITCH_ROLE_HINT_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}

export function markSwitchRoleHintSeen(): void {
  try {
    localStorage.setItem(SWITCH_ROLE_HINT_STORAGE_KEY, '1');
  } catch {
    /* ignore */
  }
}
