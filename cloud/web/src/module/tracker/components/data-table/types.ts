export type SortValue = string | number | null;

export type Column<T> = {
  id: string;
  label: string;
  cell: (row: T) => React.ReactNode;
  sort?: (row: T) => SortValue;
  total?: (rows: T[]) => React.ReactNode;
  num?: boolean;
  optional?: boolean;
  action?: boolean;
};

export type RowGroup<T> = { by: (row: T) => string; label: (key: string) => string };
