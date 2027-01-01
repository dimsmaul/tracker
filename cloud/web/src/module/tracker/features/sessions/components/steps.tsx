import type { ToolCall } from 'src/module/tracker/types';
import type { Step } from 'src/module/tracker/utils/prompts';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';
import { Label } from 'src/shared/ui/label';
import { Iconify } from 'src/shared/ui/iconify';
import { millis } from 'src/shared/utils/format';
import { Value } from 'src/module/tracker/components/values';

import { Fold } from './facts';
import { Markdown } from './markdown';

// ----------------------------------------------------------------------

const NAMES_SHOWN = 3;
const TEXT_MAX_HEIGHT = 320;

export function TextBox({ children }: { children: React.ReactNode }) {
  return (
    <Box
      tabIndex={0}
      sx={{
        p: 2,
        minWidth: 0,
        overflow: 'auto',
        borderRadius: 1.5,
        typography: 'body2',
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
        maxHeight: TEXT_MAX_HEIGHT,
        bgcolor: 'background.neutral',
      }}
    >
      {children}
    </Box>
  );
}

// ----------------------------------------------------------------------

function raw(value: unknown) {
  if (value === null || value === undefined) return null;
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function LabelledText({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <Typography variant="caption" component="h3" sx={{ mb: 0.5, color: 'text.secondary' }}>
        {label}
      </Typography>
      <TextBox>
        <Value>{raw(value)}</Value>
      </TextBox>
    </div>
  );
}

function ToolCallCard({ tool }: { tool: ToolCall }) {
  const { t } = useTranslate('tracker');
  const outcome = tool.success ? 'succeeded' : 'failed';
  const facts = [
    t(`detail.tool.${tool.success === null ? 'unknown' : outcome}`),
    millis(tool.duration_ms),
  ].filter(Boolean);

  return (
    <Card variant="outlined" sx={{ p: 2, gap: 1.5, display: 'flex', flexDirection: 'column' }}>
      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
        <strong>{tool.name ?? t('fields.tool')}</strong>
        {` · ${facts.join(' · ')}`}
      </Typography>
      <LabelledText label={t('detail.input')} value={tool.input} />
      <LabelledText label={t('detail.output')} value={tool.output} />
    </Card>
  );
}

function ToolCalls({ tools }: { tools: ToolCall[] }) {
  const { t } = useTranslate('tracker');
  const names = [...new Set(tools.map((tool) => tool.name ?? t('fields.tool')))];
  const more = names.length > NAMES_SHOWN ? ', …' : '';
  return (
    <Fold
      icon="solar:settings-bold"
      label={`${names.slice(0, NAMES_SHOWN).join(', ')}${more} (${tools.length})`}
    >
      {tools.map((tool, index) => (
        <ToolCallCard key={index} tool={tool} />
      ))}
    </Fold>
  );
}

// ----------------------------------------------------------------------

export function StepView({ step }: { step: Step }) {
  if (step.kind === 'tools') return <ToolCalls tools={step.tools} />;
  if (step.kind === 'text') {
    return (
      <Card variant="outlined" sx={{ p: 2, typography: 'body2' }}>
        <Markdown>{step.text}</Markdown>
      </Card>
    );
  }
  return (
    <div>
      <Label color="error" startIcon={<Iconify icon="solar:danger-triangle-bold" />}>
        {step.status}
      </Label>
      {step.error && (
        <Typography variant="body2" sx={{ mt: 0.5, color: 'error.main', overflowWrap: 'anywhere' }}>
          {step.error}
        </Typography>
      )}
    </div>
  );
}
