import type { TFunction } from 'i18next';
import type { SessionRow } from 'src/module/tracker/types';
import type { Column } from 'src/module/tracker/components/data-table';

import useMediaQuery from '@mui/material/useMediaQuery';

import { useTranslate } from 'src/locales';
import { usd, when } from 'src/shared/utils/format';
import { tokens } from 'src/module/tracker/utils/tokens';
import { useToolName } from 'src/module/tracker/hooks/use-options';
import { Clip, Value, Person } from 'src/module/tracker/components/values';
import { list, amount, figure } from 'src/module/tracker/components/data-table';

// ----------------------------------------------------------------------

const ACCOUNT_WIDTH = { narrow: 112, wide: 144 };

function extraColumns(t: TFunction): Column<SessionRow>[] {
  return [
    {
      id: 'lastActive',
      label: t('fields.lastActive'),
      optional: true,
      sort: (row) => row.last_active_at,
      cell: (row) => <Value>{when(row.last_active_at)}</Value>,
    },
    list(t, 'projects', (row) => row.projects),
    list(t, 'models', (row) => row.models),
    {
      id: 'sessionId',
      label: t('fields.sessionId'),
      optional: true,
      cell: (row) => <Clip>{row.session_id}</Clip>,
    },
  ];
}

export function useColumns(): Column<SessionRow>[] {
  const { t } = useTranslate('tracker');
  const toolName = useToolName();
  const narrow = useMediaQuery((theme) => theme.breakpoints.down('lg'));

  return [
    {
      id: 'started',
      label: t('fields.started'),
      sort: (row) => row.started_at,
      cell: (row) => when(row.started_at),
    },
    {
      id: 'person',
      label: t('fields.person'),
      sort: (row) => row.user,
      cell: (row) => <Person name={row.user} maxWidth={128} />,
    },
    {
      id: 'tool',
      label: t('fields.tool'),
      optional: narrow,
      sort: (row) => toolName(row.tool),
      cell: (row) => toolName(row.tool),
    },
    {
      id: 'account',
      label: t('fields.account'),
      sort: (row) => row.account,
      cell: (row) => (
        <Clip maxWidth={narrow ? ACCOUNT_WIDTH.narrow : ACCOUNT_WIDTH.wide}>{row.account}</Clip>
      ),
    },
    amount(t, 'requests', (row) => row.requests, narrow),
    amount(t, 'direct', (row) => tokens([row]).direct),
    figure(t, 'estimatedCost', (row) => row.cost_usd_estimate, usd),
    amount(t, 'tokensIn', (row) => row.tokens_input, true),
    amount(t, 'tokensOut', (row) => row.tokens_output, true),
    ...extraColumns(t),
  ];
}
