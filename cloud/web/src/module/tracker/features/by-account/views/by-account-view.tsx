import type { Rows, DailyUsage, AccountUsage } from 'src/module/tracker/types';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';

import { useTranslate } from 'src/locales';
import { endpoints } from 'src/shared/lib/axios';
import { withFilters } from 'src/shared/utils/filters';
import { rowsOf, useApi } from 'src/shared/hooks/use-api';
import { usageFigures } from 'src/module/tracker/utils/figures';
import { NoUsage } from 'src/module/tracker/components/no-usage';
import { useFilters } from 'src/module/tracker/hooks/use-filters';
import { useToolName } from 'src/module/tracker/hooks/use-options';
import { DataTable } from 'src/module/tracker/components/data-table';
import { SplitChart } from 'src/module/tracker/components/token-chart';
import { FigureCards } from 'src/module/tracker/components/figure-cards';
import { TrackerPage } from 'src/module/tracker/components/tracker-page';
import { ExportButton } from 'src/module/tracker/components/export-button';
import { ReportFilters } from 'src/module/tracker/components/report-filters';

import { useColumns } from '../hooks/use-columns';

// ----------------------------------------------------------------------

export function ByAccountView() {
  const { t } = useTranslate('tracker');
  const router = useRouter();
  const toolName = useToolName();
  const columns = useColumns();
  const { params, query, from, to } = useFilters();
  const accounts = useApi<Rows<AccountUsage>>(withFilters(endpoints.reports.accounts, query), {
    keepPrevious: true,
  });
  const daily = useApi<Rows<DailyUsage>>(withFilters(endpoints.reports.daily, query), {
    keepPrevious: true,
  });
  const rows = accounts.data?.rows ?? [];
  const figures = usageFigures(t, rows);

  const openSessions = (row: AccountUsage) => {
    const next = new URLSearchParams(params);
    next.set('user', String(row.user_id));
    next.set('account', row.account);
    next.set('tool', row.tool);
    router.push(withFilters(paths.sessions.root, next.toString()));
  };

  return (
    <TrackerPage
      title={t('byAccount.title')}
      subtitle={t('byAccount.subtitle')}
      action={<ExportButton kind="accounts" />}
    >
      {rows.length > 0 && (
        <FigureCards figures={[figures.tokens, figures.cost, figures.requests, figures.people]} />
      )}
      <DataTable
        caption={t('byAccount.title')}
        query={rowsOf(accounts)}
        columns={columns}
        rowKey={(row) => `${row.tool}|${row.account}|${row.user_id}`}
        onRow={openSessions}
        search={(row) => `${row.user} ${row.account} ${toolName(row.tool)}`}
        filters={<ReportFilters />}
        empty={<NoUsage />}
        footnote={t('note')}
      />
      {rows.length > 0 && <SplitChart query={daily} from={from} to={to} />}
    </TrackerPage>
  );
}
