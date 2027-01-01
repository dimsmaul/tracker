import type { NavSectionProps } from 'src/shared/ui/nav-section';

import { useMemo } from 'react';

import { paths } from 'src/routes/paths';
import { useSearchParams } from 'src/routes/hooks';

import { useTranslate } from 'src/locales';
import { CONFIG } from 'src/shared/config';
import { SvgColor } from 'src/shared/ui/svg-color';
import { filterQuery, withFilters } from 'src/shared/utils/filters';

// ----------------------------------------------------------------------

const icon = (name: string) => (
  <SvgColor src={`${CONFIG.assetsDir}/assets/icons/navbar/${name}.svg`} />
);

const ICONS = {
  dashboard: icon('ic-dashboard'),
  byAccount: icon('ic-analytics'),
  daily: icon('ic-calendar'),
  sessions: icon('ic-chat'),
  accounts: icon('ic-label'),
  people: icon('ic-user'),
  audit: icon('ic-lock'),
};

// ----------------------------------------------------------------------

export function useNavData(): NavSectionProps['data'] {
  const { t } = useTranslate('navigation');
  const query = filterQuery(useSearchParams());

  return useMemo(() => {
    const report = (path: string) => withFilters(path, query);
    return [
      { items: [{ title: t('dashboard'), path: paths.dashboard, icon: ICONS.dashboard }] },
      {
        subheader: t('usage.root'),
        items: [
          {
            title: t('usage.byAccount'),
            path: report(paths.reports.accounts),
            icon: ICONS.byAccount,
          },
          { title: t('usage.daily'), path: report(paths.reports.daily), icon: ICONS.daily },
          {
            title: t('usage.sessions'),
            path: report(paths.sessions.root),
            icon: ICONS.sessions,
            deepMatch: true,
          },
        ],
      },
      {
        subheader: t('setup.root'),
        items: [
          { title: t('setup.accounts'), path: paths.accounts, icon: ICONS.accounts },
          { title: t('setup.people'), path: paths.people, icon: ICONS.people },
        ],
      },
      {
        subheader: t('security.root'),
        items: [{ title: t('security.audit'), path: paths.audit, icon: ICONS.audit }],
      },
    ];
  }, [t, query]);
}
