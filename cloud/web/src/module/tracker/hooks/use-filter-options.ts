import type { PickOption } from '../components/pick-one';
import type { Rows, People, Account, Options } from '../types';

import { useTranslate } from 'src/locales';
import { endpoints } from 'src/shared/lib/axios';
import { useApi } from 'src/shared/hooks/use-api';

import { useOptions, useToolName } from './use-options';

// ----------------------------------------------------------------------

const plain = (value: string): PickOption => ({ value, label: value });

const NO_OPTIONS: Options = { tools: [], teams: [], users: [], accounts: [], projects: [] };

export function useFilterOptions() {
  const { t } = useTranslate('tracker');
  const options = useOptions();
  const people = useApi<People>(endpoints.people);
  const accounts = useApi<Rows<Account>>(endpoints.accounts.list);
  const toolName = useToolName();
  const data = options.data ?? NO_OPTIONS;

  const teamOf = (id: number) => {
    const teamId = people.data?.users.find((user) => user.id === id)?.team_id;
    return people.data?.teams.find((team) => team.id === teamId)?.name ?? t('noTeam');
  };
  const toolsOf = (account: string) => {
    const found = (accounts.data?.rows ?? []).filter((row) => row.account === account);
    return [...new Set(found.map((row) => toolName(row.tool)))].join(', ');
  };

  return {
    loading: options.loading,
    error: options.error,
    tools: data.tools.filter((tool) => tool.supported),
    user: data.users.map((user): PickOption => ({
      value: String(user.id),
      label: user.name,
      note: teamOf(user.id),
    })),
    team: data.teams.map((team): PickOption => ({
      value: String(team.id),
      label: team.name,
    })),
    account: data.accounts.map((account): PickOption => ({
      ...plain(account),
      note: toolsOf(account),
    })),
    project: data.projects.map(plain),
  };
}
