import type { Account } from 'src/module/tracker/types';
import type { Column } from 'src/module/tracker/components/data-table';

import { useTranslate } from 'src/locales';
import { when } from 'src/shared/utils/format';
import { Clip } from 'src/module/tracker/components/values';
import { RowMenu } from 'src/module/tracker/components/row-menu';
import { useToolName } from 'src/module/tracker/hooks/use-options';
import { StatusLabel } from 'src/module/tracker/components/status-label';

import { QuotaCell } from '../components/quota-cell';

// ----------------------------------------------------------------------

type Actions = {
  activating: boolean;
  onActivate: (account: Account) => void;
  onDeactivate: (account: Account) => void;
  onDelete: (account: Account) => void;
};

function AccountMenu({ account, actions }: { account: Account; actions: Actions }) {
  const { t } = useTranslate('tracker');
  return (
    <RowMenu
      name={account.account}
      actions={[
        account.active
          ? {
              label: t('accounts.deactivate'),
              icon: 'solar:stop-circle-bold',
              onSelect: () => actions.onDeactivate(account),
            }
          : {
              label: t('accounts.activate'),
              icon: 'solar:play-circle-bold',
              disabled: actions.activating,
              onSelect: () => actions.onActivate(account),
            },
        {
          label: t('accounts.delete'),
          icon: 'solar:trash-bin-trash-bold',
          destructive: true,
          onSelect: () => actions.onDelete(account),
        },
      ]}
    />
  );
}

export function useColumns(actions: Actions): Column<Account>[] {
  const { t } = useTranslate('tracker');
  const toolName = useToolName();

  return [
    {
      id: 'account',
      label: t('fields.account'),
      sort: (row) => row.account,
      cell: (row) => (
        <Clip maxWidth={320} sx={{ typography: 'body2' }}>
          {row.account}
        </Clip>
      ),
    },
    {
      id: 'tool',
      label: t('fields.tool'),
      sort: (row) => toolName(row.tool),
      cell: (row) => toolName(row.tool),
    },
    {
      id: 'status',
      label: t('fields.status'),
      sort: (row) => Number(row.active),
      cell: (row) => <StatusLabel status={row.active ? 'active' : 'inactive'} />,
    },
    {
      id: 'quota',
      label: t('fields.quota'),
      sort: (row) => (row.quota ? Math.max(...row.quota.map((quota) => quota.used_percent)) : null),
      cell: (row) => <QuotaCell account={row} />,
    },
    {
      id: 'registered',
      label: t('fields.registered'),
      sort: (row) => row.registered_at,
      cell: (row) => when(row.registered_at),
    },
    {
      id: 'actions',
      label: '',
      action: true,
      cell: (row) => <AccountMenu account={row} actions={actions} />,
    },
  ];
}
