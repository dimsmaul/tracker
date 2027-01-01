import type { Key } from '../types';

// ----------------------------------------------------------------------

export const live = (keys: Key[]) => keys.filter((key) => !key.revoked_at);

export function lastData(keys: Key[]) {
  return (
    keys
      .map((key) => key.last_data_at)
      .filter((at) => at !== null)
      .sort()
      .at(-1) ?? null
  );
}
