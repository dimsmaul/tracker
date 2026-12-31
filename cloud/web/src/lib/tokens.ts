import { addDays, sum } from './format'

export type TokenFields = {
  tokens_input: number | null
  tokens_output: number | null
  tokens_cache_read?: number | null
  tokens_cache_write?: number | null
}

export function tokens(rows: TokenFields[]) {
  const direct = sum(rows.flatMap((row) => [row.tokens_input, row.tokens_output]))
  const cache = sum(rows.flatMap((row) => [row.tokens_cache_read, row.tokens_cache_write]))
  return { direct, cache, total: sum([direct, cache]) }
}

export function byDay(rows: (TokenFields & { day: string })[], from: string, to: string) {
  const result = []
  for (let day = from; day <= to && result.length < 1000; day = addDays(day, 1)) {
    const found = rows.filter((row) => row.day === day)
    result.push({ day, ...(found.length === 0 ? { direct: 0, cache: 0, total: 0 } : tokens(found)) })
  }
  return result
}
