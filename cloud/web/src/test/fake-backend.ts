import type { InternalAxiosRequestConfig } from 'axios';

import { AxiosError } from 'axios';

import axiosInstance from 'src/shared/lib/axios';

// ----------------------------------------------------------------------

type Reply = { status?: number; data?: unknown };

export function fakeBackend(
  handle: (config: InternalAxiosRequestConfig) => Reply | null | Promise<Reply | null>
) {
  const calls: InternalAxiosRequestConfig[] = [];

  axiosInstance.defaults.adapter = async (config) => {
    calls.push(config);
    const reply = await handle(config);
    if (!reply) throw new AxiosError('offline', AxiosError.ERR_NETWORK, config);
    const { status = 200, data } = reply;
    const response = { status, data, statusText: '', headers: {}, config };
    if (status >= 400) throw new AxiosError('failed', undefined, config, null, response);
    return response;
  };

  return calls;
}
