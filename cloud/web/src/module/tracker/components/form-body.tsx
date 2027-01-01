import { useBoolean } from 'minimal-shared/hooks';
import { use, useState, useEffect, useCallback, createContext } from 'react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { useTranslate } from 'src/locales';
import { Iconify } from 'src/shared/ui/iconify';
import { MotionDialog } from 'src/shared/ui/animate';

// ----------------------------------------------------------------------

type Hold = () => () => void;

type DialogState = {
  full: boolean;
  busy: boolean;
  toggle: () => void;
  onClose: () => void;
  holdBusy: Hold;
  holdKeep: Hold;
};

const DialogContext = createContext<DialogState>(null as never);

function useHolds() {
  const [count, setCount] = useState(0);
  const hold = useCallback(() => {
    setCount((current) => current + 1);
    return () => setCount((current) => current - 1);
  }, []);
  return [count > 0, hold] as const;
}

function useHold(active: boolean, hold: Hold) {
  useEffect(() => (active ? hold() : undefined), [active, hold]);
}

export function useBusy(busy: boolean) {
  useHold(busy, use(DialogContext).holdBusy);
}

// ----------------------------------------------------------------------

type DialogProps = { open: boolean; onClose: () => void; children: React.ReactNode };

export function FormDialog({ open, onClose, children }: DialogProps) {
  const [busy, holdBusy] = useHolds();
  const [kept, holdKeep] = useHolds();
  const full = useBoolean();
  const { onFalse } = full;

  useEffect(() => {
    if (!open) onFalse();
  }, [open, onFalse]);

  const state = { full: full.value, toggle: full.onToggle, busy, onClose, holdBusy, holdKeep };

  return (
    <MotionDialog
      open={open}
      onClose={busy || kept ? undefined : onClose}
      fullScreen={full.value}
      fullWidth
      maxWidth="xs"
    >
      <DialogContext value={state}>{children}</DialogContext>
    </MotionDialog>
  );
}

// ----------------------------------------------------------------------

export function DialogHeader({ title }: { title: string }) {
  const { t } = useTranslate('common');
  const { full, busy, toggle, onClose } = use(DialogContext);
  const expand = t(full ? 'actions.collapse' : 'actions.expand');

  return (
    <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 2, pr: 2.5 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>{title}</Box>
      <Tooltip title={expand}>
        <IconButton size="small" onClick={toggle} aria-label={expand}>
          <Iconify icon={full ? 'eva:collapse-fill' : 'eva:expand-fill'} width={18} />
        </IconButton>
      </Tooltip>
      <IconButton size="small" onClick={onClose} disabled={busy} aria-label={t('actions.close')}>
        <Iconify icon="mingcute:close-line" width={18} />
      </IconButton>
    </DialogTitle>
  );
}

// ----------------------------------------------------------------------

export function SubmitButton({
  pending,
  disabled,
  children,
}: {
  pending: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="submit"
      variant="contained"
      startIcon={<Iconify icon="solar:check-circle-bold" />}
      loading={pending}
      disabled={disabled}
    >
      {children}
    </Button>
  );
}

// ----------------------------------------------------------------------

type BodyProps = {
  title: string;
  description?: React.ReactNode;
  busy?: boolean;
  keep?: boolean;
  actions: React.ReactNode;
  children?: React.ReactNode;
};

export function FormBody({
  title,
  description,
  busy = false,
  keep = false,
  actions,
  children,
}: BodyProps) {
  useBusy(busy);
  useHold(keep, use(DialogContext).holdKeep);

  return (
    <>
      <DialogHeader title={title} />
      <DialogContent dividers sx={{ py: 3 }}>
        <Stack spacing={3}>
          {description && (
            <Typography variant="body2" sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>
              {description}
            </Typography>
          )}
          {children}
        </Stack>
      </DialogContent>
      <DialogActions>{actions}</DialogActions>
    </>
  );
}
