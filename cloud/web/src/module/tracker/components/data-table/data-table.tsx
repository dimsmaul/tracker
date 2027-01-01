import type { Column, RowGroup } from './types';
import type { Query } from 'src/shared/hooks/use-api';
import type { DataTableState } from './use-data-table';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Table from '@mui/material/Table';
import Divider from '@mui/material/Divider';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';

import { useTranslate } from 'src/locales';
import { Scrollbar } from 'src/shared/ui/scrollbar';
import { SearchNotFound } from 'src/shared/ui/search-not-found';
import { TableSkeleton, TableHeadCustom, TablePaginationCustom } from 'src/shared/ui/table';

import { Failure } from '../states';
import { useDataTable } from './use-data-table';
import { DataTableRows } from './data-table-rows';
import { DataTableToolbar } from './data-table-toolbar';

// ----------------------------------------------------------------------

const ROWS = { small: 25, medium: 50, large: 100 };
const PAGE_SIZES = Object.values(ROWS);
const SKELETON_ROWS = 8;

type Props<T> = {
  query: Query<T[]>;
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  onRow?: (row: T) => void;
  caption: string;
  search: (row: T) => string;
  searchLabel?: string;
  filters?: React.ReactNode;
  group?: RowGroup<T>;
  empty: React.ReactNode;
  footnote?: string;
};

type GridProps<T> = Pick<Props<T>, 'caption' | 'rowKey' | 'onRow' | 'group'> & {
  state: DataTableState<T>;
  loading: boolean;
};

function Grid<T>({ state, loading, caption, ...rows }: GridProps<T>) {
  const { table, slice, found, visible } = state;

  return (
    <TableContainer>
      <Scrollbar sx={{ maxHeight: 'max(420px, calc(100dvh - 320px))' }}>
        <Table stickyHeader aria-label={caption} size="small" sx={{ '& td': { height: 52 } }}>
          <TableHeadCustom
            order={table.order}
            orderBy={table.orderBy}
            onSort={state.onSort}
            headCells={visible.map((column) => ({
              id: column.id,
              label: column.action ? '' : column.label,
              align: column.num ? 'right' : 'left',
              sortable: !!column.sort,
              sx: { whiteSpace: 'nowrap', height: 52 },
            }))}
          />
          <TableBody>
            {loading && <TableSkeleton rowCount={SKELETON_ROWS} cellCount={visible.length} />}
            {!loading && slice.length === 0 && (
              <TableRow>
                <TableCell colSpan={visible.length}>
                  <SearchNotFound query={state.term} sx={{ py: 8 }} />
                </TableCell>
              </TableRow>
            )}
            <DataTableRows rows={slice} found={found} columns={visible} {...rows} />
          </TableBody>
        </Table>
      </Scrollbar>
    </TableContainer>
  );
}

// ----------------------------------------------------------------------

type FooterProps<T> = { state: DataTableState<T>; footnote?: string; paged: boolean };

function Footer<T>({ state, footnote, paged }: FooterProps<T>) {
  const { t } = useTranslate('common');
  const { table, page, found } = state;
  if (!paged && !footnote) return null;

  return (
    <>
      <Divider />
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center' }}>
        {footnote && (
          <Typography variant="caption" sx={{ px: 2.5, py: 1.5, color: 'text.secondary' }}>
            {footnote}
          </Typography>
        )}
        {paged && (
          <TablePaginationCustom
            page={page}
            count={found.length}
            rowsPerPage={table.rowsPerPage}
            rowsPerPageOptions={PAGE_SIZES}
            onPageChange={table.onChangePage}
            onRowsPerPageChange={table.onChangeRowsPerPage}
            labelRowsPerPage={t('pagination.rowsPerPage')}
            sx={{ ml: 'auto' }}
          />
        )}
      </Box>
    </>
  );
}

// ----------------------------------------------------------------------

export function DataTable<T>({
  query,
  columns,
  search,
  searchLabel,
  filters,
  empty,
  footnote,
  ...grid
}: Props<T>) {
  const { t } = useTranslate('tracker');
  const rows = query.data ?? [];
  const state = useDataTable({ rows, columns, search, group: grid.group });
  const loading = query.data === undefined;
  const failed = loading && !!query.error;
  const nothing = !loading && rows.length === 0;

  return (
    <Card>
      <DataTableToolbar
        term={state.term}
        columns={columns}
        visible={state.visible}
        filters={filters}
        searchLabel={searchLabel ?? t('table.search')}
        onSearch={state.onSearch}
        onToggle={state.onToggle}
      />
      <Divider />
      {failed && (
        <Box sx={{ p: 2.5 }}>
          <Failure error={query.error} retry={query.refetch} />
        </Box>
      )}
      {nothing && empty}
      {!failed && !nothing && <Grid state={state} loading={loading} {...grid} />}
      <Footer state={state} footnote={footnote} paged={rows.length > 0} />
    </Card>
  );
}
