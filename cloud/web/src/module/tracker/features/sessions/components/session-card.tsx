import type { Fact } from './facts';
import type { SessionDetail } from 'src/module/tracker/types';

import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';
import { tokens } from 'src/module/tracker/utils/tokens';
import { num, sum, usd, when, duration } from 'src/shared/utils/format';

import { Fold, Facts } from './facts';
import { unique } from '../utils/summary';

// ----------------------------------------------------------------------

const ACTIVE = 'active_seconds';

const METRICS: Record<string, string> = {
  lines_added: 'linesAdded',
  lines_removed: 'linesRemoved',
  commits: 'commits',
  pull_requests: 'pullRequests',
};

function metricTotal(activity: SessionDetail['activity'], name: string) {
  return sum(activity.filter((item) => item.metric === name).map((item) => item.value));
}

export function SessionCard({ detail, tool }: { detail: SessionDetail; tool: string }) {
  const { t } = useTranslate('tracker');
  const { requests, activity } = detail;
  const split = tokens(requests);
  const metrics = [...new Set(activity.map((item) => item.metric))];
  const total = (name: string) => metricTotal(activity, name);
  const fact = (key: string, value: React.ReactNode, wide = false): Fact => ({
    label: t(`fields.${key}`),
    value,
    wide,
  });

  const main = [
    fact('account', unique([...requests, ...activity].map((item) => item.account)), true),
    fact('tool', tool),
    fact('started', when(requests[0]?.occurred_at)),
    fact('totalTokens', num(split.total)),
    fact('estimatedCost', usd(sum(requests.map((request) => request.cost_usd_estimate)))),
    ...(metrics.includes(ACTIVE) ? [fact('activeTime', duration(total(ACTIVE)))] : []),
  ];
  const more = [
    fact('requests', num(requests.length)),
    fact('direct', num(split.direct)),
    fact('cache', num(split.cache)),
    fact('ended', when(requests[requests.length - 1]?.occurred_at)),
    fact('toolVersion', unique(requests.map((request) => request.tool_version))),
    fact('models', unique(requests.map((request) => request.model))),
    fact('projects', unique(requests.map((request) => request.project))),
    ...metrics
      .filter((name) => name !== ACTIVE)
      .map((name) => ({
        label: METRICS[name] ? t(`fields.${METRICS[name]}`) : name,
        value: num(total(name)),
      })),
  ];

  return (
    <Card component="aside" sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Typography variant="h6" sx={{ overflowWrap: 'anywhere' }}>
          {unique(requests.map((request) => request.user)) || t('detail.noPerson')}
        </Typography>
        <Facts items={main} />
        <Fold label={t('detail.session')} icon="solar:info-circle-bold">
          <Facts items={more} />
        </Fold>
      </Stack>
    </Card>
  );
}
