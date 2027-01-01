import type { Rows, DailyUsage } from '../types';
import type { Query } from 'src/shared/hooks/use-api';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import { useTheme } from '@mui/material/styles';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import { LineChart, lineClasses } from '@mui/x-charts/LineChart';

import { useTranslate } from 'src/locales';
import { day, num, compact } from 'src/shared/utils/format';

import { byDay } from '../utils/tokens';
import { Load, Failure, Loading } from './states';

// ----------------------------------------------------------------------

const CHART_HEIGHT = 280;
const AXIS_WIDTH = 56;

type Daily = Query<Rows<DailyUsage>>;
type Series = { id: string; label: string; data: (number | null)[] };
type PlotProps = { days: string[]; totals: (number | null)[]; series: Series[] };

function Plot({ days, totals, series }: PlotProps) {
  const { t } = useTranslate('tracker');
  const { palette } = useTheme().vars;
  const colors = [
    palette.primary.main,
    palette.info.main,
    palette.warning.main,
    palette.error.main,
  ];
  const unknown = t('notAvailable');

  const dayLabel = (value: string, context: { location: string }) => {
    if (context.location === 'tick') return day(value, 'short');
    const total = num(totals[days.indexOf(value)]) ?? unknown;
    return t('chart.dayTotal', { day: day(value), total });
  };

  return (
    <LineChart
      height={CHART_HEIGHT}
      xAxis={[{ data: days, scaleType: 'point', valueFormatter: dayLabel }]}
      yAxis={[{ min: 0, width: AXIS_WIDTH, valueFormatter: (value: number) => compact(value) }]}
      grid={{ horizontal: true }}
      series={series.map((item, index) => ({
        ...item,
        area: true,
        stack: 'tokens',
        curve: 'monotoneX',
        showMark: days.length === 1,
        color: colors[index % colors.length],
        valueFormatter: (value) => num(value) ?? unknown,
      }))}
      sx={{
        [`& .${lineClasses.area}`]: { fillOpacity: 0.24 },
        [`& .${lineClasses.line}`]: { strokeWidth: 2 },
      }}
    />
  );
}

// ----------------------------------------------------------------------

function ChartCard({ description, children }: { description: string; children: React.ReactNode }) {
  const { t } = useTranslate('tracker');
  return (
    <Card>
      <CardHeader title={t('chart.title')} subheader={description} />
      <Box sx={{ p: 2 }}>{children}</Box>
    </Card>
  );
}

function Nothing() {
  const { t } = useTranslate('tracker');
  return (
    <Box sx={{ height: CHART_HEIGHT, display: 'grid', placeItems: 'center' }}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('chart.nothing')}
      </Typography>
    </Box>
  );
}

// ----------------------------------------------------------------------

type Period = { from: string; to: string };

export function SplitChart({ query, from, to }: Period & { query: Daily }) {
  const { t } = useTranslate('tracker');

  const plot = (rows: DailyUsage[]) => {
    if (rows.length === 0) return <Nothing />;
    const found = rows.map((row) => row.day).sort();
    const points = byDay(rows, from || found[0], to || found[found.length - 1]);
    return (
      <Plot
        days={points.map((point) => point.day)}
        totals={points.map((point) => point.total)}
        series={[
          { id: 'direct', label: t('fields.direct'), data: points.map((point) => point.direct) },
          { id: 'cache', label: t('fields.cache'), data: points.map((point) => point.cache) },
        ]}
      />
    );
  };

  return (
    <ChartCard description={t('chart.split')}>
      <Load query={query}>{({ rows }) => plot(rows)}</Load>
    </ChartCard>
  );
}

// ----------------------------------------------------------------------

export type ToolUsage = { id: string; name: string; query: Daily };

function ToolPlot({ tools, from, to }: Period & { tools: ToolUsage[] }) {
  const failed = tools.find((tool) => tool.query.error && !tool.query.data);
  if (failed) return <Failure error={failed.query.error} retry={failed.query.refetch} />;
  if (tools.length === 0 || tools.some((tool) => !tool.query.data)) return <Loading rows={7} />;

  const used = tools
    .map(({ id, name, query }) => ({ id, name, rows: query.data?.rows ?? [] }))
    .filter((tool) => tool.rows.length > 0);
  if (used.length === 0) return <Nothing />;

  const points = byDay(
    used.flatMap((tool) => tool.rows),
    from,
    to
  );
  return (
    <Plot
      days={points.map((point) => point.day)}
      totals={points.map((point) => point.total)}
      series={used.map(({ id, name, rows }) => ({
        id,
        label: name,
        data: byDay(rows, from, to).map((point) => point.total),
      }))}
    />
  );
}

export function ToolChart(props: Period & { tools: ToolUsage[] }) {
  const { t } = useTranslate('tracker');
  return (
    <ChartCard description={t('chart.byTool')}>
      <ToolPlot {...props} />
    </ChartCard>
  );
}
