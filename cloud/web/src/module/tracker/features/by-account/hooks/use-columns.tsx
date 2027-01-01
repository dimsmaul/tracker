import type { AccountUsage } from 'src/module/tracker/types';
import type { Column } from 'src/module/tracker/components/data-table';

import useMediaQuery from '@mui/material/useMediaQuery';

import { useTranslate } from 'src/locales';
import { usd } from 'src/shared/utils/format';
import { tokens } from 'src/module/tracker/utils/tokens';
import { useToolName } from 'src/module/tracker/hooks/use-options';
import { Clip, Person } from 'src/module/tracker/components/values';
import { amount, figure } from 'src/module/tracker/components/data-table';

// ----------------------------------------------------------------------

const ACCOUNT_WIDTH = { narrow: 144, wide: 256 };

export function useColumns(): Column<AccountUsage>[] {
  const { t } = useTranslate('tracker');
  const toolName = useToolName();
  const narrow = useMediaQuery((theme) => theme.breakpoints.down('lg'));

  return [
    {
      id: 'person',
      label: t('fields.person'),
      sort: (row) => row.user,
      cell: (row) => <Person name={row.user} />,
    },
    {
      id: 'account',
      label: t('fields.account'),
      sort: (row) => row.account,
      cell: (row) => (
        <Clip maxWidth={narrow ? ACCOUNT_WIDTH.narrow : ACCOUNT_WIDTH.wide}>{row.account}</Clip>
      ),
    },
    {
      id: 'tool',
      label: t('fields.tool'),
      sort: (row) => toolName(row.tool),
      cell: (row) => toolName(row.tool),
    },
    amount(t, 'requests', (row) => row.requests, narrow),
    amount(t, 'totalTokens', (row) => tokens([row]).total),
    figure(t, 'estimatedCost', (row) => row.cost_usd_estimate, usd),
    amount(t, 'direct', (row) => tokens([row]).direct, true),
    amount(t, 'cache', (row) => tokens([row]).cache, true),
    amount(t, 'tokensIn', (row) => row.tokens_input, true),
    amount(t, 'tokensOut', (row) => row.tokens_output, true),
    amount(t, 'cacheRead', (row) => row.tokens_cache_read, true),
    amount(t, 'cacheWrite', (row) => row.tokens_cache_write, true),
    amount(t, 'reasoning', (row) => row.tokens_reasoning, true),
  ];
}
