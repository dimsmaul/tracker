import axios from 'axios';

// ----------------------------------------------------------------------

declare module 'axios' {
  export interface AxiosRequestConfig {
    _retry?: boolean;
  }
}

export type Session = { admin: string | null; csrf: string };

export class ApiError extends Error {
  status: number;

  code: string;

  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

// ----------------------------------------------------------------------

export const endpoints = {
  session: '/api/session',
  login: '/api/login',
  logout: '/api/logout',
  options: '/api/options',
  reports: {
    accounts: '/api/reports/accounts',
    daily: '/api/reports/daily',
    sessions: '/api/reports/sessions',
    exportCsv: '/api/reports/export.csv',
  },
  sessionDetail: '/api/session-detail',
  accounts: {
    list: '/api/accounts',
    byId: (id: number) => `/api/accounts/${id}`,
    active: (id: number) => `/api/accounts/${id}/active`,
  },
  people: '/api/people',
  teams: {
    create: '/api/teams',
    byId: (id: number) => `/api/teams/${id}`,
  },
  users: {
    create: '/api/users',
    byId: (id: number) => `/api/users/${id}`,
  },
  keys: {
    list: '/api/keys',
    revoke: (id: number) => `/api/keys/${id}/revoke`,
  },
  audit: '/api/audit',
} as const;

const SESSION_CHANGES: (string | undefined)[] = [endpoints.login, endpoints.logout];

// ----------------------------------------------------------------------

const axiosInstance = axios.create();

let csrf: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

export async function getSession() {
  const { data } = await axiosInstance.get<Session>(endpoints.session);
  csrf = data.csrf;
  return data;
}

function toApiError(error: unknown) {
  if (!axios.isAxiosError(error) || !error.response) return new ApiError(0, 'network');
  const body = error.response.data as { error?: string } | null | undefined;
  return new ApiError(error.response.status, body?.error ?? 'internal');
}

axiosInstance.interceptors.request.use(async (config) => {
  if (config.method === 'get') return config;
  const token = csrf ?? (await getSession()).csrf;
  config.headers.set('x-csrf-token', token);
  return config;
});

axiosInstance.interceptors.response.use(
  (response) => {
    if (SESSION_CHANGES.includes(response.config.url)) csrf = null;
    return response;
  },
  async (reason: unknown) => {
    if (reason instanceof ApiError) throw reason;
    const error = toApiError(reason);
    const original = axios.isAxiosError(reason) ? reason.config : undefined;
    if (error.code === 'bad_csrf' && original && !original._retry) {
      csrf = null;
      original._retry = true;
      return axiosInstance(original);
    }
    if (error.code === 'unauthenticated') onUnauthorized?.();
    throw error;
  }
);

export default axiosInstance;
