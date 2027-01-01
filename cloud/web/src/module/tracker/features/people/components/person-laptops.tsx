import type { Key } from 'src/module/tracker/types';

import { useState } from 'react';

import Card from '@mui/material/Card';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';

import { useTranslate } from 'src/locales';
import { toast } from 'src/shared/ui/snackbar';
import { Iconify } from 'src/shared/ui/iconify';
import { revokeKey } from 'src/module/tracker/api';
import { useSave } from 'src/shared/hooks/use-api';
import { when, isQuiet } from 'src/shared/utils/format';
import { ConfirmDialog } from 'src/shared/ui/confirm-dialog';
import { RowMenu } from 'src/module/tracker/components/row-menu';
import { Empty, SaveError } from 'src/module/tracker/components/states';
import { StatusLabel } from 'src/module/tracker/components/status-label';

// ----------------------------------------------------------------------

function RevokeDialog({ item, onClose }: { item: Key | null; onClose: () => void }) {
  const { t } = useTranslate('tracker');
  const save = useSave(
    () => revokeKey(item!.id),
    () => {
      toast.success(t('laptop.revoked'));
      onClose();
    }
  );

  return (
    <>
      <ConfirmDialog
        open={!!item}
        title={t('laptop.revokeTitle')}
        description={t('laptop.revokeDescription', { laptop: item?.name, person: item?.user })}
        confirmLabel={t('laptop.revoke')}
        confirmColor="error"
        onClose={onClose}
        onConfirm={() => save.run()}
      />
      <SaveError save={save} />
    </>
  );
}

// ----------------------------------------------------------------------

function LaptopItem({ item, onRevoke }: { item: Key; onRevoke: () => void }) {
  const { t } = useTranslate('tracker');
  const at = item.last_data_at;
  const quietText = at ? t('laptop.quiet', { at: when(at) }) : t('laptop.never');

  return (
    <ListItem divider sx={{ gap: 1.5, minHeight: 60, '&:last-of-type': { border: 0 } }}>
      <Iconify icon="solar:monitor-bold" sx={{ flexShrink: 0, color: 'text.secondary' }} />
      <ListItemText
        primary={item.name}
        secondary={isQuiet(at) ? quietText : t('laptop.lastData', { at: when(at) })}
        slotProps={{
          primary: { noWrap: true, variant: 'subtitle2' },
          secondary: { noWrap: true, variant: 'caption' },
        }}
      />
      <StatusLabel status={item.revoked_at ? 'revoked' : 'active'} />
      {!item.revoked_at && (
        <RowMenu
          name={item.name}
          actions={[
            {
              label: t('laptop.revoke'),
              icon: 'solar:forbidden-circle-bold',
              destructive: true,
              onSelect: onRevoke,
            },
          ]}
        />
      )}
    </ListItem>
  );
}

export function PersonLaptops({ laptops }: { laptops: Key[] }) {
  const { t } = useTranslate('tracker');
  const [revoking, setRevoking] = useState<Key | null>(null);
  const close = () => setRevoking(null);

  return (
    <>
      <Card variant="outlined">
        {laptops.length === 0 ? (
          <Empty icon="solar:monitor-bold" title={t('laptop.none')}>
            {t('laptop.noneHint')}
          </Empty>
        ) : (
          <List disablePadding>
            {laptops.map((item) => (
              <LaptopItem key={item.id} item={item} onRevoke={() => setRevoking(item)} />
            ))}
          </List>
        )}
      </Card>
      <RevokeDialog item={revoking} onClose={close} />
    </>
  );
}
