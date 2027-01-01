import type { Breakpoint } from '@mui/material/styles';
import type { HeaderSectionProps, LayoutSectionProps } from '../core';

import { useBoolean } from 'minimal-shared/hooks';

import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import { iconButtonClasses } from '@mui/material/IconButton';

import { useTranslate } from 'src/locales';
import { BrandLogo } from 'src/shared/ui/logo';
import { useSettingsContext } from 'src/module/core/features/settings';

import { NavMobile } from './nav-mobile';
import { NavVertical } from './nav-vertical';
import { NavHorizontal } from './nav-horizontal';
import { useNavData } from '../nav-config-dashboard';
import { MenuButton } from '../components/menu-button';
import { AccountDrawer } from '../components/account-drawer';
import { dashboardLayoutVars, dashboardNavColorVars } from './css-vars';
import { MainSection, layoutClasses, HeaderSection, LayoutSection } from '../core';

// ----------------------------------------------------------------------

const ACCOUNT_WIDTH = 200;

export type DashboardLayoutProps = Pick<LayoutSectionProps, 'sx' | 'children' | 'cssVars'> & {
  layoutQuery?: Breakpoint;
};

function NavAccountFooter({ compact }: { compact: boolean }) {
  return (
    <Box
      sx={(theme) => ({
        py: 2,
        mt: 'auto',
        px: compact ? 1 : 2,
        borderTop: `dashed 1px ${theme.vars.palette.divider}`,
      })}
    >
      <AccountDrawer compact={compact} />
    </Box>
  );
}

function DashboardHeader({ layoutQuery }: { layoutQuery: Breakpoint }) {
  const theme = useTheme();
  const { t } = useTranslate('navigation');
  const settings = useSettingsContext();
  const mobileNav = useBoolean();
  const navData = useNavData();
  const navVars = dashboardNavColorVars(theme, settings.state.navColor, settings.state.navLayout);
  const isNavHorizontal = settings.state.navLayout === 'horizontal';

  const slots: HeaderSectionProps['slots'] = {
    bottomArea: isNavHorizontal ? (
      <NavHorizontal data={navData} layoutQuery={layoutQuery} cssVars={navVars.section} />
    ) : null,
    leftArea: (
      <>
        <MenuButton
          onClick={mobileNav.onTrue}
          aria-label={t('openMenu')}
          sx={{ mr: 1, ml: -1, [theme.breakpoints.up(layoutQuery)]: { display: 'none' } }}
        />
        <NavMobile
          data={navData}
          open={mobileNav.value}
          onClose={mobileNav.onFalse}
          cssVars={navVars.section}
          slots={{ bottomArea: <NavAccountFooter compact={false} /> }}
        />
        <BrandLogo />
      </>
    ),
    rightArea: isNavHorizontal ? (
      <Box
        sx={{
          width: ACCOUNT_WIDTH,
          display: 'none',
          [theme.breakpoints.up(layoutQuery)]: { display: 'block' },
        }}
      >
        <AccountDrawer />
      </Box>
    ) : null,
  };

  return (
    <HeaderSection
      layoutQuery={layoutQuery}
      disableElevation={!isNavHorizontal}
      slots={slots}
      slotProps={{
        container: {
          maxWidth: false,
          sx: isNavHorizontal
            ? {
                bgcolor: 'var(--layout-nav-bg)',
                height: { [layoutQuery]: 'var(--layout-nav-horizontal-height)' },
                [`& .${iconButtonClasses.root}`]: {
                  color: 'var(--layout-nav-text-secondary-color)',
                },
              }
            : undefined,
        },
      }}
      sx={{
        [theme.breakpoints.up(layoutQuery)]: { display: isNavHorizontal ? 'block' : 'none' },
      }}
    />
  );
}

export function DashboardLayout({
  sx,
  cssVars,
  children,
  layoutQuery = 'lg',
}: DashboardLayoutProps) {
  const theme = useTheme();
  const settings = useSettingsContext();
  const navData = useNavData();
  const { navLayout, navColor } = settings.state;
  const navVars = dashboardNavColorVars(theme, navColor, navLayout);
  const isNavMini = navLayout === 'mini';
  const navWidth = isNavMini ? 'var(--layout-nav-mini-width)' : 'var(--layout-nav-vertical-width)';

  const sidebar = (
    <NavVertical
      data={navData}
      isNavMini={isNavMini}
      layoutQuery={layoutQuery}
      cssVars={navVars.section}
      slots={{ bottomArea: <NavAccountFooter compact={isNavMini} /> }}
      onToggleNav={() => settings.setField('navLayout', isNavMini ? 'vertical' : 'mini')}
    />
  );

  return (
    <LayoutSection
      headerSection={<DashboardHeader layoutQuery={layoutQuery} />}
      sidebarSection={navLayout === 'horizontal' ? null : sidebar}
      cssVars={{ ...dashboardLayoutVars(theme), ...navVars.layout, ...cssVars }}
      sx={[
        {
          [`& .${layoutClasses.sidebarContainer}`]: {
            [theme.breakpoints.up(layoutQuery)]: {
              pl: navWidth,
              transition: theme.transitions.create(['padding-left'], {
                easing: 'var(--layout-transition-easing)',
                duration: 'var(--layout-transition-duration)',
              }),
            },
          },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <MainSection>{children}</MainSection>
    </LayoutSection>
  );
}
