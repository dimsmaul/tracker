import type { TFunction } from 'i18next';
import type { AccountUsage } from '../types';

import { num, sum, usd, compact } from 'src/shared/utils/format';

import { tokens } from './tokens';

// ----------------------------------------------------------------------

export type Figure = {
  label: string;
  value: string | null;
  exact?: string | null;
  percent?: number | null;
  note: string;
  to?: string;
};

const PERCENT = 100;
const COMPACT_FROM = 1000;

function measure(rows: AccountUsage[]) {
  const none = rows.length === 0;
  const split = tokens(rows);
  return {
    direct: none ? 0 : split.direct,
    cache: none ? 0 : split.cache,
    tokens: none ? 0 : split.total,
    cost: none ? 0 : sum(rows.map((row) => row.cost_usd_estimate)),
    requests: none ? 0 : sum(rows.map((row) => row.requests)),
    people: new Set(rows.map((row) => row.user_id)).size,
  };
}

export function percentChange(current: number | null, past: number | null | undefined) {
  if (current === null || !past) return null;
  return Math.round(((current - past) / past) * PERCENT);
}

const short = (value: number | null) => (value === null ? null : compact(value));

function money(value: number | null) {
  return value !== null && value >= COMPACT_FROM ? `US$${compact(value)}` : usd(value);
}

export function usageFigures(t: TFunction, rows: AccountUsage[], previous?: AccountUsage[]) {
  const now = measure(rows);
  const before = previous ? measure(previous) : undefined;
  const missing = now.cost !== null && rows.some((row) => row.cost_usd_estimate === null);
  const unknown = t('notAvailableInline');

  return {
    tokens: {
      label: t('fields.totalTokens'),
      value: short(now.tokens),
      exact: num(now.tokens),
      percent: percentChange(now.tokens, before?.tokens),
      note: t('figures.tokensNote', {
        direct: short(now.direct) ?? unknown,
        cache: short(now.cache) ?? unknown,
      }),
    },
    cost: {
      label: t('fields.estimatedCost'),
      value: money(now.cost),
      exact: usd(now.cost),
      percent: percentChange(now.cost, before?.cost),
      note: t(missing ? 'figures.costMissing' : 'figures.costNote'),
    },
    requests: {
      label: t('fields.requests'),
      value: num(now.requests),
      percent: percentChange(now.requests, before?.requests),
      note: t('figures.requestsNote'),
    },
    people: {
      label: t('figures.people'),
      value: num(now.people),
      percent: percentChange(now.people, before?.people),
      note: t('figures.peopleNote'),
    },
  } satisfies Record<string, Figure>;
}
