import type { People } from '../types';

import { useTranslate } from 'src/locales';
import { endpoints } from 'src/shared/lib/axios';
import { useApi } from 'src/shared/hooks/use-api';

import { PickOne } from './pick-one';

// ----------------------------------------------------------------------

type Props = { value: string; onChange: (value: string) => void };

export function TeamField({ value, onChange }: Props) {
  const { t } = useTranslate('tracker');
  const people = useApi<People>(endpoints.people);
  return (
    <PickOne
      creatable
      size="medium"
      label={t('people.teamOptional')}
      placeholder={t('people.pickTeam')}
      value={value}
      options={(people.data?.teams ?? []).map((team) => ({
        value: String(team.id),
        label: team.name,
      }))}
      loading={people.loading}
      error={people.error}
      onChange={onChange}
    />
  );
}
