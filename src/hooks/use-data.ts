import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { onDataChanged } from '@/db/changes';
import { getProfile, listSessions, type PatientProfile, type SessionRow } from '@/db/repository';

import { useUser } from './use-user';

type Loadable<T> = { data: T; loading: boolean };

/** All finished sessions of the signed-in user, newest first. Refreshes after every write. */
export function useSessions(): Loadable<SessionRow[]> {
  const db = useSQLiteContext();
  const userId = useUser().id;
  const [state, setState] = useState<Loadable<SessionRow[]>>({ data: [], loading: true });

  useEffect(() => {
    let active = true;
    const load = () =>
      listSessions(db, userId)
        .then((data) => active && setState({ data, loading: false }))
        .catch((error) => console.warn('Could not load sessions', error));
    void load();
    const unsubscribe = onDataChanged(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [db, userId]);

  return state;
}

export function useProfile(): Loadable<PatientProfile | null> {
  const db = useSQLiteContext();
  const userId = useUser().id;
  const [state, setState] = useState<Loadable<PatientProfile | null>>({ data: null, loading: true });

  useEffect(() => {
    let active = true;
    const load = () =>
      getProfile(db, userId)
        .then((data) => active && setState({ data, loading: false }))
        .catch((error) => console.warn('Could not load profile', error));
    void load();
    const unsubscribe = onDataChanged(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [db, userId]);

  return state;
}
