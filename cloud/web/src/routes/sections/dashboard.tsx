import type { RouteObject } from 'react-router';

import { Outlet } from 'react-router';
import { lazy, Suspense } from 'react';

import { DashboardLayout } from 'src/layouts/dashboard';
import { LoadingScreen } from 'src/shared/ui/loading-screen';
import { AuthGuard } from 'src/module/core/features/auth/guard';

import { usePathname } from '../hooks';

// ----------------------------------------------------------------------

const DashboardPage = lazy(() => import('src/module/tracker/features/dashboard/pages'));
const ByAccountPage = lazy(() => import('src/module/tracker/features/by-account/pages'));
const DailyPage = lazy(() => import('src/module/tracker/features/daily/pages'));
const SessionListPage = lazy(() => import('src/module/tracker/features/sessions/pages/list'));
const SessionDetailPage = lazy(() => import('src/module/tracker/features/sessions/pages/detail'));
const AccountsPage = lazy(() => import('src/module/tracker/features/accounts/pages'));
const PeoplePage = lazy(() => import('src/module/tracker/features/people/pages'));
const AuditPage = lazy(() => import('src/module/tracker/features/audit/pages'));

// ----------------------------------------------------------------------

function SuspenseOutlet() {
  const pathname = usePathname();
  return (
    <Suspense key={pathname} fallback={<LoadingScreen />}>
      <Outlet />
    </Suspense>
  );
}

export const dashboardRoutes: RouteObject[] = [
  {
    path: '/',
    element: (
      <AuthGuard>
        <DashboardLayout>
          <SuspenseOutlet />
        </DashboardLayout>
      </AuthGuard>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'reports/accounts', element: <ByAccountPage /> },
      { path: 'reports/daily', element: <DailyPage /> },
      { path: 'sessions', element: <SessionListPage /> },
      { path: 'sessions/detail', element: <SessionDetailPage /> },
      { path: 'accounts', element: <AccountsPage /> },
      { path: 'people', element: <PeoplePage /> },
      { path: 'audit', element: <AuditPage /> },
    ],
  },
];
