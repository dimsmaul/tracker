import { useSearchParams } from 'react-router';

import { MONTH, range, effective, filterQuery } from 'src/shared/utils/filters';

// ----------------------------------------------------------------------

export function useFilters() {
  const [params, setParams] = useSearchParams();
  const shown = effective(params);

  const change = (values: Record<string, string>) => {
    const next = new URLSearchParams(shown);
    Object.entries(values).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    setParams(next, { replace: true });
  };

  return {
    params,
    from: shown.get('from') ?? '',
    to: shown.get('to') ?? '',
    query: filterQuery(shown),
    filtered: filterQuery(params) !== '',
    value: (key: string) => params.get(key) ?? '',
    change,
    reset: () => setParams({}, { replace: true }),
    showMonth: () => setParams(range(MONTH), { replace: true }),
  };
}
