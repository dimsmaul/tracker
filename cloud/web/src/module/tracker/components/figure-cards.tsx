import type { Figure } from '../utils/figures';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Link from '@mui/material/Link';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';

import { RouterLink } from 'src/routes/components';

import { useTranslate } from 'src/locales';
import { Label } from 'src/shared/ui/label';
import { Iconify } from 'src/shared/ui/iconify';

import { Value } from './values';

// ----------------------------------------------------------------------

function Trend({ percent }: { percent: number }) {
  const { t } = useTranslate('tracker');
  const icon = percent < 0 ? 'eva:trending-down-fill' : 'eva:trending-up-fill';
  return (
    <Tooltip title={t('figures.compared')}>
      <Label variant="soft" startIcon={<Iconify icon={icon} />}>
        {`${percent > 0 ? '+' : ''}${percent}%`}
      </Label>
    </Tooltip>
  );
}

function FigureTitle({ label, to }: Pick<Figure, 'label' | 'to'>) {
  if (!to) return label;
  return (
    <Link
      component={RouterLink}
      href={to}
      color="inherit"
      underline="none"
      sx={{ '&::after': { content: '""', position: 'absolute', inset: 0 } }}
    >
      {label}
    </Link>
  );
}

function FigureCard({ label, value, exact, percent, note, to }: Figure) {
  return (
    <Card sx={{ p: 3, '&:hover': to ? { bgcolor: 'background.neutral' } : undefined }}>
      <Box sx={{ gap: 1, minHeight: 24, display: 'flex', justifyContent: 'space-between' }}>
        <Typography variant="subtitle2" sx={{ color: 'text.secondary' }}>
          <FigureTitle label={label} to={to} />
        </Typography>
        {percent !== null && percent !== undefined && <Trend percent={percent} />}
      </Box>
      <Typography variant="h3" component="p" sx={{ my: 1, fontVariantNumeric: 'tabular-nums' }}>
        <Tooltip title={exact && exact !== value ? exact : ''}>
          <Box component="span" sx={{ zIndex: 1, position: 'relative' }}>
            <Value>{value}</Value>
          </Box>
        </Tooltip>
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {note}
      </Typography>
    </Card>
  );
}

export function FigureCards({ figures }: { figures: Figure[] }) {
  return (
    <Box
      sx={{
        gap: 3,
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
      }}
    >
      {figures.map((figure) => (
        <FigureCard key={figure.label} {...figure} />
      ))}
    </Box>
  );
}
