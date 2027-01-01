import type { RouteObject } from 'react-router';

import { lazy, Suspense } from 'react';

import { AuthSplitLayout } from 'src/layouts/auth-split';
import { SplashScreen } from 'src/shared/ui/loading-screen';
import { GuestGuard } from 'src/module/core/features/auth/guard';

// ----------------------------------------------------------------------

const SignInPage = lazy(() => import('src/module/core/features/auth/pages/sign-in'));

export const authRoutes: RouteObject[] = [
  {
    path: 'login',
    element: (
      <GuestGuard>
        <AuthSplitLayout>
          <Suspense fallback={<SplashScreen />}>
            <SignInPage />
          </Suspense>
        </AuthSplitLayout>
      </GuestGuard>
    ),
  },
];
