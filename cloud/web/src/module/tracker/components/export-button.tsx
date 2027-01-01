import Button from '@mui/material/Button';

import { useTranslate } from 'src/locales';
import { Iconify } from 'src/shared/ui/iconify';
import { endpoints } from 'src/shared/lib/axios';
import { withFilters } from 'src/shared/utils/filters';

import { useFilters } from '../hooks/use-filters';

// ----------------------------------------------------------------------

export function ExportButton({ kind }: { kind: 'accounts' | 'daily' | 'sessions' }) {
  const { t } = useTranslate('tracker');
  const { query } = useFilters();
  return (
    <Button
      variant="outlined"
      color="inherit"
      component="a"
      download
      href={withFilters(endpoints.reports.exportCsv, `kind=${kind}&${query}`)}
      startIcon={<Iconify icon="solar:download-bold" />}
    >
      {t('exportCsv')}
    </Button>
  );
}
