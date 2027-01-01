import type { Query } from 'src/shared/hooks/use-api';
import type { Key, Rows, User, Named, People } from 'src/module/tracker/types';

import Button from '@mui/material/Button';

import { useTranslate } from 'src/locales';
import { Iconify } from 'src/shared/ui/iconify';
import { endpoints } from 'src/shared/lib/axios';
import { useApi } from 'src/shared/hooks/use-api';
import { Empty } from 'src/module/tracker/components/states';
import { DataTable } from 'src/module/tracker/components/data-table';
import { AddButton } from 'src/module/tracker/components/add-button';
import { TrackerPage } from 'src/module/tracker/components/tracker-page';

import { useColumns } from '../hooks/use-columns';
import { TeamsDialog } from '../components/teams-dialog';
import { PersonDrawer } from '../components/person-drawer';
import { LaptopDialog } from '../components/laptop-dialog';
import { PersonDialog } from '../components/person-dialog';
import { usePeoplePanels } from '../hooks/use-people-panels';

// ----------------------------------------------------------------------

type Panels = ReturnType<typeof usePeoplePanels>;

function PeoplePanels({ panels, users, teams }: { panels: Panels; users: User[]; teams: Named[] }) {
  return (
    <>
      <PersonDrawer
        open={panels.person.open}
        userId={panels.person.userId}
        onClose={panels.closePerson}
        onEdit={panels.openEdit}
        onAddLaptop={panels.openLaptop}
      />
      <LaptopDialog
        open={panels.laptop.open}
        userId={panels.laptop.userId}
        onClose={panels.closeLaptop}
      />
      <PersonDialog
        user={users.find((user) => user.id === panels.editing)}
        onClose={panels.closeEdit}
      />
      <TeamsDialog open={panels.teams.value} teams={teams} onClose={panels.teams.onFalse} />
    </>
  );
}

// ----------------------------------------------------------------------

const NOBODY: People = { users: [], teams: [] };

function usePeople() {
  const people = useApi<People>(endpoints.people);
  const keys = useApi<Rows<Key>>(endpoints.keys.list);
  const { users, teams } = people.data ?? NOBODY;
  const query: Query<User[]> = {
    data: people.data && keys.data ? users : undefined,
    error: people.error ?? keys.error,
    loading: people.loading || keys.loading,
    refetch: () => Promise.all([people.refetch(), keys.refetch()]),
  };
  return { query, users, teams, keys: keys.data?.rows ?? [] };
}

// ----------------------------------------------------------------------

function TeamsButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslate('tracker');
  return (
    <Button
      variant="outlined"
      color="inherit"
      onClick={onClick}
      startIcon={<Iconify icon="solar:users-group-rounded-bold" />}
    >
      {t('teams.title')}
    </Button>
  );
}

export function PeopleView() {
  const { t } = useTranslate('tracker');
  const { query, users, teams, keys } = usePeople();
  const panels = usePeoplePanels();
  const columns = useColumns({
    teams,
    keys,
    onView: panels.openPerson,
    onEdit: panels.openEdit,
    onAddLaptop: panels.openLaptop,
  });

  const add = <AddButton label={t('laptop.new')} onClick={() => panels.openLaptop()} />;

  const actions = (
    <>
      <TeamsButton onClick={panels.teams.onTrue} />
      {add}
    </>
  );

  return (
    <TrackerPage title={t('people.title')} subtitle={t('people.subtitle')} action={actions}>
      <DataTable
        caption={t('people.title')}
        query={query}
        columns={columns}
        rowKey={(row) => row.id}
        onRow={(row) => panels.openPerson(row.id)}
        search={(row) => row.name}
        searchLabel={t('people.search')}
        empty={
          <Empty icon="solar:monitor-bold" title={t('people.emptyTitle')} action={add}>
            {t('people.emptyDescription')}
          </Empty>
        }
      />
      <PeoplePanels panels={panels} users={users} teams={teams} />
    </TrackerPage>
  );
}
