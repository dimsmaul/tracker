import { Navigate, useLocation } from 'react-router';

import { paths } from 'src/routes/paths';

import { SplashScreen } from 'src/shared/ui/loading-screen';

import { useAuthContext } from '../hooks';

// ----------------------------------------------------------------------

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { pathname, search } = useLocation();
  const { authenticated, loading } = useAuthContext();

  if (loading) return <SplashScreen />;

  if (!authenticated) {
    const query = new URLSearchParams({ returnTo: pathname + search });
    return <Navigate to={`${paths.login}?${query}`} replace />;
  }

  return <>{children}</>;
}
