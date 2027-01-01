import { useTranslate } from 'src/locales';
import { CONFIG } from 'src/shared/config';

import { SignInView } from '../views/sign-in-view';

// ----------------------------------------------------------------------

export default function Page() {
  const { t } = useTranslate('auth');

  return (
    <>
      <title>{`${t('signIn.pageTitle')} - ${CONFIG.appName}`}</title>

      <SignInView />
    </>
  );
}
