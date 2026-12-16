import type { User } from '@supabase/supabase-js';
import { createContext, useContext } from 'react';

export const UserContext = createContext<User | null>(null);

/** The signed-in user. Only use inside the authenticated `(app)` routes. */
export function useUser(): User {
  const user = useContext(UserContext);
  if (!user) throw new Error('useUser must be used inside the signed-in part of the app');
  return user;
}
