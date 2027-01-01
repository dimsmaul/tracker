import type { Column, RowGroup, SortValue } from './types';

import { useState } from 'react';

import { useTable } from 'src/shared/ui/table';

// ----------------------------------------------------------------------

function compare(a: SortValue, b: SortValue) {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return typeof a === 'string' ? a.localeCompare(String(b)) : a - Number(b);
}

type Order = { column?: string; down: boolean };

export function sortRows<T>(rows: T[], columns: Column<T>[], order: Order, group?: RowGroup<T>) {
  const read = columns.find((column) => column.id === order.column)?.sort;
  const direction = order.down ? -1 : 1;
  const sorted = read ? [...rows].sort((a, b) => compare(read(a), read(b)) * direction) : [...rows];
  return group ? sorted.sort((a, b) => group.by(b).localeCompare(group.by(a))) : sorted;
}

// ----------------------------------------------------------------------

type Props<T> = {
  rows: T[];
  columns: Column<T>[];
  search: (row: T) => string;
  group?: RowGroup<T>;
};

export function useDataTable<T>({ rows, columns, search, group }: Props<T>) {
  const table = useTable({ defaultOrderBy: '', defaultRowsPerPage: 25 });
  const [term, setTerm] = useState('');
  const [toggled, setToggled] = useState<string[]>([]);

  const needle = term.trim().toLowerCase();
  const found = needle ? rows.filter((row) => search(row).toLowerCase().includes(needle)) : rows;
  const order = { column: table.orderBy, down: table.order === 'desc' };
  const sorted = sortRows(found, columns, order, group);

  const lastPage = Math.max(0, Math.ceil(sorted.length / table.rowsPerPage) - 1);
  const page = Math.min(table.page, lastPage);
  const start = page * table.rowsPerPage;

  const onSort = (id: string) => {
    const first = columns.find((column) => column.id === id)?.num ? 'desc' : 'asc';
    const flipped = table.order === 'asc' ? 'desc' : 'asc';
    table.setOrder(table.orderBy === id ? flipped : first);
    table.setOrderBy(id);
    table.onResetPage();
  };

  return {
    table,
    page,
    found,
    term,
    onSort,
    slice: sorted.slice(start, start + table.rowsPerPage),
    visible: columns.filter(
      (column) => column.action || Boolean(column.optional) === toggled.includes(column.id)
    ),
    onSearch: (value: string) => {
      setTerm(value);
      table.onResetPage();
    },
    onToggle: (id: string) =>
      setToggled(toggled.includes(id) ? toggled.filter((other) => other !== id) : [...toggled, id]),
  };
}

export type DataTableState<T> = ReturnType<typeof useDataTable<T>>;
