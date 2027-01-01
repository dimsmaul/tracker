import type { TFunction } from 'i18next';

import * as z from 'zod';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useBoolean } from 'minimal-shared/hooks';
import { zodResolver } from '@hookform/resolvers/zod';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';

import { useTranslate } from 'src/locales';
import { Iconify } from 'src/shared/ui/iconify';
import { Form, Field } from 'src/shared/ui/hook-form';
import { useErrorMessage } from 'src/shared/hooks/use-error-message';

import { useAuthContext } from '../hooks';
import { FormHead } from '../components/form-head';

// ----------------------------------------------------------------------

function makeSchema(t: TFunction) {
  return z.object({
    username: z.string().min(1, { message: t('validation.usernameRequired') }),
    password: z.string().min(1, { message: t('validation.passwordRequired') }),
  });
}

type SignInSchema = z.infer<ReturnType<typeof makeSchema>>;

function useSignInForm() {
  const { t } = useTranslate('auth');
  const { signIn, error: sessionError } = useAuthContext();
  const [failure, setFailure] = useState<unknown>(null);
  const schema = useMemo(() => makeSchema(t), [t]);
  const methods = useForm<SignInSchema>({
    resolver: zodResolver(schema),
    defaultValues: { username: '', password: '' },
  });

  const onSubmit = methods.handleSubmit(async (values) => {
    setFailure(null);
    try {
      await signIn(values);
    } catch (error) {
      setFailure(error);
    }
  });

  return { methods, onSubmit, error: failure ?? sessionError };
}

function PasswordField() {
  const { t } = useTranslate('auth');
  const visible = useBoolean();
  return (
    <Field.Text
      name="password"
      label={t('signIn.fields.password')}
      type={visible.value ? 'text' : 'password'}
      autoComplete="current-password"
      slotProps={{
        inputLabel: { shrink: true },
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                onClick={visible.onToggle}
                edge="end"
                aria-label={t(visible.value ? 'signIn.hidePassword' : 'signIn.showPassword')}
              >
                <Iconify icon={visible.value ? 'solar:eye-bold' : 'solar:eye-closed-bold'} />
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

export function SignInView() {
  const { t } = useTranslate('auth');
  const message = useErrorMessage();
  const { methods, onSubmit, error } = useSignInForm();

  return (
    <>
      <FormHead
        title={t('signIn.title')}
        description={t('signIn.description')}
        sx={{ textAlign: { xs: 'center', md: 'left' } }}
      />

      {!!error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {message(error)}
        </Alert>
      )}

      <Form methods={methods} onSubmit={onSubmit}>
        <Box sx={{ gap: 3, display: 'flex', flexDirection: 'column' }}>
          <Field.Text
            name="username"
            label={t('signIn.fields.username')}
            autoComplete="username"
            autoFocus
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <PasswordField />
          <Button
            fullWidth
            color="inherit"
            size="large"
            type="submit"
            variant="contained"
            loading={methods.formState.isSubmitting}
            loadingIndicator={t('signIn.submitting')}
          >
            {t('signIn.submit')}
          </Button>
        </Box>
      </Form>
    </>
  );
}
