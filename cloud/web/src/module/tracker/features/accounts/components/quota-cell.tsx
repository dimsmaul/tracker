import type { Quota, Account } from 'src/module/tracker/types';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import LinearProgress from '@mui/material/LinearProgress';

import { useTranslate } from 'src/locales';
import { when } from 'src/shared/utils/format';
import { Value } from 'src/module/tracker/components/values';

// ----------------------------------------------------------------------

const FULL = 100;
const HIGH = 90;
const KNOWN_WINDOWS = ['five_hour', 'seven_day', 'seven_day_opus', 'seven_day_sonnet'];

function QuotaBar({ quota }: { quota: Quota }) {
  const { t } = useTranslate('tracker');
  const { window: span, used_percent: used, resets_at: resetsAt } = quota;
  const name = KNOWN_WINDOWS.includes(span)
    ? t(`accounts.windows.${span}`)
    : span.replaceAll('_', ' ');

  return (
    <div>
      <Box sx={{ gap: 2, mb: 0.5, display: 'flex', justifyContent: 'space-between' }}>
        <span>{name}</span>
        <span>{t('accounts.used', { percent: Math.round(used) })}</span>
      </Box>
      <LinearProgress
        variant="determinate"
        value={Math.min(FULL, used)}
        color={used >= HIGH ? 'error' : 'primary'}
        aria-label={name}
        sx={{ height: 6 }}
      />
      {resetsAt && (
        <Box sx={{ mt: 0.5, color: 'text.secondary' }}>
          {t('accounts.resets', { at: when(resetsAt) })}
        </Box>
      )}
    </div>
  );
}

export function QuotaCell({ account }: { account: Account }) {
  const { t } = useTranslate('tracker');
  if (!account.quota) return <Value>{null}</Value>;
  return (
    <Stack spacing={1} sx={{ py: 1, minWidth: 240, typography: 'caption' }}>
      {account.quota.map((quota) => (
        <QuotaBar key={quota.window} quota={quota} />
      ))}
      <Box sx={{ color: 'text.secondary' }}>
        {t('accounts.read', { at: when(account.quota_at) })}
      </Box>
    </Stack>
  );
}
