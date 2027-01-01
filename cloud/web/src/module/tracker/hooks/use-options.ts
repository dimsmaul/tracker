import type { Options } from '../types';

import { useCallback } from 'react';

import { endpoints } from 'src/shared/lib/axios';
import { useApi } from 'src/shared/hooks/use-api';

// ----------------------------------------------------------------------

export function useOptions() {
  return useApi<Options>(endpoints.options);
}

export function useToolName() {
  const { data } = useOptions();
  return useCallback(
    (id: string) => data?.tools.find((tool) => tool.id === id)?.name ?? id,
    [data]
  );
}
