import type { SessionRequest } from 'src/module/tracker/types';
import type { PromptGroup } from 'src/module/tracker/utils/prompts';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Avatar from '@mui/material/Avatar';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';
import { Iconify } from 'src/shared/ui/iconify';
import { steps } from 'src/module/tracker/utils/prompts';
import { tokens } from 'src/module/tracker/utils/tokens';
import { num, when, millis } from 'src/shared/utils/format';
import { PersonAvatar } from 'src/module/tracker/components/values';

import { Markdown } from './markdown';
import { Fold, Facts } from './facts';
import { TextBox, StepView } from './steps';
import { summary, SEPARATOR } from '../utils/summary';

// ----------------------------------------------------------------------

const INFO = 'solar:info-circle-bold';
const BUBBLE_WIDTH = '85%';
const MUTED = 'text.secondary';

function RequestFacts({ request, index }: { request: SessionRequest; index: number }) {
  const { t } = useTranslate('tracker');
  const split = tokens([request]);
  const line = [
    t('detail.request', { number: index + 1 }),
    when(request.occurred_at),
    summary(t, [request]),
    millis(request.duration_ms) ?? t('detail.noDuration'),
  ].join(SEPARATOR);

  const values = {
    direct: num(split.direct),
    cache: num(split.cache),
    tokensIn: num(request.tokens_input),
    tokensOut: num(request.tokens_output),
    cacheRead: num(request.tokens_cache_read),
    cacheWrite: num(request.tokens_cache_write),
    reasoning: num(request.tokens_reasoning),
    provider: request.provider,
    status: request.status,
    attempt: num(request.attempt),
    firstResponse: millis(request.ttft_ms),
    effort: request.reasoning_effort,
    serviceTier: request.service_tier,
    project: request.project,
    path: request.path,
    repository: request.repo,
    branch: request.branch,
    requestId: request.request_id,
  };

  return (
    <Card variant="outlined" sx={{ p: 2 }}>
      <Typography variant="caption" sx={{ color: MUTED }}>
        {line}
      </Typography>
      <Fold label={t('detail.more')} icon={INFO}>
        <Facts
          items={Object.entries(values).map(([key, value]) => ({
            label: t(`fields.${key}`),
            value,
          }))}
        />
      </Fold>
    </Card>
  );
}

// ----------------------------------------------------------------------

function Prompt({ text, person }: { text: string | null; person: string }) {
  const { t } = useTranslate('tracker');
  if (text === null) {
    return (
      <Typography variant="caption" sx={{ textAlign: 'center', color: MUTED }}>
        {t('detail.noPrompt')}
      </Typography>
    );
  }
  return (
    <Box sx={{ gap: 1.5, display: 'flex', justifyContent: 'flex-end' }}>
      <Box sx={{ minWidth: 0, maxWidth: BUBBLE_WIDTH }}>
        <TextBox>
          <Markdown>{text}</Markdown>
        </TextBox>
      </Box>
      <PersonAvatar name={person} />
    </Box>
  );
}

function Answer({ requests }: { requests: SessionRequest[] }) {
  const { t } = useTranslate('tracker');
  return (
    <Box sx={{ gap: 1.5, display: 'flex' }}>
      <Avatar sx={{ width: 32, height: 32, color: 'primary.main', bgcolor: 'background.neutral' }}>
        <Iconify icon="solar:atom-bold-duotone" />
      </Avatar>
      <Stack spacing={1.5} sx={{ flexGrow: 1, minWidth: 0, maxWidth: BUBBLE_WIDTH }}>
        {steps(requests).map((step, index) => (
          <StepView key={index} step={step} />
        ))}
        <Typography variant="caption" sx={{ color: MUTED }}>
          {summary(t, requests)}
        </Typography>
        <Fold label={`${t('fields.requests')} (${requests.length})`} icon={INFO}>
          {requests.map((request, index) => (
            <RequestFacts key={index} request={request} index={index} />
          ))}
        </Fold>
      </Stack>
    </Box>
  );
}

export function Turn({ group, index }: { group: PromptGroup; index: number }) {
  const { t } = useTranslate('tracker');
  const first = group.requests[0];
  return (
    <Stack component="li" spacing={2}>
      <Divider>
        <Typography variant="caption" component="h2" sx={{ color: MUTED }}>
          {t('detail.prompt', { number: index + 1, at: when(first.occurred_at) })}
        </Typography>
      </Divider>
      <Prompt text={group.prompt} person={first.user ?? '?'} />
      <Answer requests={group.requests} />
    </Stack>
  );
}
