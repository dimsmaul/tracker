export type SignInParams = { username: string; password: string };

export type AuthState = { loading: boolean; admin: string | null; error: unknown };

export type AuthContextValue = AuthState & {
  authenticated: boolean;
  signIn: (params: SignInParams) => Promise<void>;
  signOut: () => Promise<void>;
  checkUserSession: () => Promise<void>;
};
