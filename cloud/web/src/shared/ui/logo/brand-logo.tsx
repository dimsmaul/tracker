import type { LinkProps } from '@mui/material/Link';

import { mergeClasses } from 'minimal-shared/utils';

import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';

import { RouterLink } from 'src/routes/components';

import { CONFIG } from 'src/shared/config';

import { logoClasses } from './classes';

// ----------------------------------------------------------------------

export type BrandLogoProps = LinkProps & {
  isSingle?: boolean;
};

export function BrandLogo({
  sx,
  className,
  href = '/',
  isSingle = false,
  ...other
}: BrandLogoProps) {
  return (
    <Link
      component={RouterLink}
      href={href}
      aria-label={CONFIG.appName}
      underline="none"
      color="inherit"
      className={mergeClasses([logoClasses.root, className])}
      sx={[
        { gap: 0.5, flexShrink: 0, display: 'inline-flex', flexDirection: 'column' },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...other}
    >
      <Box
        component="img"
        alt=""
        src={`${CONFIG.assetsDir}/logo/venturo-logo.png`}
        sx={{ width: isSingle ? 64 : 132, height: 'auto' }}
      />
      {!isSingle && (
        <Typography variant="caption" sx={{ color: 'text.secondary', lineHeight: 1 }}>
          {CONFIG.appName}
        </Typography>
      )}
    </Link>
  );
}
