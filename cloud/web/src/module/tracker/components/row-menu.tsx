import type { IconifyName } from 'src/shared/ui/iconify';

import { usePopover } from 'minimal-shared/hooks';

import Divider from '@mui/material/Divider';
import MenuList from '@mui/material/MenuList';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';

import { useTranslate } from 'src/locales';
import { Iconify } from 'src/shared/ui/iconify';
import { CustomPopover } from 'src/shared/ui/custom-popover';

// ----------------------------------------------------------------------

export type RowAction = {
  label: string;
  icon: IconifyName;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
};

export function RowMenu({ name, actions }: { name: string; actions: RowAction[] }) {
  const { t } = useTranslate('tracker');
  const { open, anchorEl, onOpen, onClose } = usePopover<HTMLButtonElement>();

  return (
    <>
      <IconButton
        size="small"
        color={open ? 'inherit' : 'default'}
        aria-label={t('actionsFor', { name })}
        onClick={onOpen}
      >
        <Iconify icon="eva:more-vertical-fill" />
      </IconButton>

      <CustomPopover
        open={open}
        anchorEl={anchorEl}
        onClose={onClose}
        slotProps={{ arrow: { placement: 'right-top' } }}
      >
        <MenuList autoFocusItem={open}>
          {actions.flatMap(({ label, icon, onSelect, destructive, disabled }) => [
            destructive && <Divider key={`${label}-divider`} sx={{ borderStyle: 'dashed' }} />,
            <MenuItem
              key={label}
              disabled={disabled}
              onClick={() => {
                onClose();
                onSelect();
              }}
              sx={{ color: destructive ? 'error.main' : undefined }}
            >
              <Iconify icon={icon} />
              {label}
            </MenuItem>,
          ])}
        </MenuList>
      </CustomPopover>
    </>
  );
}
