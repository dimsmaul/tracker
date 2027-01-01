import { useRef, useMemo, useState, useEffect, useCallback, useSyncExternalStore } from 'react';

import axios from 'src/shared/lib/axios';

// ----------------------------------------------------------------------

type Entry = { data?: unknown; error?: unknown; pending?: Promise<void> };

const entries = new Map<string, Entry>();
const mounted = new Map<string, number>();
const listeners = new Set<() => void>();
let version = 0;

function changed() {
  version += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function load(path: string, fresh = false): Promise<void> {
  const current = entries.get(path);
  if (current?.pending && !fresh) return current.pending;

  const settle = (next: Entry) => {
    if (entries.get(path)?.pending !== pending) return;
    entries.set(path, next);
    changed();
  };
  const pending: Promise<void> = axios.get(path).then(
    (response) => settle({ data: response.data }),
    (error: unknown) => settle({ data: current?.data, error })
  );
  entries.set(path, { ...current, pending });
  changed();
  return pending;
}

function mount(path: string) {
  mounted.set(path, (mounted.get(path) ?? 0) + 1);
  void load(path);
}

function unmount(path: string, volatile: boolean) {
  const left = (mounted.get(path) ?? 1) - 1;
  if (left > 0) {
    mounted.set(path, left);
    return;
  }
  mounted.delete(path);
  if (volatile) entries.delete(path);
}

export function clearApi() {
  entries.clear();
  changed();
}

export async function refreshApi() {
  [...entries.keys()].filter((path) => !mounted.has(path)).forEach((path) => entries.delete(path));
  await Promise.all([...mounted.keys()].map((path) => load(path, true)));
}

// ----------------------------------------------------------------------

export type Query<T> = {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  refetch: () => unknown;
};

const SEPARATOR = '\n';

export function useApis<T>(paths: string[], volatile = false): Query<T>[] {
  const current = useSyncExternalStore(subscribe, () => version);
  const key = paths.join(SEPARATOR);

  useEffect(() => {
    const list = key ? key.split(SEPARATOR) : [];
    list.forEach(mount);
    return () => list.forEach((path) => unmount(path, volatile));
  }, [key, volatile]);

  return useMemo(
    () =>
      (key ? key.split(SEPARATOR) : []).map((path) => {
        const entry = entries.get(path);
        return {
          data: entry?.data as T | undefined,
          error: entry?.error,
          loading: !entry || !!entry.pending,
          refetch: () => load(path, true),
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, current]
  );
}

export function useApi<T>(path: string, { volatile = false, keepPrevious = false } = {}): Query<T> {
  const paths = useMemo(() => [path], [path]);
  const query = useApis<T>(paths, volatile)[0];
  const last = useRef<T | undefined>(undefined);
  if (query.data !== undefined) last.current = query.data;
  return keepPrevious && !query.error ? { ...query, data: query.data ?? last.current } : query;
}

export function rowsOf<T>(query: Query<{ rows: T[] }>): Query<T[]> {
  return { ...query, data: query.data?.rows };
}

// ----------------------------------------------------------------------

export type Save<V> = {
  pending: boolean;
  error: unknown;
  run: (value: V) => Promise<void>;
  clearError: () => void;
};

export function useSave<V = void>(
  save: (value: V) => Promise<unknown>,
  done?: () => void
): Save<V> {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const running = useRef(false);

  const run = async (value: V) => {
    if (running.current) return;
    running.current = true;
    setPending(true);
    setError(null);
    try {
      await save(value);
      done?.();
    } catch (reason) {
      setError(reason);
    } finally {
      running.current = false;
      setPending(false);
      void refreshApi();
    }
  };

  return { pending, error, run, clearError: useCallback(() => setError(null), []) };
}
