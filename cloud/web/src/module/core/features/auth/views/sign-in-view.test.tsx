import { it, expect, describe } from 'vitest';
import userEvent from '@testing-library/user-event';
import { screen, waitFor } from '@testing-library/react';

import { endpoints } from 'src/shared/lib/axios';
import { fakeBackend } from 'src/test/fake-backend';
import common from 'src/locales/langs/en/common.json';
import { AuthStatusProbe, renderWithAppProviders } from 'src/test/render';

import { SignInView } from './sign-in-view';

// ----------------------------------------------------------------------

function backend() {
  let admin: string | null = null;
  fakeBackend((config) => {
    if (config.url === endpoints.session) return { data: { admin, csrf: 'token' } };
    const { username, password } = JSON.parse(config.data as string);
    if (password !== 'right') return { status: 401, data: { error: 'wrong_login' } };
    admin = username;
    return { data: {} };
  });
}

async function signIn(password: string) {
  backend();
  const user = userEvent.setup();
  const { container } = renderWithAppProviders(
    <>
      <AuthStatusProbe />
      <SignInView />
    </>
  );
  await screen.findByText('session: signed out');
  await user.type(await screen.findByRole('textbox'), 'root');
  await user.type(container.querySelector('input[name="password"]')!, password);
  await user.click(container.querySelector('button[type="submit"]')!);
}

describe('sign in', () => {
  it('shows the error for a wrong login', async () => {
    await signIn('wrong');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(common.errors.wrong_login);
    expect(screen.getByText('session: signed out')).toBeInTheDocument();
  });

  it('reaches the signed-in state with a correct login', async () => {
    await signIn('right');

    await waitFor(() => expect(screen.getByText('session: root')).toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
