import type { SignInParams } from '../types';

import axios, { endpoints } from 'src/shared/lib/axios';

// ----------------------------------------------------------------------

export function signIn(params: SignInParams) {
  return axios.post(endpoints.login, params);
}

export function signOut() {
  return axios.post(endpoints.logout);
}
