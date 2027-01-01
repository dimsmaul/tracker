import type { SessionDetail } from 'src/module/tracker/types';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';

import { paths } from 'src/routes/paths';
import { useSearchParams } from 'src/routes/hooks';

import { useTranslate } from 'src/locales';
import { useApi } from 'src/shared/hooks/use-api';
import { withFilters } from 'src/shared/utils/filters';
import { ApiError, endpoints } from 'src/shared/lib/axios';
import { byPrompt } from 'src/module/tracker/utils/prompts';
import { Load, Empty } from 'src/module/tracker/components/states';
import { useToolName } from 'src/module/tracker/hooks/use-options';
import { TrackerPage } from 'src/module/tracker/components/tracker-page';

import { Turn } from '../components/turn';
import { SessionCard } from '../components/session-card';

// ----------------------------------------------------------------------

const MISSING = ['bad_request', 'not_found'];

function Content({ detail, tool }: { detail: SessionDetail; tool: string }) {
  const { t } = useTranslate('tracker');
  const hasChat = detail.requests.some(
    ({ prompt, response, tools }) => prompt !== null || response !== null || tools !== null
  );

  return (
    <Box
      sx={{
        gap: 3,
        display: 'grid',
        alignItems: 'start',
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 340px' },
      }}
    >
      <Box sx={{ order: { lg: 1 }, top: { lg: 24 }, position: { lg: 'sticky' } }}>
        <SessionCard detail={detail} tool={tool} />
      </Box>
      <Stack spacing={3} sx={{ minWidth: 0 }}>
        {!hasChat && <Alert severity="info">{t('detail.noChat')}</Alert>}
        <Stack component="ol" spacing={4} sx={{ m: 0, p: 0, listStyle: 'none' }}>
          {byPrompt(detail.requests).map((group, index) => (
            <Turn key={index} group={group} index={index} />
          ))}
        </Stack>
      </Stack>
    </Box>
  );
}

export function SessionDetailView() {
  const { t } = useTranslate('tracker');
  const params = useSearchParams();
  const toolName = useToolName();
  const detail = useApi<SessionDetail>(withFilters(endpoints.sessionDetail, params.toString()), {
    volatile: true,
  });
  const missing = detail.error instanceof ApiError && MISSING.includes(detail.error.code);

  return (
    <TrackerPage
      title={t('detail.title')}
      subtitle={params.get('session') ?? ''}
      backHref={paths.sessions.root}
    >
      {missing ? (
        <Card>
          <Empty icon="solar:chat-round-dots-bold" title={t('detail.missing')}>
            {t('detail.missingHint')}
          </Empty>
        </Card>
      ) : (
        <Load query={detail}>{(data) => <Content detail={data} tool={toolName(data.tool)} />}</Load>
      )}
    </TrackerPage>
  );
}
