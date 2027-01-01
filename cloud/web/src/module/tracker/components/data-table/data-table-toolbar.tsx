import type { Column } from './types';

import { usePopover } from 'minimal-shared/hooks';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import MenuList from '@mui/material/MenuList';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';

import { useTranslate } from 'src/locales';
import { Iconify } from 'src/shared/ui/iconify';
import { CustomPopover } from 'src/shared/ui/custom-popover';

// ----------------------------------------------------------------------

type ColumnMenuProps<T> = {
  columns: Column<T>[];
  visible: Column<T>[];
  onToggle: (id: string) => void;
};

function ColumnMenu<T>({ columns, visible, onToggle }: ColumnMenuProps<T>) {
  const { t } = useTranslate('tracker');
  const { open, anchorEl, onOpen, onClose } = usePopover<HTMLButtonElement>();
  const hideable = columns.slice(1).filter((column) => !column.action);

  return (
    <>
      <Button
        variant="outlined"
        color="inherit"
        onClick={onOpen}
        startIcon={<Iconify icon="ic:round-view-list" />}
        sx={{ height: 40, flexShrink: 0 }}
      >
        {t('table.columns')}
      </Button>
      <CustomPopover open={open} anchorEl={anchorEl} onClose={onClose}>
        <MenuList autoFocusItem={open} sx={{ maxHeight: 400, overflowY: 'auto' }}>
          {hideable.map((column) => {
            const checked = visible.includes(column);
            return (
              <MenuItem
                key={column.id}
                role="menuitemcheckbox"
                aria-checked={checked}
                onClick={() => onToggle(column.id)}
              >
                <Checkbox
                  size="small"
                  disableRipple
                  checked={checked}
                  tabIndex={-1}
                  sx={{ p: 0 }}
                />
                {column.label}
              </MenuItem>
            );
          })}
        </MenuList>
      </CustomPopover>
    </>
  );
}

// ----------------------------------------------------------------------

type Props<T> = ColumnMenuProps<T> & {
  term: string;
  searchLabel: string;
  filters?: React.ReactNode;
  onSearch: (value: string) => void;
};

export function DataTableToolbar<T>({ term, filters, onSearch, searchLabel, ...menu }: Props<T>) {
  return (
    <Box
      sx={{
        p: 2.5,
        gap: 2,
        display: 'flex',
        flexWrap: { md: 'wrap' },
        flexDirection: filters ? { xs: 'column', md: 'row' } : 'row',
        alignItems: filters ? { md: 'center' } : 'center',
      }}
    >
      <TextField
        size="small"
        type="search"
        value={term}
        placeholder={searchLabel}
        onChange={(event) => onSearch(event.target.value)}
        sx={{ flex: { xs: filters ? 'none' : 1, md: '1 1 240px' } }}
        slotProps={{
          htmlInput: { 'aria-label': searchLabel },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <Iconify icon="eva:search-fill" sx={{ color: 'text.disabled' }} />
              </InputAdornment>
            ),
          },
        }}
      />
      {filters}
      <ColumnMenu {...menu} />
    </Box>
  );
}
