import type { Key, User, Named } from 'src/module/tracker/types';
import type { Column } from 'src/module/tracker/components/data-table';

import Box from '@mui/material/Box';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';

import { useTranslate } from 'src/locales';
import { when, isQuiet } from 'src/shared/utils/format';
import { RowMenu } from 'src/module/tracker/components/row-menu';
import { live, lastData } from 'src/module/tracker/utils/laptops';
import { Clip, Person } from 'src/module/tracker/components/values';

// ----------------------------------------------------------------------

type Actions = {
  onView: (userId: number) => void;
  onEdit: (userId: number) => void;
  onAddLaptop: (userId: number) => void;
};
type Props = Actions & { teams: Named[]; keys: Key[] };

function Muted({ children }: { children: React.ReactNode }) {
  return (
    <Box component="span" sx={{ color: 'text.secondary' }}>
      {children}
    </Box>
  );
}

function PersonMenu({ user, onView, onEdit, onAddLaptop }: Actions & { user: User }) {
  const { t } = useTranslate('tracker');
  const router = useRouter();
  return (
    <RowMenu
      name={user.name}
      actions={[
        { label: t('viewDetail'), icon: 'solar:eye-bold', onSelect: () => onView(user.id) },
        { label: t('people.edit'), icon: 'solar:pen-bold', onSelect: () => onEdit(user.id) },
        {
          label: t('laptop.add'),
          icon: 'mingcute:add-line',
          onSelect: () => onAddLaptop(user.id),
        },
        {
          label: t('people.viewSessions'),
          icon: 'solar:chat-round-dots-bold',
          onSelect: () => router.push(`${paths.sessions.root}?user=${user.id}`),
        },
      ]}
    />
  );
}

function LaptopNames({ laptops }: { laptops: Key[] }) {
  if (laptops.length === 0) return <Muted>0</Muted>;
  const names = laptops.map((key) => key.name).join(', ');
  return <Clip maxWidth={320}>{`${laptops.length} · ${names}`}</Clip>;
}

export function useColumns({ teams, keys, ...actions }: Props): Column<User>[] {
  const { t } = useTranslate('tracker');
  const laptopsOf = (user: User) => keys.filter((key) => key.user_id === user.id);
  const teamOf = (user: User) => teams.find((team) => team.id === user.team_id)?.name;

  const lastSeen = (user: User) => {
    const at = lastData(laptopsOf(user));
    if (!isQuiet(at)) return when(at);
    return <Muted>{at ? t('laptop.quiet', { at: when(at) }) : t('laptop.never')}</Muted>;
  };

  return [
    {
      id: 'person',
      label: t('fields.person'),
      sort: (row) => row.name,
      cell: (row) => <Person name={row.name} />,
    },
    {
      id: 'team',
      label: t('fields.team'),
      sort: (row) => teamOf(row) ?? null,
      cell: (row) => {
        const team = teamOf(row);
        return team ? <Clip>{team}</Clip> : <Muted>{t('noTeam')}</Muted>;
      },
    },
    {
      id: 'laptops',
      label: t('fields.laptops'),
      sort: (row) => live(laptopsOf(row)).length,
      cell: (row) => <LaptopNames laptops={live(laptopsOf(row))} />,
    },
    {
      id: 'lastData',
      label: t('fields.lastData'),
      sort: (row) => lastData(laptopsOf(row)),
      cell: lastSeen,
    },
    {
      id: 'actions',
      label: '',
      action: true,
      cell: (row) => <PersonMenu user={row} {...actions} />,
    },
  ];
}
