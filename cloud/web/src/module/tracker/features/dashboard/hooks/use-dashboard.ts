import type { Key, Rows, DailyUsage, AccountUsage } from 'src/module/tracker/types';

import { endpoints } from 'src/shared/lib/axios';
import { useApi, useApis } from 'src/shared/hooks/use-api';
import { useFilters } from 'src/module/tracker/hooks/use-filters';
import { useOptions } from 'src/module/tracker/hooks/use-options';
import { WEEK, range, withFilters, previousRange } from 'src/shared/utils/filters';

// ----------------------------------------------------------------------

export function useDashboard() {
  const filters = useFilters();
  const week = range(WEEK);
  const from = filters.from || week.from;
  const to = filters.to || week.to;
  const tools = (useOptions().data?.tools ?? []).filter((tool) => tool.supported);
  const period = new URLSearchParams({ from, to }).toString();
  const before = new URLSearchParams(previousRange(from, to)).toString();

  const accounts = useApi<Rows<AccountUsage>>(withFilters(endpoints.reports.accounts, period));
  const previous = useApi<Rows<AccountUsage>>(withFilters(endpoints.reports.accounts, before));
  const keys = useApi<Rows<Key>>(endpoints.keys.list);
  const daily = useApis<Rows<DailyUsage>>(
    tools.map((tool) => withFilters(endpoints.reports.daily, `${period}&tool=${tool.id}`))
  );

  return {
    from,
    to,
    change: filters.change,
    period,
    accounts,
    previous,
    keys,
    tools: tools.map(({ id, name }, index) => ({ id, name, query: daily[index] })),
  };
}
