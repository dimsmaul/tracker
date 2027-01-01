import { Navigate } from 'react-router';
import { safeReturnUrl } from 'minimal-shared/utils';

import { paths } from 'src/routes/paths';
import { useSearchParams } from 'src/routes/hooks';

import { SplashScreen } from 'src/shared/ui/loading-screen';

import { useAuthContext } from '../hooks';

// ----------------------------------------------------------------------

export function GuestGuard({ children }: { children: React.ReactNode }) {
  const { loading, authenticated } = useAuthContext();
  const searchParams = useSearchParams();

  if (loading) return <SplashScreen />;

  if (authenticated) {
    return <Navigate to={safeReturnUrl(searchParams.get('returnTo'), paths.dashboard)} replace />;
  }

  return <>{children}</>;
}
