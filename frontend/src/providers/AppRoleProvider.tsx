import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  type AppRole,
  clearStoredAppRole,
  hasSeenSwitchRoleHint,
  homePathForRole,
  isAppShellPath,
  isClaimDeepLink,
  markSwitchRoleHintSeen,
  persistAppRole,
  readStoredAppRole,
} from '@/lib/appRole';

type AppRoleContextValue = {
  role: AppRole | null;
  showRolePicker: boolean;
  showSwitchRoleHint: boolean;
  enterAsIssuer: (path?: string) => void;
  enterAsRecipient: (path?: string) => void;
  openRolePicker: () => void;
  selectRole: (role: AppRole) => void;
  dismissRolePicker: () => void;
  dismissSwitchRoleHint: () => void;
};

const AppRoleContext = createContext<AppRoleContextValue | null>(null);

export function AppRoleProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [role, setRoleState] = useState<AppRole | null>(() => readStoredAppRole());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showSwitchRoleHint, setShowSwitchRoleHint] = useState(false);

  const maybeShowSwitchRoleHint = useCallback(() => {
    if (!hasSeenSwitchRoleHint()) {
      setShowSwitchRoleHint(true);
    }
  }, []);

  const setRole = useCallback(
    (next: AppRole, options?: { hint?: boolean }) => {
      setRoleState(next);
      persistAppRole(next);
      if (options?.hint !== false) {
        maybeShowSwitchRoleHint();
      }
    },
    [maybeShowSwitchRoleHint],
  );

  const dismissSwitchRoleHint = useCallback(() => {
    markSwitchRoleHintSeen();
    setShowSwitchRoleHint(false);
  }, []);

  const enterAsIssuer = useCallback(
    (path?: string) => {
      setRole('issuer');
      setPickerOpen(false);
      navigate(path ?? homePathForRole('issuer'));
    },
    [navigate, setRole],
  );

  const enterAsRecipient = useCallback(
    (path?: string) => {
      setRole('recipient');
      setPickerOpen(false);
      navigate(path ?? homePathForRole('recipient'));
    },
    [navigate, setRole],
  );

  const openRolePicker = useCallback(() => {
    dismissSwitchRoleHint();
    setPickerOpen(true);
  }, [dismissSwitchRoleHint]);

  const selectRole = useCallback(
    (next: AppRole) => {
      setRole(next);
      setPickerOpen(false);
      navigate(homePathForRole(next));
    },
    [navigate, setRole],
  );

  const dismissRolePicker = useCallback(() => {
    setPickerOpen(false);
    if (!role) {
      navigate('/');
    }
  }, [navigate, role]);

  useEffect(() => {
    if (role) return;
    if (!isAppShellPath(location.pathname)) return;
    if (isClaimDeepLink(location.pathname, location.search)) {
      setRole('recipient', { hint: false });
    }
  }, [location.pathname, location.search, role, setRole]);

  const showRolePicker =
    pickerOpen || (role === null && isAppShellPath(location.pathname) && !isClaimDeepLink(location.pathname, location.search));

  const value = useMemo(
    () => ({
      role,
      showRolePicker,
      showSwitchRoleHint,
      enterAsIssuer,
      enterAsRecipient,
      openRolePicker,
      selectRole,
      dismissRolePicker,
      dismissSwitchRoleHint,
    }),
    [
      role,
      showRolePicker,
      showSwitchRoleHint,
      enterAsIssuer,
      enterAsRecipient,
      openRolePicker,
      selectRole,
      dismissRolePicker,
      dismissSwitchRoleHint,
    ],
  );

  return <AppRoleContext.Provider value={value}>{children}</AppRoleContext.Provider>;
}

export function useAppRole(): AppRoleContextValue {
  const ctx = useContext(AppRoleContext);
  if (!ctx) {
    throw new Error('useAppRole must be used within AppRoleProvider');
  }
  return ctx;
}

export function useAppRoleOptional(): AppRoleContextValue | null {
  return useContext(AppRoleContext);
}

export function clearAppRoleForTesting(): void {
  clearStoredAppRole();
}
