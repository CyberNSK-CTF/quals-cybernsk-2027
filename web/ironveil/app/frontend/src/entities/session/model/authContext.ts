import { createContext, useContext } from 'react';
import type { User } from '@/entities/user';
import type { Credentials, TotpEnrollment } from './types';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  isAdmin: boolean;
  login: (credentials: Credentials, code: string) => Promise<User>;
  register: (credentials: Credentials) => Promise<TotpEnrollment>;
  logout: () => Promise<void>;
  reloadUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
