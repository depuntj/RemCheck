import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ChangePasswordRequest, Role, SessionUser } from '@remcheck/contracts';
import { isAdmin } from '@remcheck/contracts/roles';
import {
  api,
  jsonBody,
  onSessionLost,
  onSessionRefreshed,
  refreshSession,
  setAccessToken,
  type SessionPayload,
} from './api';

export type AuthStatus = 'restoring' | 'signed-in' | 'signed-out';

interface AuthValue {
  status: AuthStatus;
  user: SessionUser | null;
  login(email: string, password: string): Promise<SessionUser>;
  logout(): Promise<void>;
  changePassword(request: ChangePasswordRequest): Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function landingFor(role: Role): string {
  return isAdmin(role) ? '/admin' : '/absen';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('restoring');
  const [user, setUser] = useState<SessionUser | null>(null);
  const queryClient = useQueryClient();

  // Cached queries belong to whoever was signed in; the next person must never see them.
  const signOutLocally = useCallback(() => {
    queryClient.clear();
    setAccessToken(null);
    setUser(null);
    setStatus('signed-out');
  }, [queryClient]);

  useEffect(() => {
    const apply = (session: SessionPayload) => {
      setUser(session.user);
      setStatus('signed-in');
    };
    const unsubscribe = onSessionRefreshed(apply);
    onSessionLost(signOutLocally);
    void refreshSession().then((session) => {
      if (!session) signOutLocally();
    });
    return () => {
      unsubscribe();
      onSessionLost(() => {});
    };
  }, [signOutLocally]);

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await api<SessionPayload>(
        '/auth/login',
        jsonBody('POST', { email, password }),
      );
      queryClient.clear();
      setAccessToken(session.accessToken);
      setUser(session.user);
      setStatus('signed-in');
      return session.user;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    await api('/auth/logout', jsonBody('POST')).catch(() => undefined);
    signOutLocally();
  }, [signOutLocally]);

  // The server ends every session on a password change and answers with a fresh one.
  const changePassword = useCallback(async (request: ChangePasswordRequest) => {
    const session = await api<SessionPayload>('/auth/change-password', jsonBody('POST', request));
    setAccessToken(session.accessToken);
    setUser(session.user);
  }, []);

  const value = useMemo(
    () => ({ status, user, login, logout, changePassword }),
    [status, user, login, logout, changePassword],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
