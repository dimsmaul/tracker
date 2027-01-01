import type { TFunction } from 'i18next';
import type { CreateLaptop } from '../hooks/use-create-laptop';

import * as z from 'zod';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';
import { isNew } from 'src/module/tracker/api';
import { Iconify } from 'src/shared/ui/iconify';
import { Form, Field } from 'src/shared/ui/hook-form';
import { PickOne } from 'src/module/tracker/components/pick-one';
import { SaveError } from 'src/module/tracker/components/states';
import { TeamField } from 'src/module/tracker/components/team-field';
import { FormBody, FormDialog, SubmitButton } from 'src/module/tracker/components/form-body';

import { useCreateLaptop } from '../hooks/use-create-laptop';

// ----------------------------------------------------------------------

type CopyStatus = 'idle' | 'copied' | 'failed';

function useCopy(value: string) {
  const [status, setStatus] = useState<CopyStatus>('idle');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  };

  return { status, copy };
}

function CopyRow({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  const { t } = useTranslate('tracker');
  const { status, copy } = useCopy(value);
  const copied = status === 'copied';

  return (
    <div>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        {label}
      </Typography>
      <Box sx={{ gap: 1, display: 'flex', alignItems: 'flex-start' }}>
        <Box
          component="code"
          data-secret={secret || undefined}
          sx={{
            py: 1,
            px: 1.5,
            flexGrow: 1,
            minWidth: 0,
            borderRadius: 1,
            userSelect: 'all',
            typography: 'body2',
            wordBreak: 'break-all',
            bgcolor: 'background.neutral',
          }}
        >
          {value}
        </Box>
        <Button
          variant="outlined"
          color="inherit"
          onClick={copy}
          aria-label={t('laptop.copyLabel', { label })}
          startIcon={<Iconify icon={copied ? 'eva:checkmark-fill' : 'solar:copy-bold'} />}
          sx={{ flexShrink: 0 }}
        >
          {t(copied ? 'laptop.copied' : 'laptop.copy')}
        </Button>
      </Box>
      {status === 'failed' && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('laptop.copyFailed')}
        </Typography>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------

type KeyProps = { secret: string; name: string; onClose: () => void };

function KeyBody({ secret, name, onClose }: KeyProps) {
  const { t } = useTranslate('tracker');
  return (
    <FormBody
      keep
      title={t('laptop.connectTitle')}
      description={t('laptop.connectDescription', { name })}
      actions={
        <Button variant="contained" onClick={onClose}>
          {t('laptop.done')}
        </Button>
      }
    >
      <Alert severity="warning">{t('laptop.once')}</Alert>
      <CopyRow label={t('laptop.key')} value={secret} secret />
      <CopyRow label={t('laptop.address')} value={window.location.origin} />
      <div>
        <Typography variant="subtitle2">{t('laptop.stepsTitle')}</Typography>
        <Box component="ol" sx={{ mb: 0, pl: 2.5, typography: 'body2' }}>
          <li>{t('laptop.steps.open')}</li>
          <li>{t('laptop.steps.paste')}</li>
          <li>{t('laptop.steps.agree')}</li>
        </Box>
      </div>
    </FormBody>
  );
}

// ----------------------------------------------------------------------

function makeSchema(t: TFunction) {
  const required = (key: string) => t('common:validation.requiredField', { field: t(key) });
  return z.object({
    person: z.string().min(1, { message: required('fields.person') }),
    laptop: z
      .string()
      .trim()
      .min(1, { message: required('laptop.name') }),
  });
}

function useLaptopSchema(form: CreateLaptop) {
  const { t } = useTranslate(['tracker', 'common']);
  const schema = useMemo(() => makeSchema(t), [t]);
  return useForm({
    resolver: zodResolver(schema),
    values: { person: form.person, laptop: form.laptopName },
  });
}

function PersonPicker({ form, errorText }: { form: CreateLaptop; errorText?: string }) {
  const { t } = useTranslate('tracker');
  const { people } = form;
  const teams = people.data?.teams ?? [];
  return (
    <PickOne
      creatable
      size="medium"
      label={t('fields.person')}
      placeholder={t('laptop.pickPerson')}
      value={form.person}
      options={(people.data?.users ?? []).map((user) => ({
        value: String(user.id),
        label: user.name,
        note: teams.find((team) => team.id === user.team_id)?.name ?? t('noTeam'),
      }))}
      loading={people.loading}
      error={people.error}
      errorText={errorText}
      onChange={form.setPerson}
    />
  );
}

function CreateBody({ form }: { form: CreateLaptop }) {
  const { t } = useTranslate(['tracker', 'common']);
  const { save, person, added } = form;
  const methods = useLaptopSchema(form);

  return (
    <Form
      methods={methods}
      onSubmit={methods.handleSubmit(() => save.run())}
      sx={{ display: 'contents' }}
    >
      <FormBody
        title={t('laptop.addTitle')}
        description={t('laptop.addDescription')}
        busy={save.pending}
        actions={<SubmitButton pending={save.pending}>{t('laptop.createKey')}</SubmitButton>}
      >
        <PersonPicker form={form} errorText={methods.formState.errors.person?.message} />
        {isNew(person) && <TeamField value={form.team} onChange={form.setTeam} />}
        <Field.Text
          required
          name="laptop"
          label={t('laptop.name')}
          onChange={(event) => form.setLaptop(event.target.value)}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { autoComplete: 'off' } }}
        />
        <SaveError
          save={save}
          prefix={added ? t('laptop.partial', { name: added.name }) : undefined}
        />
      </FormBody>
    </Form>
  );
}

// ----------------------------------------------------------------------

function LaptopBody({ userId, onClose }: { userId?: number; onClose: () => void }) {
  const form = useCreateLaptop(userId);

  if (form.secret) return <KeyBody secret={form.secret} name={form.name} onClose={onClose} />;
  return <CreateBody form={form} />;
}

type Props = { open: boolean; userId?: number; onClose: () => void };

export function LaptopDialog({ open, userId, onClose }: Props) {
  return (
    <FormDialog open={open} onClose={onClose}>
      <LaptopBody userId={userId} onClose={onClose} />
    </FormDialog>
  );
}
