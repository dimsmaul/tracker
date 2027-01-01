import { wibDay, addDays } from './format';

// ----------------------------------------------------------------------

export const FILTER_KEYS = ['from', 'to', 'team', 'user', 'account', 'tool', 'project'] as const;

export const WEEK = 7;
export const MONTH = 30;

const DAY_MS = 86_400_000;
const YEAR_MONTH_LENGTH = 8;

export function filterQuery(params: URLSearchParams) {
  const result = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = params.get(key);
    if (value) result.set(key, value);
  }
  return result.toString();
}

export function withFilters(path: string, query: string) {
  return query ? `${path}?${query}` : path;
}

export function range(days: number, now = new Date()) {
  const to = wibDay(now);
  return { from: addDays(to, 1 - days), to };
}

export function effective(params: URLSearchParams) {
  const result = new URLSearchParams(params);
  if (!result.get('from') && !result.get('to')) {
    const { from, to } = range(WEEK);
    result.set('from', from);
    result.set('to', to);
  }
  return result;
}

const firstOfMonth = (day: string) => `${day.slice(0, YEAR_MONTH_LENGTH)}01`;

export function presets(now = new Date()) {
  const today = wibDay(now);
  const yesterday = addDays(today, -1);
  const month = firstOfMonth(today);
  const before = addDays(month, -1);
  return {
    today: { from: today, to: today },
    yesterday: { from: yesterday, to: yesterday },
    last7Days: range(WEEK, now),
    last30Days: range(MONTH, now),
    thisMonth: { from: month, to: today },
    lastMonth: { from: firstOfMonth(before), to: before },
  };
}

export function previousRange(from: string, to: string) {
  const length = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
  return { from: addDays(from, -length), to: addDays(from, -1) };
}
