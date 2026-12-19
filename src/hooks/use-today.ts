import { useEffect, useMemo, useState } from 'react';

import { dayKey } from '@/stats/gamification';
import { parseIsoDate } from '@/stats/treatment';

/** Today's local date (midnight). Updates when the day changes while the app is open. */
export function useToday(): Date {
  const [today, setToday] = useState(() => dayKey(Date.now()));
  useEffect(() => {
    const timer = setInterval(() => setToday(dayKey(Date.now())), 60_000);
    return () => clearInterval(timer);
  }, []);
  return useMemo(() => parseIsoDate(today)!, [today]);
}
