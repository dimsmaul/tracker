import type { TFunction } from 'i18next';
import type { SessionRequest } from 'src/module/tracker/types';

import { num, sum, usd } from 'src/shared/utils/format';
import { tokens } from 'src/module/tracker/utils/tokens';

// ----------------------------------------------------------------------

export const SEPARATOR = ' · ';

export const unique = (values: (string | null)[]) =>
  [...new Set(values.filter(Boolean))].join(', ');

export function summary(t: TFunction, requests: SessionRequest[]) {
  const { total } = tokens(requests);
  const cost = sum(requests.map((request) => request.cost_usd_estimate));
  return [
    unique(requests.map((request) => request.model)) || t('detail.noModel'),
    total === null ? t('detail.noTokens') : t('detail.tokens', { total: num(total) }),
    cost === null ? t('detail.noCost') : t('detail.cost', { cost: usd(cost) }),
  ].join(SEPARATOR);
}
