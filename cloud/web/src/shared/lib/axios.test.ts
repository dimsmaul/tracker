import { vi, it, expect, describe, afterEach, beforeEach } from 'vitest';

import { fakeBackend } from 'src/test/fake-backend';

import axios, { ApiError, endpoints, setUnauthorizedHandler } from './axios';

// ----------------------------------------------------------------------

const BAD_CSRF = { status: 403, data: { error: 'bad_csrf' } };

function backend(post: () => { status?: number; data?: unknown } | null) {
  let issued = 0;
  return fakeBackend((config) => {
    if (config.url !== endpoints.session) return post();
    issued += 1;
    return { data: { admin: 'root', csrf: `token-${issued}` } };
  });
}

const tokens = (calls: ReturnType<typeof backend>) =>
  calls.filter((call) => call.method === 'post').map((call) => call.headers.get('x-csrf-token'));

beforeEach(async () => {
  backend(() => ({}));
  await axios.post(endpoints.login);
});

afterEach(() => setUnauthorizedHandler(null));

describe('csrf token', () => {
  it('sends x-csrf-token on non-GET requests only', async () => {
    const calls = backend(() => ({}));
    await axios.get(endpoints.audit);
    await axios.delete(endpoints.teams.byId(1));

    expect(calls[0].headers.get('x-csrf-token')).toBeUndefined();
    expect(calls.at(-1)?.headers.get('x-csrf-token')).toBe('token-1');
  });

  it('refreshes the token and retries once on bad_csrf', async () => {
    const replies = [BAD_CSRF, { data: 'saved' }];
    const calls = backend(() => replies.shift() ?? null);

    await expect(axios.post(endpoints.teams.create)).resolves.toMatchObject({ data: 'saved' });
    expect(tokens(calls)).toEqual(['token-1', 'token-2']);
  });

  it('gives up with ApiError on a second bad_csrf', async () => {
    const calls = backend(() => BAD_CSRF);
    const error = await axios.post(endpoints.teams.create).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 403, code: 'bad_csrf' });
    expect(tokens(calls)).toHaveLength(2);
  });

  it('drops the token after login', async () => {
    const calls = backend(() => ({}));
    await axios.post(endpoints.teams.create);
    await axios.post(endpoints.login);
    await axios.post(endpoints.teams.create);

    expect(tokens(calls)).toEqual(['token-1', 'token-1', 'token-2']);
  });
});

describe('request failures', () => {
  it('calls the handler on unauthenticated', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    backend(() => ({ status: 401, data: { error: 'unauthenticated' } }));

    await expect(axios.post(endpoints.teams.create)).rejects.toMatchObject({
      code: 'unauthenticated',
    });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('reports code network when there is no response', async () => {
    backend(() => null);

    await expect(axios.post(endpoints.teams.create)).rejects.toMatchObject({
      status: 0,
      code: 'network',
    });
  });
});
