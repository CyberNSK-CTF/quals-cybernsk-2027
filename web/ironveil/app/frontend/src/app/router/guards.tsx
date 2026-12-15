import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/entities/session';
import type { UserRole } from '@/entities/user';
import { paths } from '@/shared/config';
import { BootScreen } from './BootScreen';

export function RequireAuth({ role, children }: { role?: UserRole; children: ReactNode }) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <BootScreen />;
  if (status === 'anonymous') return <Navigate to={paths.login} replace state={{ from: location.pathname }} />;
  if (role && user?.role !== role) return <Navigate to={paths.cabinet.root} replace />;
  return <>{children}</>;
}

export function GuestOnly({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  if (status === 'loading') return <BootScreen />;
  if (status === 'authenticated' && user) {
    return <Navigate to={user.role === 'admin' ? paths.admin.root : paths.cabinet.root} replace />;
  }
  return <>{children}</>;
}
