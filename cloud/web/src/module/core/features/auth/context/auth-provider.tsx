import type { AuthState, SignInParams } from '../types';

import { useMemo, useState, useEffect, useCallback } from 'react';

import { clearApi } from 'src/shared/hooks/use-api';
import { getSession, setUnauthorizedHandler } from 'src/shared/lib/axios';

import * as authApi from '../api';
import { AuthContext } from './auth-context';

// ----------------------------------------------------------------------

const SIGNED_OUT: AuthState = { loading: false, admin: null, error: null };

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ ...SIGNED_OUT, loading: true });

  const applySignOut = useCallback(() => {
    clearApi();
    setState(SIGNED_OUT);
  }, []);

  const checkUserSession = useCallback(async () => {
    try {
      const { admin } = await getSession();
      setState({ ...SIGNED_OUT, admin });
    } catch (error) {
      setState({ ...SIGNED_OUT, error });
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(applySignOut);
    void checkUserSession();
    return () => setUnauthorizedHandler(null);
  }, [applySignOut, checkUserSession]);

  const signIn = useCallback(async (params: SignInParams) => {
    await authApi.signIn(params);
    const { admin } = await getSession();
    setState({ ...SIGNED_OUT, admin });
  }, []);

  const signOut = useCallback(async () => {
    await authApi.signOut();
    applySignOut();
  }, [applySignOut]);

  const value = useMemo(
    () => ({
      ...state,
      authenticated: state.admin !== null,
      signIn,
      signOut,
      checkUserSession,
    }),
    [state, signIn, signOut, checkUserSession]
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
