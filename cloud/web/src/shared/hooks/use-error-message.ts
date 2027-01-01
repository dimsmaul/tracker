import { useCallback } from 'react';

import { useTranslate } from 'src/locales';
import { ApiError } from 'src/shared/lib/axios';

// ----------------------------------------------------------------------

export function useErrorMessage() {
  const { t } = useTranslate('common');

  return useCallback(
    (error: unknown) => {
      const code = error instanceof ApiError ? error.code : 'internal';
      return t([`errors.${code}`, 'errors.internal']);
    },
    [t]
  );
}
