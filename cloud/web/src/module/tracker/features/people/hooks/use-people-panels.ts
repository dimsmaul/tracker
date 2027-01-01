import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useBoolean } from 'minimal-shared/hooks';

// ----------------------------------------------------------------------

type Laptop = { open: boolean; userId?: number };

export function usePeoplePanels() {
  const [params, setParams] = useSearchParams();
  const [person, setPerson] = useState(() => ({
    open: params.has('person'),
    userId: Number(params.get('person')) || null,
  }));
  const [laptop, setLaptop] = useState<Laptop>({ open: false });
  const [editing, setEditing] = useState<number | null>(null);
  const teams = useBoolean();

  return {
    person,
    laptop,
    editing,
    teams,
    openPerson: (userId: number) => setPerson({ open: true, userId }),
    closePerson: () => {
      setPerson((current) => ({ ...current, open: false }));
      if (params.has('person')) setParams({}, { replace: true });
    },
    openLaptop: (userId?: number) => setLaptop({ open: true, userId }),
    closeLaptop: () => setLaptop((current) => ({ ...current, open: false })),
    openEdit: (userId: number) => setEditing(userId),
    closeEdit: () => setEditing(null),
  };
}
