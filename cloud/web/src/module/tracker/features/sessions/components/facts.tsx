import type { IconifyName } from 'src/shared/ui/iconify';

import { useBoolean } from 'minimal-shared/hooks';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import Typography from '@mui/material/Typography';

import { Iconify } from 'src/shared/ui/iconify';
import { Value } from 'src/module/tracker/components/values';

// ----------------------------------------------------------------------

export type Fact = { label: string; value: React.ReactNode; wide?: boolean };

export function Facts({ items }: { items: Fact[] }) {
  return (
    <Box component="dl" sx={{ m: 0, gap: 2, display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
      {items.map(({ label, value, wide }) => (
        <Box key={label} sx={{ minWidth: 0, gridColumn: wide ? '1 / -1' : undefined }}>
          <Typography component="dt" variant="caption" sx={{ color: 'text.secondary' }}>
            {label}
          </Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, overflowWrap: 'anywhere' }}>
            <Value>{value}</Value>
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

// ----------------------------------------------------------------------

type FoldProps = { label: string; icon: IconifyName; children: React.ReactNode };

export function Fold({ label, icon, children }: FoldProps) {
  const open = useBoolean();
  return (
    <Box sx={{ minWidth: 0 }}>
      <Button
        size="small"
        color="inherit"
        onClick={open.onToggle}
        aria-expanded={open.value}
        startIcon={<Iconify icon={icon} />}
        endIcon={
          <Iconify
            icon={open.value ? 'eva:arrow-ios-upward-fill' : 'eva:arrow-ios-downward-fill'}
          />
        }
        sx={{ color: 'text.secondary', textAlign: 'left' }}
      >
        {label}
      </Button>
      <Collapse in={open.value} mountOnEnter unmountOnExit>
        <Stack spacing={2} sx={{ pt: 1.5 }}>
          {children}
        </Stack>
      </Collapse>
    </Box>
  );
}
