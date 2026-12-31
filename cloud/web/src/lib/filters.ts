import { addDays, wibDay } from './format'

export const FILTER_KEYS = ['from', 'to', 'team', 'user', 'account', 'tool', 'project'] as const

export function filterQuery(params: URLSearchParams) {
  const result = new URLSearchParams()
  for (const key of FILTER_KEYS) {
    const value = params.get(key)
    if (value) result.set(key, value)
  }
  return result.toString()
}

export function withFilters(path: string, query: string) {
  return query ? `${path}?${query}` : path
}

export function range(days: number, now = new Date()) {
  const to = wibDay(now)
  return { from: addDays(to, 1 - days), to }
}

export function presets(now = new Date()) {
  const today = wibDay(now)
  const yesterday = addDays(today, -1)
  const month = `${today.slice(0, 8)}01`
  const before = addDays(month, -1)
  return [
    { label: 'Today', from: today, to: today },
    { label: 'Yesterday', from: yesterday, to: yesterday },
    { label: 'Last 7 days', ...range(7, now) },
    { label: 'Last 30 days', ...range(30, now) },
    { label: 'This month', from: month, to: today },
    { label: 'Last month', from: `${before.slice(0, 8)}01`, to: before },
  ]
}

export function previousRange(from: string, to: string) {
  const length = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1
  return { from: addDays(from, -length), to: addDays(from, -1) }
}
