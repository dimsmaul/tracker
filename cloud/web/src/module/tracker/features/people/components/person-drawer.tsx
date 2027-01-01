import type { Key, Rows, User, People } from 'src/module/tracker/types';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';
import { Iconify } from 'src/shared/ui/iconify';
import { endpoints } from 'src/shared/lib/axios';
import { useApi } from 'src/shared/hooks/use-api';
import { Load, Empty } from 'src/module/tracker/components/states';
import { PersonAvatar } from 'src/module/tracker/components/values';

import { DrawerSection } from './drawer-section';
import { PersonLaptops } from './person-laptops';
import { PersonWeek, PersonSessions } from './person-usage';

// ----------------------------------------------------------------------

type Actions = { onEdit: (userId: number) => void; onAddLaptop: (userId: number) => void };
type DetailProps = Actions & { user: User; team: string };

function PersonDetail({ user, team, onEdit, onAddLaptop }: DetailProps) {
  const { t } = useTranslate('tracker');
  const keys = useApi<Rows<Key>>(endpoints.keys.list);
  const laptops = (keys.data?.rows ?? []).filter((key) => key.user_id === user.id);

  return (
    <>
      <Stack spacing={2} sx={{ p: 2.5, borderBottom: 1, borderColor: 'divider' }}>
        <Box sx={{ pr: 5, gap: 2, display: 'flex', alignItems: 'center' }}>
          <PersonAvatar name={user.name} size={48} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" component="h2" noWrap>
              {user.name}
            </Typography>
            <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>
              {team}
            </Typography>
          </Box>
        </Box>
        <Box sx={{ gap: 1, display: 'flex' }}>
          <Button
            variant="outlined"
            onClick={() => onAddLaptop(user.id)}
            startIcon={<Iconify icon="mingcute:add-line" />}
          >
            {t('laptop.new')}
          </Button>
          <Button
            variant="outlined"
            color="inherit"
            onClick={() => onEdit(user.id)}
            startIcon={<Iconify icon="solar:pen-bold" />}
          >
            {t('people.edit')}
          </Button>
        </Box>
      </Stack>
      <Stack spacing={3} sx={{ p: 2.5, overflowY: 'auto' }}>
        <PersonWeek userId={user.id} laptops={laptops} />
        <DrawerSection title={t('fields.laptops')}>
          <Load query={keys} rows={2}>
            {() => <PersonLaptops laptops={laptops} />}
          </Load>
        </DrawerSection>
        <PersonSessions userId={user.id} />
      </Stack>
    </>
  );
}

// ----------------------------------------------------------------------

type Props = Actions & { open: boolean; userId: number | null; onClose: () => void };

export function PersonDrawer({ open, userId, onClose, ...actions }: Props) {
  const { t } = useTranslate(['tracker', 'common']);
  const people = useApi<People>(endpoints.people);

  const content = ({ users, teams }: People) => {
    const user = users.find((item) => item.id === userId);
    if (!user) return <Empty icon="solar:user-rounded-bold" title={t('people.missing')} />;
    const team = teams.find((item) => item.id === user.team_id)?.name ?? t('noTeam');
    return <PersonDetail key={user.id} user={user} team={team} {...actions} />;
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: { 'aria-label': t('fields.person'), sx: { width: 1, maxWidth: 520 } },
      }}
    >
      <IconButton
        onClick={onClose}
        aria-label={t('common:actions.close')}
        sx={{ top: 16, right: 16, zIndex: 1, position: 'absolute' }}
      >
        <Iconify icon="mingcute:close-line" />
      </IconButton>
      <Load query={people}>{content}</Load>
    </Drawer>
  );
}
