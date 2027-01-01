import { it, expect, describe } from 'vitest';

import { day, num, sum, usd, when, wibDay, isQuiet } from './format';
import { range, presets, effective, filterQuery, previousRange } from './filters';

describe('WIB dates', () => {
  it('moves to the next day after 17:00 UTC', () => {
    expect(wibDay(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01');
    expect(wibDay(new Date('2026-12-31T16:59:59Z'))).toBe('2026-12-31');
  });

  it('formats in WIB with English month names', () => {
    expect(when('2026-12-31T07:02:00.000Z')).toMatch(/^31 Dec 2026.*14:02 WIB$/);
    expect(day('2026-12-31')).toMatch(/^Thu,? 31 Dec 2026$/);
  });

  it('builds inclusive ranges', () => {
    const now = new Date('2026-12-31T20:00:00Z');
    expect(range(1, now)).toEqual({ from: '2027-01-01', to: '2027-01-01' });
    expect(range(7, now)).toEqual({ from: '2026-12-26', to: '2027-01-01' });
  });

  it('builds the date picker presets and the period before a range', () => {
    const now = new Date('2026-12-31T20:00:00Z');
    expect(presets(now).lastMonth).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(presets(now).thisMonth).toEqual({ from: '2027-01-01', to: '2027-01-01' });
    expect(previousRange('2026-12-26', '2027-01-01')).toEqual({
      from: '2026-12-19',
      to: '2026-12-25',
    });
  });
});

describe('numbers', () => {
  it('uses English separators', () => {
    expect(num(1234567)).toBe('1,234,567');
    expect(usd(1234.5)).toBe('US$1,234.50');
    expect(usd(0.0042)).toBe('US$0.0042');
  });

  it('never turns null into zero', () => {
    expect(num(null)).toBeNull();
    expect(usd(null)).toBeNull();
    expect(sum([null, null])).toBeNull();
    expect(sum([null, 2, 3])).toBe(5);
    expect(num(0)).toBe('0');
  });

  it('marks a key quiet after 24 hours', () => {
    const now = Date.parse('2027-01-01T00:00:00Z');
    expect(isQuiet(null, now)).toBe(true);
    expect(isQuiet('2026-12-30T23:59:00Z', now)).toBe(true);
    expect(isQuiet('2026-12-31T01:00:00Z', now)).toBe(false);
  });
});

describe('URL filters', () => {
  it('keeps only known, non-empty filters', () => {
    const params = new URLSearchParams('from=2026-12-01&user=3&team=&key=aut_x');
    expect(filterQuery(params)).toBe('from=2026-12-01&user=3');
  });

  it('falls back to a period only when none is set', () => {
    expect(effective(new URLSearchParams('user=3')).get('from')).not.toBeNull();
    expect(effective(new URLSearchParams('from=2026-12-01')).get('to')).toBeNull();
  });
});
