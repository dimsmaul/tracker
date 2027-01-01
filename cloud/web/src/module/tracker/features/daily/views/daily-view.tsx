import type { Rows, DailyUsage } from 'src/module/tracker/types';

import { useTranslate } from 'src/locales';
import { day } from 'src/shared/utils/format';
import { endpoints } from 'src/shared/lib/axios';
import { withFilters } from 'src/shared/utils/filters';
import { rowsOf, useApi } from 'src/shared/hooks/use-api';
import { NoUsage } from 'src/module/tracker/components/no-usage';
import { useFilters } from 'src/module/tracker/hooks/use-filters';
import { DataTable } from 'src/module/tracker/components/data-table';
import { TrackerPage } from 'src/module/tracker/components/tracker-page';
import { ExportButton } from 'src/module/tracker/components/export-button';
import { ReportFilters } from 'src/module/tracker/components/report-filters';

import { useColumns } from '../hooks/use-columns';

// ----------------------------------------------------------------------

export function DailyView() {
  const { t } = useTranslate('tracker');
  const { query } = useFilters();
  const columns = useColumns();
  const report = useApi<Rows<DailyUsage>>(withFilters(endpoints.reports.daily, query), {
    keepPrevious: true,
  });

  return (
    <TrackerPage
      title={t('daily.title')}
      subtitle={t('daily.subtitle')}
      action={<ExportButton kind="daily" />}
    >
      <DataTable
        caption={t('daily.title')}
        query={rowsOf(report)}
        columns={columns}
        rowKey={(row) => `${row.day}|${row.user_id}`}
        search={(row) => `${row.user} ${day(row.day)} ${row.projects?.join(', ') ?? ''}`}
        group={{ by: (row) => row.day, label: (key) => day(key) }}
        filters={<ReportFilters />}
        empty={<NoUsage />}
        footnote={t('note')}
      />
    </TrackerPage>
  );
}
