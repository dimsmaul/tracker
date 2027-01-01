import type { Rows, AuditRow } from 'src/module/tracker/types';
import type { Column } from 'src/module/tracker/components/data-table';

import { useTranslate } from 'src/locales';
import { Label } from 'src/shared/ui/label';
import { when } from 'src/shared/utils/format';
import { endpoints } from 'src/shared/lib/axios';
import { useApi } from 'src/shared/hooks/use-api';
import { Clip } from 'src/module/tracker/components/values';
import { Empty } from 'src/module/tracker/components/states';
import { DataTable } from 'src/module/tracker/components/data-table';
import { DashboardLink } from 'src/module/tracker/components/no-usage';
import { TrackerPage } from 'src/module/tracker/components/tracker-page';

// ----------------------------------------------------------------------

type Entry = AuditRow & { index: number };

export function AuditView() {
  const { t } = useTranslate('tracker');
  const audit = useApi<Rows<AuditRow>>(endpoints.audit);
  const action = (row: AuditRow) => t(`audit.actions.${row.action}`, row.action);

  const columns: Column<Entry>[] = [
    { id: 'time', label: t('fields.time'), sort: (row) => row.at, cell: (row) => when(row.at) },
    { id: 'admin', label: t('fields.admin'), sort: (row) => row.admin, cell: (row) => row.admin },
    {
      id: 'action',
      label: t('fields.action'),
      sort: action,
      cell: (row) => <Label variant="soft">{action(row)}</Label>,
    },
    {
      id: 'target',
      label: t('fields.target'),
      sort: (row) => row.target,
      cell: (row) => <Clip maxWidth={420}>{row.target}</Clip>,
    },
  ];

  return (
    <TrackerPage title={t('audit.title')} subtitle={t('audit.subtitle')}>
      <DataTable
        caption={t('audit.title')}
        query={{ ...audit, data: audit.data?.rows.map((row, index) => ({ ...row, index })) }}
        columns={columns}
        rowKey={(row) => row.index}
        search={(row) => `${row.admin} ${action(row)} ${row.target}`}
        empty={
          <Empty
            icon="solar:bill-list-bold"
            title={t('audit.emptyTitle')}
            action={<DashboardLink />}
          >
            {t('audit.emptyDescription')}
          </Empty>
        }
      />
    </TrackerPage>
  );
}
