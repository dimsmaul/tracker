import { sum, addDays } from 'src/shared/utils/format';

// ----------------------------------------------------------------------

const MAX_DAYS = 1000;

export type TokenFields = {
  tokens_input: number | null;
  tokens_output: number | null;
  tokens_cache_read?: number | null;
  tokens_cache_write?: number | null;
};

export type TokenSplit = { direct: number | null; cache: number | null; total: number | null };

export type TokenDay = TokenSplit & { day: string };

const NOTHING: TokenSplit = { direct: 0, cache: 0, total: 0 };

export function tokens(rows: TokenFields[]): TokenSplit {
  const direct = sum(rows.flatMap((row) => [row.tokens_input, row.tokens_output]));
  const cache = sum(rows.flatMap((row) => [row.tokens_cache_read, row.tokens_cache_write]));
  return { direct, cache, total: sum([direct, cache]) };
}

export function byDay(rows: (TokenFields & { day: string })[], from: string, to: string) {
  const result: TokenDay[] = [];
  for (let day = from; day <= to && result.length < MAX_DAYS; day = addDays(day, 1)) {
    const found = rows.filter((row) => row.day === day);
    result.push({ day, ...(found.length === 0 ? NOTHING : tokens(found)) });
  }
  return result;
}
