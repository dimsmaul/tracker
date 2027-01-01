import { it, expect, describe } from 'vitest';
import { act, waitFor, renderHook } from '@testing-library/react';

import { fakeBackend } from 'src/test/fake-backend';

import { useApi, useSave } from './use-api';

// ----------------------------------------------------------------------

describe('useApi', () => {
  it('makes one request for two components on the same path', async () => {
    const calls = fakeBackend(() => ({ data: 'one' }));
    const { result } = renderHook(() => [useApi('/shared'), useApi('/shared')]);

    await waitFor(() => expect(result.current[1].data).toBe('one'));
    expect(result.current[0].data).toBe('one');
    expect(calls).toHaveLength(1);
  });

  it('keeps the old data while the path changes with keepPrevious', async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    fakeBackend(async (config) => {
      if (config.url === '/page-2') await held;
      return { data: config.url };
    });
    const { result, rerender } = renderHook((path) => useApi(path, { keepPrevious: true }), {
      initialProps: '/page-1',
    });
    await waitFor(() => expect(result.current.data).toBe('/page-1'));

    rerender('/page-2');
    expect(result.current).toMatchObject({ data: '/page-1', loading: true });

    await act(async () => release());
    await waitFor(() => expect(result.current.data).toBe('/page-2'));
  });
});

describe('useSave', () => {
  it('refreshes mounted queries after success', async () => {
    let value = 'before';
    fakeBackend(() => ({ data: value }));
    const { result } = renderHook(() => ({
      query: useApi('/saved'),
      save: useSave(async () => {
        value = 'after';
      }),
    }));
    await waitFor(() => expect(result.current.query.data).toBe('before'));

    await act(() => result.current.save.run());

    await waitFor(() => expect(result.current.query.data).toBe('after'));
  });

  it('keeps the error on failure', async () => {
    const failure = new Error('nope');
    const { result } = renderHook(() => useSave(() => Promise.reject(failure)));

    await act(() => result.current.run());

    expect(result.current).toMatchObject({ error: failure, pending: false });
  });

  it('ignores a second run while pending', async () => {
    let started = 0;
    let release = () => {};
    const { result } = renderHook(() =>
      useSave(() => {
        started += 1;
        return new Promise<void>((resolve) => {
          release = resolve;
        });
      })
    );

    await act(async () => {
      void result.current.run();
      void result.current.run();
    });
    expect(started).toBe(1);

    await act(async () => release());
  });
});
