import type { User, People } from 'src/module/tracker/types';

import { useRef, useState } from 'react';

import { endpoints } from 'src/shared/lib/axios';
import { useApi, useSave } from 'src/shared/hooks/use-api';
import { isNew, newName, addPerson, createKey, getPeople } from 'src/module/tracker/api';

// ----------------------------------------------------------------------

type Added = { id: number; name: string };

function useEnsurePerson() {
  const before = useRef<Set<number> | null>(null);

  return async (name: string, team: string) => {
    if (!before.current) {
      const known = new Set((await getPeople()).users.map((user) => user.id));
      await addPerson(name, team);
      before.current = known;
    }
    const known = before.current;
    const match = (await getPeople()).users
      .filter((user) => user.name === name && !known.has(user.id))
      .map((user) => user.id);
    if (match.length === 0) {
      before.current = null;
      throw new Error('missing user');
    }
    return Math.max(...match);
  };
}

function personName(person: string, users: User[], added: Added | null) {
  if (isNew(person)) return newName(person).trim();
  return users.find((user) => String(user.id) === person)?.name ?? added?.name ?? '';
}

function suggestedName(person: string, name: string) {
  return person && name ? `${name} - MacBook` : '';
}

export function useCreateLaptop(userId?: number) {
  const people = useApi<People>(endpoints.people);
  const [person, setPerson] = useState(userId ? String(userId) : '');
  const [team, setTeam] = useState('');
  const [laptop, setLaptop] = useState<string | null>(null);
  const [added, setAdded] = useState<Added | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const ensurePerson = useEnsurePerson();

  const name = personName(person, people.data?.users ?? [], added);
  const laptopName = laptop ?? suggestedName(person, name);

  const save = useSave(async () => {
    let id = Number(person);
    if (isNew(person)) {
      id = await ensurePerson(name, team);
      setAdded({ id, name });
      setPerson(String(id));
    }
    setSecret(await createKey(id, laptopName.trim()));
  });

  return {
    people,
    person,
    setPerson,
    team,
    setTeam,
    laptopName,
    setLaptop,
    name,
    added,
    secret,
    save,
    ready: !!person && !!name && !!laptopName.trim(),
  };
}

export type CreateLaptop = ReturnType<typeof useCreateLaptop>;
