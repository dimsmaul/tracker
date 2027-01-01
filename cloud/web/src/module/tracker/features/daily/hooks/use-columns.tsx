import type { DailyUsage } from 'src/module/tracker/types';
import type { Column } from 'src/module/tracker/components/data-table';

import { useTranslate } from 'src/locales';
import { tokens } from 'src/module/tracker/utils/tokens';
import { num, usd, duration } from 'src/shared/utils/format';
import { Amount, Person } from 'src/module/tracker/components/values';
import { list, amount, figure } from 'src/module/tracker/components/data-table';

// ----------------------------------------------------------------------

function TotalTokens({ rows }: { rows: DailyUsage[] }) {
  const { t } = useTranslate('tracker');
  const { direct, cache, total } = tokens(rows);
  const unknown = t('notAvailableInline');
  return (
    <Amount
      value={total}
      detail={
        <>
          <div>{`${t('fields.direct')}: ${num(direct) ?? unknown}`}</div>
          <div>{`${t('fields.cache')}: ${num(cache) ?? unknown}`}</div>
        </>
      }
    />
  );
}

export function useColumns(): Column<DailyUsage>[] {
  const { t } = useTranslate('tracker');
  return [
    {
      id: 'person',
      label: t('fields.person'),
      sort: (row) => row.user,
      cell: (row) => <Person name={row.user} />,
    },
    figure(t, 'activeTime', (row) => row.active_seconds, duration),
    figure(t, 'sessions', (row) => row.sessions, num),
    {
      id: 'totalTokens',
      label: t('fields.totalTokens'),
      num: true,
      sort: (row) => tokens([row]).total,
      cell: (row) => <TotalTokens rows={[row]} />,
      total: (rows) => <TotalTokens rows={rows} />,
    },
    figure(t, 'estimatedCost', (row) => row.cost_usd_estimate, usd),
    amount(t, 'direct', (row) => tokens([row]).direct, true),
    amount(t, 'cache', (row) => tokens([row]).cache, true),
    list(t, 'projects', (row) => row.projects),
    amount(t, 'tokensIn', (row) => row.tokens_input, true),
    amount(t, 'tokensOut', (row) => row.tokens_output, true),
    amount(t, 'cacheRead', (row) => row.tokens_cache_read, true),
    amount(t, 'cacheWrite', (row) => row.tokens_cache_write, true),
    amount(t, 'reasoning', (row) => row.tokens_reasoning, true),
    amount(t, 'linesAdded', (row) => row.lines_added, true),
    amount(t, 'linesRemoved', (row) => row.lines_removed, true),
    amount(t, 'commits', (row) => row.commits, true),
    amount(t, 'pullRequests', (row) => row.pull_requests, true),
  ];
}
