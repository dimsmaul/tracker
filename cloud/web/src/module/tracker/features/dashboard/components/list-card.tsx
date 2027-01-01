import type { Top } from '../utils/top';
import type { Key } from 'src/module/tracker/types';

import Card from '@mui/material/Card';
import List from '@mui/material/List';
import Button from '@mui/material/Button';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import ListItemText from '@mui/material/ListItemText';
import ListItemButton from '@mui/material/ListItemButton';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';
import { Iconify } from 'src/shared/ui/iconify';
import { when, isQuiet } from 'src/shared/utils/format';
import { live } from 'src/module/tracker/utils/laptops';
import { Amount, PersonAvatar } from 'src/module/tracker/components/values';

import { LIST_LENGTH } from '../utils/top';

// ----------------------------------------------------------------------

type ListCardProps = { title: string; to: string; children: React.ReactNode };

export function ListCard({ title, to, children }: ListCardProps) {
  const { t } = useTranslate('tracker');
  return (
    <Card sx={{ minWidth: 0 }}>
      <CardHeader
        title={title}
        action={
          <Button
            size="small"
            color="inherit"
            component={RouterLink}
            href={to}
            endIcon={<Iconify icon="eva:arrow-ios-forward-fill" width={18} sx={{ ml: -0.5 }} />}
          >
            {t('viewAll')}
          </Button>
        }
      />
      {children}
    </Card>
  );
}

export function Quiet({ children }: { children: React.ReactNode }) {
  return (
    <Typography variant="body2" sx={{ p: 3, color: 'text.secondary' }}>
      {children}
    </Typography>
  );
}

// ----------------------------------------------------------------------

type RowProps = { to: string; icon?: React.ReactNode; end?: React.ReactNode } & Pick<
  Top,
  'name' | 'note'
>;

function Row({ to, icon, name, note, end }: RowProps) {
  return (
    <ListItemButton component={RouterLink} href={to} sx={{ gap: 2, px: 3, minHeight: 56 }}>
      {icon}
      <ListItemText
        primary={name}
        secondary={note}
        title={name}
        slotProps={{
          primary: { noWrap: true, variant: 'subtitle2' },
          secondary: { noWrap: true, variant: 'caption' },
        }}
      />
      {end}
    </ListItemButton>
  );
}

export function TopList({ items, avatar }: { items: Top[]; avatar?: boolean }) {
  const { t } = useTranslate('tracker');
  if (items.length === 0) return <Quiet>{t('chart.nothing')}</Quiet>;
  return (
    <List sx={{ py: 1.5 }}>
      {items.map(({ id, total, ...item }) => (
        <Row
          key={id}
          {...item}
          icon={avatar && <PersonAvatar name={item.name} />}
          end={
            <Typography variant="body2" sx={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
              <Amount value={total} />
            </Typography>
          }
        />
      ))}
    </List>
  );
}

export function Attention({ keys }: { keys: Key[] }) {
  const { t } = useTranslate('tracker');
  const laptops = live(keys);
  const quiet = laptops.filter((key) => isQuiet(key.last_data_at));
  if (laptops.length === 0) return <Quiet>{t('dashboard.noLaptops')}</Quiet>;
  if (quiet.length === 0) return <Quiet>{t('dashboard.allReporting')}</Quiet>;

  const lastSeen = (at: string | null) =>
    at ? t('laptop.lastData', { at: when(at) }) : t('laptop.never');

  return (
    <List sx={{ py: 1.5 }}>
      {quiet.slice(0, LIST_LENGTH).map((key) => (
        <Row
          key={key.id}
          to={`${paths.people}?person=${key.user_id}`}
          name={key.name}
          note={`${key.user} · ${lastSeen(key.last_data_at)}`}
          icon={<Iconify icon="solar:danger-triangle-bold" sx={{ color: 'warning.main' }} />}
        />
      ))}
    </List>
  );
}
