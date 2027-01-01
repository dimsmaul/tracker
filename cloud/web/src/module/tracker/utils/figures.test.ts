import type { TFunction } from 'i18next';
import type { AccountUsage } from '../types';

import { it, expect, describe } from 'vitest';

import { usageFigures, percentChange } from './figures';

// ----------------------------------------------------------------------

const t = ((key: string) => key) as unknown as TFunction;
const row = (cost: number | null) => ({ user_id: 1, cost_usd_estimate: cost }) as AccountUsage;

describe('figures', () => {
  it('rounds the percent change and skips an unknown or zero past', () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(1, 3)).toBe(-67);
    expect(percentChange(5, 0)).toBeNull();
    expect(percentChange(5, undefined)).toBeNull();
    expect(percentChange(null, 5)).toBeNull();
  });

  it('warns about the cost only when some rows have none', () => {
    expect(usageFigures(t, [row(1), row(null)]).cost.note).toBe('figures.costMissing');
    expect(usageFigures(t, [row(1)]).cost.note).toBe('figures.costNote');
    expect(usageFigures(t, [row(null)]).cost.note).toBe('figures.costNote');
  });
});
