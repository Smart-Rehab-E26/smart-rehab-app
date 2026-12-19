import { useMemo } from 'react';

import { exercises } from '@/data/exercises';
import { currentStreak, dayKey, isUnlocked, longestStreak, nextUnlock, totalPoints } from '@/stats/gamification';

import { useSessions } from './use-data';
import { useToday } from './use-today';

/** Points, streak and unlocks, all derived from the saved sessions. */
export function useProgress() {
  const { data: sessions, loading } = useSessions();
  const today = useToday();
  return useMemo(() => {
    const points = totalPoints(sessions);
    const todayKey = dayKey(today);
    const doneToday = new Set(
      sessions.filter((s) => s.success && dayKey(s.startedAt) === todayKey).map((s) => s.exerciseId),
    );
    return {
      loading,
      sessions,
      points,
      streak: currentStreak(sessions, today),
      longestStreak: longestStreak(sessions),
      next: nextUnlock(exercises, points),
      unlocked: exercises.filter((e) => isUnlocked(e, points)),
      doneToday,
    };
  }, [sessions, loading, today]);
}
