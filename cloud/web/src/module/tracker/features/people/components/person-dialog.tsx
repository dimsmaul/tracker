import type { TFunction } from 'i18next';
import type { User } from 'src/module/tracker/types';

import * as z from 'zod';
import { useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, Controller } from 'react-hook-form';

import { useTranslate } from 'src/locales';
import { toast } from 'src/shared/ui/snackbar';
import { useSave } from 'src/shared/hooks/use-api';
import { Form, Field } from 'src/shared/ui/hook-form';
import { updatePerson } from 'src/module/tracker/api';
import { SaveError } from 'src/module/tracker/components/states';
import { TeamField } from 'src/module/tracker/components/team-field';
import { FormBody, FormDialog, SubmitButton } from 'src/module/tracker/components/form-body';

// ----------------------------------------------------------------------

function makeSchema(t: TFunction) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, { message: t('common:validation.requiredField', { field: t('people.name') }) }),
    team: z.string(),
  });
}

type Values = z.infer<ReturnType<typeof makeSchema>>;

function usePersonForm(user: User, onClose: () => void) {
  const { t } = useTranslate(['tracker', 'common']);
  const schema = useMemo(() => makeSchema(t), [t]);
  const methods = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: user.name, team: user.team_id ? String(user.team_id) : '' },
  });
  const save = useSave(
    ({ name, team }: Values) => updatePerson(user.id, name, team),
    () => {
      toast.success(t('people.updated'));
      onClose();
    }
  );
  return { methods, save, onSubmit: methods.handleSubmit(save.run) };
}

function PersonBody({ user, onClose }: { user: User; onClose: () => void }) {
  const { t } = useTranslate(['tracker', 'common']);
  const { methods, save, onSubmit } = usePersonForm(user, onClose);

  return (
    <Form methods={methods} onSubmit={onSubmit} sx={{ display: 'contents' }}>
      <FormBody
        title={t('people.edit')}
        description={t('people.editDescription')}
        busy={save.pending}
        actions={<SubmitButton pending={save.pending}>{t('common:actions.save')}</SubmitButton>}
      >
        <Field.Text autoFocus required name="name" label={t('people.name')} />
        <Controller
          name="team"
          control={methods.control}
          render={({ field }) => <TeamField value={field.value} onChange={field.onChange} />}
        />
        <SaveError save={save} />
      </FormBody>
    </Form>
  );
}

export function PersonDialog({ user, onClose }: { user?: User; onClose: () => void }) {
  return (
    <FormDialog open={!!user} onClose={onClose}>
      {user && <PersonBody user={user} onClose={onClose} />}
    </FormDialog>
  );
}
