import type { AccountUsage } from 'src/module/tracker/types';

import { tokens } from 'src/module/tracker/utils/tokens';

// ----------------------------------------------------------------------

export const LIST_LENGTH = 5;

export type Top = { id: string; name: string; note?: string; total: number | null; to: string };

export function top(
  rows: AccountUsage[],
  key: (row: AccountUsage) => string,
  build: (row: AccountUsage) => Omit<Top, 'id' | 'total'>
): Top[] {
  const groups = new Map<string, AccountUsage[]>();
  rows.forEach((row) => groups.set(key(row), [...(groups.get(key(row)) ?? []), row]));
  return [...groups]
    .map(([id, group]) => ({ id, ...build(group[0]), total: tokens(group).total }))
    .sort((a, b) => (b.total ?? -1) - (a.total ?? -1))
    .slice(0, LIST_LENGTH);
}
