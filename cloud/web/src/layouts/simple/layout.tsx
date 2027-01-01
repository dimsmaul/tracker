import type { Breakpoint } from '@mui/material/styles';
import type { SimpleCompactContentProps } from './content';
import type { MainSectionProps, HeaderSectionProps, LayoutSectionProps } from '../core';

import { merge } from 'es-toolkit';

import { BrandLogo } from 'src/shared/ui/logo';

import { SimpleCompactContent } from './content';
import { MainSection, LayoutSection, HeaderSection } from '../core';

// ----------------------------------------------------------------------

type LayoutBaseProps = Pick<LayoutSectionProps, 'sx' | 'children' | 'cssVars'>;

export type SimpleLayoutProps = LayoutBaseProps & {
  layoutQuery?: Breakpoint;
  slotProps?: {
    header?: HeaderSectionProps;
    main?: MainSectionProps;
    content?: SimpleCompactContentProps & { compact?: boolean };
  };
};

function SimpleHeader({
  layoutQuery,
  header,
}: {
  layoutQuery: Breakpoint;
  header?: HeaderSectionProps;
}) {
  const defaults: HeaderSectionProps['slotProps'] = { container: { maxWidth: false } };

  return (
    <HeaderSection
      layoutQuery={layoutQuery}
      {...header}
      slots={{ leftArea: <BrandLogo />, ...header?.slots }}
      slotProps={merge(defaults, header?.slotProps ?? {})}
      sx={header?.sx}
    />
  );
}

export function SimpleLayout({
  sx,
  cssVars,
  children,
  slotProps,
  layoutQuery = 'md',
}: SimpleLayoutProps) {
  const { compact, ...contentProps } = slotProps?.content ?? {};

  return (
    <LayoutSection
      headerSection={<SimpleHeader layoutQuery={layoutQuery} header={slotProps?.header} />}
      footerSection={null}
      cssVars={{ '--layout-simple-content-compact-width': '448px', ...cssVars }}
      sx={sx}
    >
      <MainSection {...slotProps?.main}>
        {compact ? (
          <SimpleCompactContent layoutQuery={layoutQuery} {...contentProps}>
            {children}
          </SimpleCompactContent>
        ) : (
          children
        )}
      </MainSection>
    </LayoutSection>
  );
}
