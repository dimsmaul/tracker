import type { Rows, Account } from 'src/module/tracker/types';

import { useState } from 'react';
import { useBoolean } from 'minimal-shared/hooks';

import { useTranslate } from 'src/locales';
import { toast } from 'src/shared/ui/snackbar';
import { endpoints } from 'src/shared/lib/axios';
import { setAccountActive } from 'src/module/tracker/api';
import { rowsOf, useApi, useSave } from 'src/shared/hooks/use-api';
import { useToolName } from 'src/module/tracker/hooks/use-options';
import { DataTable } from 'src/module/tracker/components/data-table';
import { AddButton } from 'src/module/tracker/components/add-button';
import { Empty, SaveError } from 'src/module/tracker/components/states';
import { TrackerPage } from 'src/module/tracker/components/tracker-page';

import { useColumns } from '../hooks/use-columns';
import { DeleteDialog, AddAccountDialog, DeactivateDialog } from '../components/account-dialogs';

// ----------------------------------------------------------------------

export function AccountsView() {
  const { t } = useTranslate('tracker');
  const toolName = useToolName();
  const accounts = useApi<Rows<Account>>(endpoints.accounts.list);
  const adding = useBoolean();
  const [deactivating, setDeactivating] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState<Account | null>(null);
  const activate = useSave(
    (account: Account) => setAccountActive(account.id, true),
    () => toast.success(t('accounts.activated'))
  );
  const columns = useColumns({
    activating: activate.pending,
    onActivate: activate.run,
    onDeactivate: setDeactivating,
    onDelete: setDeleting,
  });

  const add = <AddButton label={t('accounts.new')} onClick={adding.onTrue} />;

  return (
    <TrackerPage title={t('accounts.title')} subtitle={t('accounts.subtitle')} action={add}>
      <DataTable
        caption={t('accounts.title')}
        query={rowsOf(accounts)}
        columns={columns}
        rowKey={(row) => row.id}
        search={(row) => `${row.account} ${toolName(row.tool)}`}
        empty={
          <Empty icon="solar:atom-bold-duotone" title={t('accounts.emptyTitle')} action={add}>
            {t('accounts.emptyDescription')}
          </Empty>
        }
      />

      <AddAccountDialog open={adding.value} onClose={adding.onFalse} />
      <DeactivateDialog account={deactivating} onClose={() => setDeactivating(null)} />
      <DeleteDialog account={deleting} onClose={() => setDeleting(null)} />
      <SaveError save={activate} />
    </TrackerPage>
  );
}
