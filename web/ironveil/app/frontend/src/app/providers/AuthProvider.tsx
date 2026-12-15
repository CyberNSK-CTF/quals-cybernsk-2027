import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { refreshAccessToken, setSessionExpiredHandler, tokenStore } from '@/shared/api';
import { storage } from '@/shared/lib';
import {
  AuthContext,
  sessionRepository,
  type AuthContextValue,
  type AuthStatus,
  type Credentials,
} from '@/entities/session';
import { userRepository, type User } from '@/entities/user';

const SESSION_HINT = 'iv:has-session';

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);

  const reset = useCallback(() => {
    storage.set(SESSION_HINT, false);
    tokenStore.set(null);
    setUser(null);
    setStatus('anonymous');
    qc.clear();
  }, [qc]);

  const loadUser = useCallback(async () => {
    const me = await userRepository.me();
    setUser(me);
    setStatus('authenticated');
    storage.set(SESSION_HINT, true);
    return me;
  }, []);

  useEffect(() => {
    let cancelled = false;
    setSessionExpiredHandler(reset);
    (async () => {
      if (!storage.get(SESSION_HINT, false)) {
        setStatus('anonymous');
        return;
      }
      const token = await refreshAccessToken();
      if (cancelled) return;
      if (!token) {
        reset();
        return;
      }
      try {
        await loadUser();
      } catch {
        if (!cancelled) reset();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadUser, reset]);

  const login = useCallback(
    async (credentials: Credentials, code: string) => {
      const token = await sessionRepository.login(credentials, code);
      tokenStore.set(token);
      return loadUser();
    },
    [loadUser],
  );

  const register = useCallback((credentials: Credentials) => sessionRepository.register(credentials), []);

  const logout = useCallback(async () => {
    try {
      await sessionRepository.logout();
    } finally {
      reset();
    }
  }, [reset]);

  const reloadUser = useCallback(async () => {
    await loadUser();
  }, [loadUser]);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, isAdmin: user?.role === 'admin', login, register, logout, reloadUser }),
    [status, user, login, register, logout, reloadUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
