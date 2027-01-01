import type { TFunction } from 'i18next';
import type { Named } from 'src/module/tracker/types';

import * as z from 'zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';

import { useTranslate } from 'src/locales';
import { toast } from 'src/shared/ui/snackbar';
import { Iconify } from 'src/shared/ui/iconify';
import { useSave } from 'src/shared/hooks/use-api';
import { Form, Field } from 'src/shared/ui/hook-form';
import { addTeam, renameTeam } from 'src/module/tracker/api';
import { SaveError } from 'src/module/tracker/components/states';
import { useBusy, FormDialog, DialogHeader } from 'src/module/tracker/components/form-body';

// ----------------------------------------------------------------------

function makeSchema(t: TFunction) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, { message: t('common:validation.requiredField', { field: t('fields.team') }) }),
  });
}

type Values = z.infer<ReturnType<typeof makeSchema>>;

function useTeamForm(team?: Named) {
  const { t } = useTranslate(['tracker', 'common']);
  const schema = useMemo(() => makeSchema(t), [t]);
  const methods = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: team?.name ?? '' },
  });
  const save = useSave(
    ({ name }: Values) => (team ? renameTeam(team.id, name) : addTeam(name)),
    () => {
      toast.success(t(team ? 'teams.renamed' : 'teams.added'));
      if (!team) methods.reset();
    }
  );
  useBusy(save.pending);
  return { methods, save, onSubmit: methods.handleSubmit(save.run) };
}

function TeamRow({ team }: { team?: Named }) {
  const { t } = useTranslate(['tracker', 'common']);
  const { methods, save, onSubmit } = useTeamForm(team);
  const unchanged = methods.watch('name').trim() === team?.name;

  return (
    <Form
      methods={methods}
      onSubmit={onSubmit}
      sx={{ gap: 1.5, display: 'flex', alignItems: 'flex-start' }}
    >
      <Field.Text
        name="name"
        size="small"
        placeholder={t('teams.newName')}
        slotProps={{
          htmlInput: {
            autoComplete: 'off',
            'aria-label': team ? t('teams.nameOf', { name: team.name }) : t('teams.newName'),
          },
        }}
      />
      <Button
        type="submit"
        color={team ? 'inherit' : 'primary'}
        variant="outlined"
        startIcon={team ? undefined : <Iconify icon="mingcute:add-line" />}
        loading={save.pending}
        disabled={unchanged}
        sx={{ width: 120, flexShrink: 0, minHeight: 40 }}
      >
        {t(team ? 'common:actions.save' : 'fields.team')}
      </Button>
      <SaveError save={save} />
    </Form>
  );
}

// ----------------------------------------------------------------------

function TeamsBody({ teams }: { teams: Named[] }) {
  const { t } = useTranslate('tracker');
  return (
    <>
      <DialogHeader title={t('teams.title')} />
      <DialogContent dividers sx={{ py: 3, gap: 2, display: 'flex', flexDirection: 'column' }}>
        <DialogContentText variant="body2">{t('teams.description')}</DialogContentText>
        <TeamRow />
        {teams.length > 0 && <Divider />}
        {teams.map((team) => (
          <TeamRow key={team.id} team={team} />
        ))}
      </DialogContent>
    </>
  );
}

type Props = { open: boolean; teams: Named[]; onClose: () => void };

export function TeamsDialog({ open, teams, onClose }: Props) {
  return (
    <FormDialog open={open} onClose={onClose}>
      <TeamsBody teams={teams} />
    </FormDialog>
  );
}
