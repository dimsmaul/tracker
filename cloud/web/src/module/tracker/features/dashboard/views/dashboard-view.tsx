import type { Key, AccountUsage } from 'src/module/tracker/types';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';

import { useTranslate } from 'src/locales';
import { isQuiet } from 'src/shared/utils/format';
import { withFilters } from 'src/shared/utils/filters';
import { live } from 'src/module/tracker/utils/laptops';
import { Load } from 'src/module/tracker/components/states';
import { usageFigures } from 'src/module/tracker/utils/figures';
import { DateRangePicker } from 'src/shared/ui/date-range-picker';
import { useToolName } from 'src/module/tracker/hooks/use-options';
import { ToolChart } from 'src/module/tracker/components/token-chart';
import { FigureCards } from 'src/module/tracker/components/figure-cards';
import { TrackerPage } from 'src/module/tracker/components/tracker-page';

import { top } from '../utils/top';
import { useDashboard } from '../hooks/use-dashboard';
import { TopList, ListCard, Attention } from '../components/list-card';

// ----------------------------------------------------------------------

type DashboardData = ReturnType<typeof useDashboard>;

function Figures({ rows, data }: { rows: AccountUsage[]; data: DashboardData }) {
  const { t } = useTranslate('tracker');
  const figures = usageFigures(t, rows, data.previous.data?.rows);
  const byAccount = withFilters(paths.reports.accounts, data.period);

  const reporting = (keys: Key[]) => {
    const laptops = live(keys);
    const count = laptops.filter((key) => !isQuiet(key.last_data_at)).length;
    return t('dashboard.laptopsValue', { count, total: laptops.length });
  };

  return (
    <FigureCards
      figures={[
        { ...figures.tokens, to: byAccount },
        { ...figures.cost, to: byAccount },
        { ...figures.people, to: withFilters(paths.reports.daily, data.period) },
        {
          label: t('dashboard.laptops'),
          value: data.keys.data ? reporting(data.keys.data.rows) : null,
          note: t('dashboard.laptopsNote'),
          to: paths.people,
        },
      ]}
    />
  );
}

function Lists({ data }: { data: DashboardData }) {
  const { t } = useTranslate('tracker');
  const toolName = useToolName();
  const byAccount = withFilters(paths.reports.accounts, data.period);

  const people = (rows: AccountUsage[]) =>
    top(
      rows,
      (row) => String(row.user_id),
      (row) => ({ name: row.user, to: `${byAccount}&user=${row.user_id}` })
    );
  const accounts = (rows: AccountUsage[]) =>
    top(
      rows,
      (row) => `${row.tool}|${row.account}`,
      ({ tool, account }) => ({
        name: account,
        note: toolName(tool),
        to: `${byAccount}&${new URLSearchParams({ account, tool })}`,
      })
    );

  return (
    <Box
      sx={{
        gap: 3,
        display: 'grid',
        alignItems: 'start',
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(3, minmax(0, 1fr))' },
      }}
    >
      <ListCard title={t('dashboard.topPeople')} to={byAccount}>
        <Load query={data.accounts}>{({ rows }) => <TopList avatar items={people(rows)} />}</Load>
      </ListCard>
      <ListCard title={t('dashboard.topAccounts')} to={byAccount}>
        <Load query={data.accounts}>{({ rows }) => <TopList items={accounts(rows)} />}</Load>
      </ListCard>
      <ListCard title={t('dashboard.attention')} to={paths.people}>
        <Load query={data.keys}>{({ rows }) => <Attention keys={rows} />}</Load>
      </ListCard>
    </Box>
  );
}

export function DashboardView() {
  const { t } = useTranslate('tracker');
  const data = useDashboard();
  const { from, to, change } = data;

  return (
    <TrackerPage
      title={t('dashboard.title')}
      subtitle={t('dashboard.subtitle')}
      action={
        <DateRangePicker
          triggerLabel={t('filters.period')}
          startDate={from}
          endDate={to}
          onApply={({ start, end }) => change({ from: start, to: end })}
        />
      }
    >
      <Load query={data.accounts}>{({ rows }) => <Figures rows={rows} data={data} />}</Load>
      <ToolChart from={from} to={to} tools={data.tools} />
      <Lists data={data} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('note')}
      </Typography>
    </TrackerPage>
  );
}
