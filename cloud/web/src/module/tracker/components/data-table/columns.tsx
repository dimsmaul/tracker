import type { TFunction } from 'i18next';
import type { Column } from './types';

import { sum } from 'src/shared/utils/format';

import { Clip, Value, Amount } from '../values';

// ----------------------------------------------------------------------

type Read<T> = (row: T) => number | null;

export function amount<T>(t: TFunction, id: string, read: Read<T>, optional = false): Column<T> {
  return {
    id,
    label: t(`fields.${id}`),
    num: true,
    optional,
    sort: read,
    cell: (row) => <Amount value={read(row)} />,
    total: (rows) => <Amount value={sum(rows.map(read))} />,
  };
}

export function figure<T>(
  t: TFunction,
  id: string,
  read: Read<T>,
  format: (value: number | null) => string | null
): Column<T> {
  return {
    id,
    label: t(`fields.${id}`),
    num: true,
    sort: read,
    cell: (row) => <Value>{format(read(row))}</Value>,
    total: (rows) => <Value>{format(sum(rows.map(read)))}</Value>,
  };
}

export function list<T>(t: TFunction, id: string, read: (row: T) => string[] | null): Column<T> {
  return {
    id,
    label: t(`fields.${id}`),
    optional: true,
    cell: (row) => {
      const items = read(row);
      return items?.length ? <Clip>{items.join(', ')}</Clip> : <Value>{null}</Value>;
    },
  };
}
