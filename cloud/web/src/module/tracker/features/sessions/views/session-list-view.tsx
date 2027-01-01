import type { Rows, SessionRow } from 'src/module/tracker/types';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';

import { useTranslate } from 'src/locales';
import { endpoints } from 'src/shared/lib/axios';
import { withFilters } from 'src/shared/utils/filters';
import { rowsOf, useApi } from 'src/shared/hooks/use-api';
import { NoUsage } from 'src/module/tracker/components/no-usage';
import { useFilters } from 'src/module/tracker/hooks/use-filters';
import { useToolName } from 'src/module/tracker/hooks/use-options';
import { DataTable } from 'src/module/tracker/components/data-table';
import { TrackerPage } from 'src/module/tracker/components/tracker-page';
import { ExportButton } from 'src/module/tracker/components/export-button';
import { ReportFilters } from 'src/module/tracker/components/report-filters';

import { useColumns } from '../hooks/use-columns';

// ----------------------------------------------------------------------

export function SessionListView() {
  const { t } = useTranslate('tracker');
  const router = useRouter();
  const toolName = useToolName();
  const columns = useColumns();
  const { query } = useFilters();
  const report = useApi<Rows<SessionRow>>(withFilters(endpoints.reports.sessions, query), {
    keepPrevious: true,
  });

  const searchText = (row: SessionRow) =>
    [row.user, row.account, toolName(row.tool), ...(row.projects ?? []), row.session_id].join(' ');

  return (
    <TrackerPage
      title={t('sessions.title')}
      subtitle={t('sessions.subtitle')}
      action={<ExportButton kind="sessions" />}
    >
      <DataTable
        caption={t('sessions.title')}
        query={rowsOf(report)}
        columns={columns}
        rowKey={(row) => `${row.key_id}|${row.tool}|${row.session_id}`}
        onRow={(row) => router.push(paths.sessions.detail(row.key_id, row.tool, row.session_id))}
        search={searchText}
        filters={<ReportFilters />}
        empty={<NoUsage />}
        footnote={t('note')}
      />
    </TrackerPage>
  );
}
