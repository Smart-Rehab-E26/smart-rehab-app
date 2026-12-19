import type { Exercise } from '@/data/exercises';

import { formPercent, type SessionStats } from './session-tracker';

export const POINTS_PER_EXERCISE = 10;
export const MIN_FORM_PERCENT = 70;
export const ANGLE_TOLERANCE = 5;
export const STRAIGHT_TOLERANCE = 10;

export type AttemptResult = { success: boolean; points: number; reasons: string[] };

/** Decides whether an exercise attempt counts as completed, and why not. */
export function evaluateAttempt(
  stats: Pick<SessionStats, 'reps' | 'cleanReps' | 'maxFlexion' | 'valgusEvents'>,
  exercise: Exercise,
): AttemptResult {
  const reasons: string[] = [];
  const target = exercise.sets * exercise.reps;

  if (stats.reps < target) reasons.push(`${stats.reps} of ${target} reps`);

  if (exercise.goal === 'flexion' && stats.maxFlexion < exercise.targetAngle - ANGLE_TOLERANCE) {
    reasons.push(`Reached ${Math.round(stats.maxFlexion)}° of ${exercise.targetAngle}°`);
  }
  if (exercise.goal === 'straight' && stats.maxFlexion > exercise.targetAngle + STRAIGHT_TOLERANCE) {
    reasons.push(`Knee bent to ${Math.round(stats.maxFlexion)}°, keep it straight`);
  }

  if (stats.reps > 0 && formPercent(stats) < MIN_FORM_PERCENT) {
    reasons.push(
      stats.valgusEvents > 0
        ? `Knee caved in ${stats.valgusEvents} time${stats.valgusEvents === 1 ? '' : 's'}`
        : `Only ${formPercent(stats)}% clean reps`,
    );
  }

  const success = reasons.length === 0;
  return { success, points: success ? POINTS_PER_EXERCISE : 0, reasons };
}

type ScoredSession = { startedAt: number; success: boolean; points: number };

export function totalPoints(sessions: Pick<ScoredSession, 'points'>[]) {
  return sessions.reduce((sum, s) => sum + s.points, 0);
}

/** Count a day once, when all exercises in the daily plan have been completed. */
export function planDays(
  sessions: (ScoredSession & { exerciseId: string })[],
  plan: Pick<Exercise, 'id'>[],
) {
  const byDay = new Map<string, Set<string>>();
  const complete: ScoredSession[] = [];
  for (const session of sessions) {
    if (!session.success || !plan.some((e) => e.id === session.exerciseId)) continue;
    const key = dayKey(session.startedAt);
    const ids = byDay.get(key) ?? new Set<string>();
    if (ids.has(session.exerciseId)) continue;
    ids.add(session.exerciseId);
    byDay.set(key, ids);
    if (ids.size === plan.length) complete.push(session);
  }
  return complete;
}

/** Local calendar day, e.g. "2026-12-16". */
export function dayKey(time: number | Date) {
  const d = new Date(time);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function previousDay(date: Date) {
  const d = new Date(date);
  d.setDate(d.getDate() - 1);
  return d;
}

/**
 * Consecutive days with at least one successful exercise. A streak that ended
 * yesterday is still alive today until the day is over.
 */
export function currentStreak(sessions: ScoredSession[], now = new Date()) {
  const days = new Set(sessions.filter((s) => s.success).map((s) => dayKey(s.startedAt)));
  const doneToday = days.has(dayKey(now));
  let cursor = doneToday ? now : previousDay(now);
  let count = 0;
  while (days.has(dayKey(cursor))) {
    count++;
    cursor = previousDay(cursor);
  }
  return { days: count, doneToday };
}

/** Longest run of consecutive successful days ever. */
export function longestStreak(sessions: ScoredSession[]) {
  const days = [...new Set(sessions.filter((s) => s.success).map((s) => dayKey(s.startedAt)))].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of days) {
    const [y, m, d] = day.split('-').map(Number);
    run = prev === dayKey(previousDay(new Date(y, m - 1, d))) ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

export function isUnlocked(exercise: Exercise, points: number) {
  return points >= exercise.unlockPoints;
}

export function nextUnlock(exercises: Exercise[], points: number) {
  const next = exercises
    .filter((e) => !isUnlocked(e, points))
    .sort((a, b) => a.unlockPoints - b.unlockPoints)[0];
  return next ? { exercise: next, pointsNeeded: next.unlockPoints - points } : null;
}

/** Exercises that became available when the total went from `before` to `after`. */
export function newlyUnlocked(exercises: Exercise[], before: number, after: number) {
  return exercises.filter((e) => e.unlockPoints > before && e.unlockPoints <= after);
}
