import { useContext, useMemo } from 'react';

import { exercises } from '@/data/exercises';
import { currentStreak, dayKey, isUnlocked, longestStreak, nextUnlock, planDays, totalPoints } from '@/stats/gamification';

import { useSessions } from './use-data';
import { useToday } from './use-today';
import { DemoContext } from './use-user';

// The prototype plan stays separate from the team’s regular unlock progression.
const prototype = ['seated-knee-bends', 'mini-squats'];
const regularPlan = exercises.filter((e) => !e.unlockPoints);
const demoPlan = exercises.filter((e) => prototype.includes(e.id));

export function useProgress() {
  const { data: sessions, loading } = useSessions();
  const today = useToday();
  const demo = !!useContext(DemoContext);
  return useMemo(() => {
    const points = totalPoints(sessions);
    const plan = demo ? demoPlan : regularPlan;
    const library = demo ? exercises.filter((e) => !plan.includes(e)) : exercises;
    const completed = planDays(sessions, plan);
    const doneToday = new Set(
      sessions.filter((s) => s.success && dayKey(s.startedAt) === dayKey(today)).map((s) => s.exerciseId),
    );
    return {
      loading, sessions, points, demo, plan, doneToday,
      completedDays: new Set(completed.map((s) => dayKey(s.startedAt))),
      streak: currentStreak(completed, today),
      longestStreak: longestStreak(completed),
      next: nextUnlock(library, points),
      unlocked: exercises.filter((e) => plan.includes(e) || isUnlocked(e, points)),
    };
  }, [sessions, loading, today, demo]);
}
