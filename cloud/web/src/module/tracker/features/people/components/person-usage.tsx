import type { Key, Rows, DailyUsage, SessionRow } from 'src/module/tracker/types';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import List from '@mui/material/List';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import ListItemText from '@mui/material/ListItemText';
import ListItemButton from '@mui/material/ListItemButton';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';
import { endpoints } from 'src/shared/lib/axios';
import { useApi } from 'src/shared/hooks/use-api';
import { tokens } from 'src/module/tracker/utils/tokens';
import { lastData } from 'src/module/tracker/utils/laptops';
import { Load } from 'src/module/tracker/components/states';
import { num, sum, usd, when } from 'src/shared/utils/format';
import { useToolName } from 'src/module/tracker/hooks/use-options';
import { WEEK, range, withFilters } from 'src/shared/utils/filters';
import { Value, Amount } from 'src/module/tracker/components/values';

import { DrawerSection } from './drawer-section';

// ----------------------------------------------------------------------

const LATEST = 5;
const MUTED = 'text.secondary';

function Nothing({ children }: { children: React.ReactNode }) {
  return (
    <Card variant="outlined" sx={{ p: 2, typography: 'body2', color: MUTED }}>
      {children}
    </Card>
  );
}

function WeekFigures({ rows, last }: { rows: DailyUsage[]; last: string | null }) {
  const { t } = useTranslate('tracker');
  const figures = {
    totalTokens: <Amount value={tokens(rows).total} />,
    estimatedCost: usd(sum(rows.map((row) => row.cost_usd_estimate))),
    sessions: num(sum(rows.map((row) => row.sessions))),
    lastData: when(last),
  };
  return (
    <Box sx={{ gap: 1.5, display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
      {Object.entries(figures).map(([key, value]) => (
        <Card key={key} variant="outlined" sx={{ p: 2 }}>
          <Typography variant="caption" sx={{ color: MUTED }}>
            {t(`fields.${key}`)}
          </Typography>
          <Typography variant={key === 'lastData' ? 'subtitle2' : 'h6'} component="p">
            <Value>{value}</Value>
          </Typography>
        </Card>
      ))}
    </Box>
  );
}

export function PersonWeek({ userId, laptops }: { userId: number; laptops: Key[] }) {
  const { t } = useTranslate('tracker');
  const period = new URLSearchParams({ ...range(WEEK), user: String(userId) });
  const daily = useApi<Rows<DailyUsage>>(withFilters(endpoints.reports.daily, period.toString()));
  const last = lastData(laptops);
  const lastSeen = last ? t('laptop.lastData', { at: when(last) }) : t('laptop.never');

  return (
    <DrawerSection title={t('people.week')}>
      <Load query={daily} rows={3}>
        {({ rows }) =>
          rows.length > 0 ? (
            <WeekFigures rows={rows} last={last} />
          ) : (
            <Nothing>{`${t('people.quietWeek')} ${lastSeen}`}</Nothing>
          )
        }
      </Load>
    </DrawerSection>
  );
}

// ----------------------------------------------------------------------

function SessionItem({ row }: { row: SessionRow }) {
  const { t } = useTranslate('tracker');
  const toolName = useToolName();
  return (
    <ListItemButton
      divider
      component={RouterLink}
      href={paths.sessions.detail(row.key_id, row.tool, row.session_id)}
      sx={{ gap: 2, '&:last-of-type': { border: 0 } }}
    >
      <ListItemText
        primary={when(row.started_at)}
        secondary={`${toolName(row.tool)} · ${row.account}`}
        slotProps={{
          primary: { noWrap: true, variant: 'subtitle2' },
          secondary: { noWrap: true, variant: 'caption' },
        }}
      />
      <Box sx={{ flexShrink: 0, textAlign: 'right', typography: 'body2' }}>
        <Amount value={tokens([row]).direct} />
        <Typography variant="caption" component="p" sx={{ color: MUTED }}>
          {t('people.inOut')}
        </Typography>
      </Box>
    </ListItemButton>
  );
}

export function PersonSessions({ userId }: { userId: number }) {
  const { t } = useTranslate('tracker');
  const query = `user=${userId}`;
  const sessions = useApi<Rows<SessionRow>>(withFilters(endpoints.reports.sessions, query));

  return (
    <DrawerSection
      title={t('people.latest')}
      action={
        <Button
          size="small"
          color="inherit"
          component={RouterLink}
          href={withFilters(paths.sessions.root, query)}
        >
          {t('viewAll')}
        </Button>
      }
    >
      <Load query={sessions} rows={3}>
        {({ rows }) =>
          rows.length > 0 ? (
            <Card variant="outlined">
              <List disablePadding>
                {rows.slice(0, LATEST).map((row) => (
                  <SessionItem key={`${row.key_id}|${row.tool}|${row.session_id}`} row={row} />
                ))}
              </List>
            </Card>
          ) : (
            <Nothing>{t('people.noSessions')}</Nothing>
          )
        }
      </Load>
    </DrawerSection>
  );
}
