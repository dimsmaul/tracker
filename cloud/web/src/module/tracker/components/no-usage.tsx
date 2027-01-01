import Button from '@mui/material/Button';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';

import { Empty } from './states';
import { useFilters } from '../hooks/use-filters';

// ----------------------------------------------------------------------

export function DashboardLink() {
  const { t } = useTranslate('tracker');
  return (
    <Button variant="outlined" color="inherit" component={RouterLink} href={paths.dashboard}>
      {t('goToDashboard')}
    </Button>
  );
}

export function NoUsage() {
  const { t } = useTranslate('tracker');
  const { filtered, reset, showMonth } = useFilters();
  const kind = filtered ? 'filtered' : 'quiet';

  return (
    <Empty
      icon="solar:calendar-date-bold"
      title={t(`noUsage.${kind}.title`)}
      action={
        <>
          <Button variant="contained" onClick={filtered ? reset : showMonth}>
            {t(`noUsage.${kind}.action`)}
          </Button>
          <DashboardLink />
        </>
      }
    >
      {t(`noUsage.${kind}.description`)}
    </Empty>
  );
}
