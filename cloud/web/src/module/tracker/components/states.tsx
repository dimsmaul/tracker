import type { IconifyName } from 'src/shared/ui/iconify';
import type { Save, Query } from 'src/shared/hooks/use-api';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';
import { Iconify } from 'src/shared/ui/iconify';
import { ErrorDialog } from 'src/shared/ui/error-dialog';
import { useErrorMessage } from 'src/shared/hooks/use-error-message';

// ----------------------------------------------------------------------

type EmptyProps = {
  title: string;
  icon?: IconifyName;
  action?: React.ReactNode;
  children?: React.ReactNode;
};

export function Empty({ title, icon = 'solar:inbox-bold', action, children }: EmptyProps) {
  return (
    <Box
      sx={{
        px: 3,
        py: 6,
        gap: 1,
        display: 'flex',
        textAlign: 'center',
        alignItems: 'center',
        flexDirection: 'column',
      }}
    >
      <Iconify icon={icon} width={40} sx={{ color: 'text.disabled', mb: 1 }} />
      <Typography variant="h6">{title}</Typography>
      {children && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {children}
        </Typography>
      )}
      {action && (
        <Box sx={{ mt: 2, gap: 1, display: 'flex', flexWrap: 'wrap', justifyContent: 'center' }}>
          {action}
        </Box>
      )}
    </Box>
  );
}

export function Failure({ error, retry }: { error: unknown; retry: () => unknown }) {
  const { t } = useTranslate('tracker');
  const message = useErrorMessage();
  return (
    <Alert
      severity="error"
      action={
        <Button color="inherit" size="small" onClick={() => void retry()}>
          {t('tryAgain')}
        </Button>
      }
    >
      {message(error)}
    </Alert>
  );
}

export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <Box role="status" aria-busy sx={{ py: 1 }}>
      {Array.from({ length: rows }, (_, row) => (
        <Skeleton key={row} height={36} />
      ))}
    </Box>
  );
}

type LoadProps<T> = { query: Query<T>; rows?: number; children: (data: T) => React.ReactNode };

export function Load<T>({ query, rows, children }: LoadProps<T>) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) return <Failure error={query.error} retry={query.refetch} />;
  return <Loading rows={rows} />;
}

export function SaveError<V>({ save, prefix = '' }: { save: Save<V>; prefix?: string }) {
  const message = useErrorMessage();
  return (
    <ErrorDialog
      open={!!save.error}
      message={`${prefix}${message(save.error)}`}
      onClose={save.clearError}
    />
  );
}
