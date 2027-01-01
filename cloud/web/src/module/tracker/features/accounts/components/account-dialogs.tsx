import type { TFunction } from 'i18next';
import type { Account } from 'src/module/tracker/types';

import * as z from 'zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import MenuItem from '@mui/material/MenuItem';
import ListItemText from '@mui/material/ListItemText';

import { useTranslate } from 'src/locales';
import { toast } from 'src/shared/ui/snackbar';
import { useSave } from 'src/shared/hooks/use-api';
import { Form, Field } from 'src/shared/ui/hook-form';
import { ConfirmDialog } from 'src/shared/ui/confirm-dialog';
import { SaveError } from 'src/module/tracker/components/states';
import { useOptions, useToolName } from 'src/module/tracker/hooks/use-options';
import { addAccount, deleteAccount, setAccountActive } from 'src/module/tracker/api';
import { FormBody, FormDialog, SubmitButton } from 'src/module/tracker/components/form-body';

// ----------------------------------------------------------------------

const ACCOUNT_LENGTH = 254;

type Close = { onClose: () => void };
type PickedProps = Close & { account: Account | null };

function makeSchema(t: TFunction) {
  const required = (key: string) => t('common:validation.requiredField', { field: t(key) });
  return z.object({
    tool: z.string().min(1, { message: required('fields.tool') }),
    account: z
      .string()
      .trim()
      .min(1, { message: required('accounts.accountField') })
      .max(ACCOUNT_LENGTH),
  });
}

type Values = z.infer<ReturnType<typeof makeSchema>>;

function useAddForm(onClose: () => void) {
  const { t } = useTranslate(['tracker', 'common']);
  const tools = useOptions().data?.tools ?? [];
  const schema = useMemo(() => makeSchema(t), [t]);
  const methods = useForm<Values>({
    resolver: zodResolver(schema),
    values: { tool: tools.find((item) => item.supported)?.id ?? '', account: '' },
    resetOptions: { keepDirtyValues: true },
  });
  const save = useSave(
    ({ tool, account }: Values) => addAccount(tool, account),
    () => {
      toast.success(t('accounts.added'));
      onClose();
    }
  );
  return { tools, methods, save, onSubmit: methods.handleSubmit(save.run) };
}

function AddBody({ onClose }: Close) {
  const { t } = useTranslate(['tracker', 'common']);
  const { tools, methods, save, onSubmit } = useAddForm(onClose);

  return (
    <Form methods={methods} onSubmit={onSubmit} sx={{ display: 'contents' }}>
      <FormBody
        title={t('accounts.addTitle')}
        description={t('accounts.addDescription')}
        busy={save.pending}
        actions={<SubmitButton pending={save.pending}>{t('common:actions.save')}</SubmitButton>}
      >
        <Field.Select name="tool" label={t('fields.tool')}>
          {tools.map((item) => (
            <MenuItem key={item.id} value={item.id} disabled={!item.supported}>
              <ListItemText
                primary={item.name}
                secondary={item.supported ? undefined : t('accounts.unsupported')}
              />
            </MenuItem>
          ))}
        </Field.Select>
        <Field.Text
          autoFocus
          required
          name="account"
          label={t('accounts.accountField')}
          slotProps={{ htmlInput: { maxLength: ACCOUNT_LENGTH, autoComplete: 'off' } }}
        />
        <SaveError save={save} />
      </FormBody>
    </Form>
  );
}

export function AddAccountDialog({ open, onClose }: Close & { open: boolean }) {
  return (
    <FormDialog open={open} onClose={onClose}>
      <AddBody onClose={onClose} />
    </FormDialog>
  );
}

// ----------------------------------------------------------------------

export function DeactivateDialog({ account, onClose }: PickedProps) {
  const { t } = useTranslate('tracker');
  const save = useSave(
    () => setAccountActive(account!.id, false),
    () => {
      toast.success(t('accounts.deactivated'));
      onClose();
    }
  );

  return (
    <>
      <ConfirmDialog
        open={!!account}
        title={t('accounts.deactivateTitle')}
        description={t('accounts.deactivateDescription', { account: account?.account })}
        confirmLabel={t('accounts.deactivate')}
        confirmColor="warning"
        onClose={onClose}
        onConfirm={() => save.run()}
      />
      <SaveError save={save} />
    </>
  );
}

// ----------------------------------------------------------------------

export function DeleteDialog({ account, onClose }: PickedProps) {
  const { t } = useTranslate('tracker');
  const toolName = useToolName();
  const save = useSave(
    (confirm: string) => deleteAccount(account!.id, confirm),
    () => {
      toast.success(t('accounts.deleted'));
      onClose();
    }
  );

  return (
    <>
      <ConfirmDialog
        open={!!account}
        title={t('accounts.deleteTitle')}
        description={t('accounts.deleteDescription', {
          account: account?.account,
          tool: account ? toolName(account.tool) : '',
        })}
        requireComment
        commentLabel={t('accounts.confirmField')}
        confirmLabel={t('accounts.deleteForever')}
        confirmColor="error"
        onClose={onClose}
        onConfirm={save.run}
      />
      <SaveError save={save} />
    </>
  );
}
