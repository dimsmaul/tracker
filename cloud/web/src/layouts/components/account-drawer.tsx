import { useRef, useState } from 'react';
import { useBoolean } from 'minimal-shared/hooks';

import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import Avatar from '@mui/material/Avatar';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';

import { toast } from 'src/shared/ui/snackbar';
import { Iconify } from 'src/shared/ui/iconify';
import { allLangs, useTranslate } from 'src/locales';
import { ConfirmDialog } from 'src/shared/ui/confirm-dialog';
import { useAuthContext } from 'src/module/core/features/auth/hooks';
import { useErrorMessage } from 'src/shared/hooks/use-error-message';
import { useSettingsContext } from 'src/module/core/features/settings';

// ----------------------------------------------------------------------

type AccountDrawerProps = { compact?: boolean };

type AccountRowProps = AccountDrawerProps & { name: string; open: boolean; onClick: () => void };

const MENU_MIN_WIDTH = 220;

function AccountRow({ compact, name, open, onClick }: AccountRowProps) {
  const { t } = useTranslate('navigation');
  return (
    <ButtonBase
      aria-label={t('account.menu')}
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={onClick}
      sx={{
        gap: 1.25,
        width: 1,
        minWidth: 0,
        display: 'flex',
        borderRadius: 1,
        px: compact ? 0 : 1,
        py: compact ? 0 : 0.75,
        justifyContent: compact ? 'center' : 'flex-start',
        '&:hover': { bgcolor: 'action.hover' },
      }}
    >
      <Avatar
        alt={name}
        sx={{ width: 40, height: 40, bgcolor: 'primary.main', color: 'primary.contrastText' }}
      >
        {name.charAt(0).toUpperCase()}
      </Avatar>
      {!compact && (
        <>
          <Box sx={{ minWidth: 0, flexGrow: 1, textAlign: 'left' }}>
            <Typography variant="subtitle2" noWrap>
              {name}
            </Typography>
            <Typography variant="caption" noWrap component="p" sx={{ color: 'text.secondary' }}>
              {t('account.role')}
            </Typography>
          </Box>
          <Iconify
            icon={open ? 'eva:arrow-ios-downward-fill' : 'eva:arrow-ios-upward-fill'}
            sx={{ color: 'text.secondary', flexShrink: 0 }}
          />
        </>
      )}
    </ButtonBase>
  );
}

function SignOutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslate('navigation');
  const { signOut } = useAuthContext();
  const message = useErrorMessage();

  const handleConfirm = async () => {
    try {
      await signOut();
    } catch (error) {
      toast.error(message(error));
    }
  };

  return (
    <ConfirmDialog
      open={open}
      title={t('account.logoutConfirm.title')}
      description={t('account.logoutConfirm.description')}
      confirmLabel={t('account.logout')}
      confirmColor="error"
      onClose={onClose}
      onConfirm={handleConfirm}
    />
  );
}

export function AccountDrawer({ compact }: AccountDrawerProps) {
  const settings = useSettingsContext();
  const { admin } = useAuthContext();
  const { t, currentLang, onChangeLang } = useTranslate('navigation');
  const row = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const menu = useBoolean();
  const signingOut = useBoolean();

  const openMenu = () => {
    setAnchor(row.current);
    menu.onTrue();
  };
  const pick = (action: () => void) => () => {
    menu.onFalse();
    action();
  };

  return (
    <>
      <Box ref={row} sx={{ width: 1 }}>
        <AccountRow compact={compact} name={admin ?? ''} open={menu.value} onClick={openMenu} />
      </Box>

      <Menu
        anchorEl={anchor}
        open={menu.value}
        onClose={menu.onFalse}
        anchorOrigin={{ vertical: -8, horizontal: 'left' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{
          paper: { sx: { width: anchor?.offsetWidth, minWidth: MENU_MIN_WIDTH } },
        }}
      >
        <MenuItem onClick={pick(settings.onToggleDrawer)}>
          <Iconify icon="solar:palette-bold-duotone" />
          {t('account.theme')}
        </MenuItem>
        {allLangs.map((lang) => (
          <MenuItem
            key={lang.value}
            selected={lang.value === currentLang.value}
            onClick={pick(() => onChangeLang(lang.value))}
          >
            <Iconify icon="solar:flag-bold" />
            {lang.label}
          </MenuItem>
        ))}
        <Divider sx={{ my: 0.5 }} />
        <MenuItem onClick={pick(signingOut.onTrue)} sx={{ color: 'error.main' }}>
          <Iconify icon="ic:round-power-settings-new" />
          {t('account.logout')}
        </MenuItem>
      </Menu>

      <SignOutDialog open={signingOut.value} onClose={signingOut.onFalse} />
    </>
  );
}
