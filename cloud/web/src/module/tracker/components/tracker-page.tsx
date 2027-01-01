import Stack from '@mui/material/Stack';

import { CONFIG } from 'src/shared/config';
import { PageHeader } from 'src/shared/ui/page-header';
import { DashboardContent } from 'src/layouts/dashboard';

// ----------------------------------------------------------------------

type Props = {
  title: string;
  subtitle?: string;
  backHref?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
};

export function TrackerPage({ title, children, ...header }: Props) {
  return (
    <DashboardContent maxWidth="xl">
      <title>{`${title} - ${CONFIG.appName}`}</title>
      <PageHeader title={title} {...header} />
      <Stack spacing={3}>{children}</Stack>
    </DashboardContent>
  );
}
