import type { Breakpoint } from '@mui/material/styles';
import type { LayoutSectionProps } from '../core';

import { BrandLogo } from 'src/shared/ui/logo';

import { AuthSplitSection } from './section';
import { AuthSplitContent } from './content';
import { MainSection, LayoutSection, HeaderSection } from '../core';

// ----------------------------------------------------------------------

export type AuthSplitLayoutProps = Pick<LayoutSectionProps, 'sx' | 'children' | 'cssVars'> & {
  layoutQuery?: Breakpoint;
};

export function AuthSplitLayout({
  sx,
  cssVars,
  children,
  layoutQuery = 'md',
}: AuthSplitLayoutProps) {
  return (
    <LayoutSection
      headerSection={
        <HeaderSection
          disableElevation
          layoutQuery={layoutQuery}
          slots={{ leftArea: <BrandLogo /> }}
          slotProps={{ container: { maxWidth: false } }}
          sx={{ position: { [layoutQuery]: 'fixed' } }}
        />
      }
      cssVars={{ '--layout-auth-content-width': '420px', ...cssVars }}
      sx={sx}
    >
      <MainSection
        sx={(theme) => ({ [theme.breakpoints.up(layoutQuery)]: { flexDirection: 'row' } })}
      >
        <AuthSplitSection layoutQuery={layoutQuery} />
        <AuthSplitContent layoutQuery={layoutQuery}>{children}</AuthSplitContent>
      </MainSection>
    </LayoutSection>
  );
}
