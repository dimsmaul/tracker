import type { Theme, SxProps } from '@mui/material/styles';

import Box from '@mui/material/Box';
import Avatar from '@mui/material/Avatar';
import Tooltip from '@mui/material/Tooltip';

import { useTranslate } from 'src/locales';
import { num, compact } from 'src/shared/utils/format';

// ----------------------------------------------------------------------

export function Value({ children }: { children: React.ReactNode }) {
  const { t } = useTranslate('tracker');
  if (children === null || children === undefined || children === '') {
    return (
      <Box component="span" sx={{ color: 'text.disabled' }}>
        {t('notAvailable')}
      </Box>
    );
  }
  return children;
}

type AmountProps = { value: number | null; detail?: React.ReactNode };

export function Amount({ value, detail }: AmountProps) {
  if (value === null) return <Value>{null}</Value>;
  return (
    <Tooltip
      title={
        <>
          <div>{num(value)}</div>
          {detail}
        </>
      }
    >
      <span>{compact(value)}</span>
    </Tooltip>
  );
}

type ClipProps = { children: string; maxWidth?: number; sx?: SxProps<Theme> };

export function Clip({ children, maxWidth = 224, sx }: ClipProps) {
  return (
    <Tooltip title={children}>
      <Box
        component="span"
        sx={[
          {
            maxWidth,
            display: 'block',
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
          },
          ...(Array.isArray(sx) ? sx : [sx]),
        ]}
      >
        {children}
      </Box>
    </Tooltip>
  );
}

// ----------------------------------------------------------------------

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

export function PersonAvatar({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <Avatar
      sx={{
        width: size,
        height: size,
        typography: 'caption',
        fontWeight: 'fontWeightSemiBold',
        color: 'text.secondary',
        bgcolor: 'background.neutral',
      }}
    >
      {initials(name)}
    </Avatar>
  );
}

export function Person({ name, maxWidth = 176 }: { name: string; maxWidth?: number }) {
  return (
    <Box component="span" sx={{ gap: 1.5, display: 'flex', alignItems: 'center' }}>
      <PersonAvatar name={name} />
      <Clip maxWidth={maxWidth} sx={{ typography: 'body2' }}>
        {name}
      </Clip>
    </Box>
  );
}
