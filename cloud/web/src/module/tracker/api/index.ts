import type { People } from '../types';

import axios, { endpoints } from 'src/shared/lib/axios';

// ----------------------------------------------------------------------

export const NEW_PREFIX = 'new:';

export const isNew = (value: string) => value.startsWith(NEW_PREFIX);

export const newName = (value: string) => value.slice(NEW_PREFIX.length);

// ----------------------------------------------------------------------

export function addAccount(tool: string, account: string) {
  return axios.post(endpoints.accounts.list, { tool, account });
}

export function setAccountActive(id: number, active: boolean) {
  return axios.post(endpoints.accounts.active(id), { active });
}

export function deleteAccount(id: number, confirm: string) {
  return axios.delete(endpoints.accounts.byId(id), { data: { confirm } });
}

// ----------------------------------------------------------------------

export async function getPeople() {
  const { data } = await axios.get<People>(endpoints.people);
  return data;
}

export function addTeam(name: string) {
  return axios.post(endpoints.teams.create, { name });
}

export function renameTeam(id: number, name: string) {
  return axios.post(endpoints.teams.byId(id), { name });
}

export async function resolveTeam(value: string) {
  if (!value) return null;
  if (!isNew(value)) return Number(value);
  const name = newName(value);
  const find = async () => (await getPeople()).teams.find((team) => team.name === name)?.id;
  let id = await find();
  if (id === undefined) {
    await addTeam(name);
    id = await find();
  }
  if (id === undefined) throw new Error('missing team');
  return id;
}

export async function updatePerson(id: number, name: string, team: string) {
  return axios.post(endpoints.users.byId(id), { name, team_id: await resolveTeam(team) });
}

export async function addPerson(name: string, team: string) {
  return axios.post(endpoints.users.create, { name, team_id: await resolveTeam(team) });
}

// ----------------------------------------------------------------------

export async function createKey(userId: number, name: string) {
  const { data } = await axios.post<{ key: string }>(endpoints.keys.list, {
    user_id: userId,
    name,
  });
  return data.key;
}

export function revokeKey(id: number) {
  return axios.post(endpoints.keys.revoke(id));
}
