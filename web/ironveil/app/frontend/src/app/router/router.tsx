import { lazy, Suspense } from 'react';
import { createBrowserRouter, Outlet } from 'react-router-dom';
import { paths } from '@/shared/config';
import { BootScreen } from './BootScreen';
import { GuestOnly, RequireAuth } from './guards';
import { RouteError } from './RouteError';

const LandingPage = lazy(() => import('@/pages/landing'));
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/auth/RegisterPage'));
const NotFoundPage = lazy(() => import('@/pages/not-found'));

const CabinetLayout = lazy(() => import('@/widgets/cabinet-shell'));
const OverviewPage = lazy(() => import('@/pages/cabinet/OverviewPage'));
const AuditsPage = lazy(() => import('@/pages/cabinet/AuditsPage'));
const FindingsPage = lazy(() => import('@/pages/cabinet/FindingsPage'));
const ToolsPage = lazy(() => import('@/pages/cabinet/ToolsPage'));
const SettingsPage = lazy(() => import('@/pages/cabinet/SettingsPage'));

const AdminLayout = lazy(() => import('@/widgets/admin-shell'));
const AdminOverviewPage = lazy(() => import('@/pages/admin/AdminOverviewPage'));
const AdminUsersPage = lazy(() => import('@/pages/admin/AdminUsersPage'));
const AdminAuditsPage = lazy(() => import('@/pages/admin/AdminAuditsPage'));

function Root() {
  return (
    <Suspense fallback={<BootScreen />}>
      <Outlet />
    </Suspense>
  );
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      { path: paths.home, element: <LandingPage /> },
      {
        path: paths.login,
        element: (
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        ),
      },
      {
        path: paths.register,
        element: (
          <GuestOnly>
            <RegisterPage />
          </GuestOnly>
        ),
      },
      {
        path: paths.cabinet.root,
        element: (
          <RequireAuth>
            <CabinetLayout />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <OverviewPage /> },
          { path: 'audits', element: <AuditsPage /> },
          { path: 'findings', element: <FindingsPage /> },
          { path: 'tools', element: <ToolsPage /> },
          { path: 'settings', element: <SettingsPage /> },
        ],
      },
      {
        path: paths.admin.root,
        element: (
          <RequireAuth role="admin">
            <AdminLayout />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <AdminOverviewPage /> },
          { path: 'users', element: <AdminUsersPage /> },
          { path: 'audits', element: <AdminAuditsPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
