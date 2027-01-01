import type { Column } from './types';

import { it, expect, describe } from 'vitest';

import { sortRows } from './use-data-table';

// ----------------------------------------------------------------------

type Row = { day: string; cost: number | null };

const columns: Column<Row>[] = [
  { id: 'cost', label: 'Cost', cell: (row) => row.cost, sort: (row) => row.cost, num: true },
];
const byDay = { by: (row: Row) => row.day, label: (key: string) => key };

const rows: Row[] = [
  { day: '2026-12-30', cost: 9 },
  { day: '2026-12-31', cost: null },
  { day: '2026-12-31', cost: 2 },
  { day: '2026-12-31', cost: 10 },
];

const desc = { column: 'cost', down: true };

describe('sortRows', () => {
  it('sorts numbers descending with nulls lowest', () => {
    expect(sortRows(rows, columns, desc).map((row) => row.cost)).toEqual([10, 9, 2, null]);
  });

  it('puts the newest group first and keeps the order inside a group', () => {
    expect(sortRows(rows, columns, desc, byDay).map((row) => row.cost)).toEqual([10, 2, null, 9]);
  });
});
