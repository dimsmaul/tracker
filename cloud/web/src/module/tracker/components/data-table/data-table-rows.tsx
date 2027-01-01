import type { Column, RowGroup } from './types';

import { Fragment } from 'react';

import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';

// ----------------------------------------------------------------------

const alignOf = <T,>(column: Column<T>) => (column.num || column.action ? 'right' : 'left');

const stop = (event: React.SyntheticEvent) => event.stopPropagation();

type DataRowProps<T> = { row: T; columns: Column<T>[]; onRow?: (row: T) => void };

function DataRow<T>({ row, columns, onRow }: DataRowProps<T>) {
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    onRow?.(row);
  };

  return (
    <TableRow
      hover
      {...(onRow && { tabIndex: 0, onKeyDown, onClick: () => onRow(row) })}
      sx={{
        cursor: onRow ? 'pointer' : undefined,
        '&:focus-visible': {
          outline: '2px solid',
          outlineOffset: -2,
          outlineColor: 'primary.main',
        },
      }}
    >
      {columns.map((column) => (
        <TableCell
          key={column.id}
          align={alignOf(column)}
          onClick={column.action ? stop : undefined}
          sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
        >
          {column.cell(row)}
        </TableCell>
      ))}
    </TableRow>
  );
}

// ----------------------------------------------------------------------

type GroupRowProps<T> = { label: string; members: T[]; columns: Column<T>[] };

function GroupRow<T>({ label, members, columns }: GroupRowProps<T>) {
  return (
    <TableRow sx={{ bgcolor: 'background.neutral' }}>
      {columns.map((column, position) => (
        <TableCell
          key={column.id}
          align={alignOf(column)}
          sx={{ typography: 'subtitle2', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
        >
          {position === 0 ? label : column.total?.(members)}
        </TableCell>
      ))}
    </TableRow>
  );
}

// ----------------------------------------------------------------------

type Props<T> = {
  rows: T[];
  found: T[];
  columns: Column<T>[];
  group?: RowGroup<T>;
  rowKey: (row: T) => string | number;
  onRow?: (row: T) => void;
};

export function DataTableRows<T>({ rows, found, columns, group, rowKey, onRow }: Props<T>) {
  return rows.map((row, index) => {
    const key = group?.by(row);
    const starts = group && (index === 0 || group.by(rows[index - 1]) !== key);
    return (
      <Fragment key={rowKey(row)}>
        {starts && key !== undefined && (
          <GroupRow
            label={group.label(key)}
            members={found.filter((other) => group.by(other) === key)}
            columns={columns}
          />
        )}
        <DataRow row={row} columns={columns} onRow={onRow} />
      </Fragment>
    );
  });
}
