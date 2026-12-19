import type { SessionRow } from '@/db/repository';

import { dayKey } from './gamification';

type Session = Pick<
  SessionRow,
  'startedAt' | 'endedAt' | 'reps' | 'cleanReps' | 'maxFlexion' | 'valgusEvents' | 'success' | 'painScore' | 'exerciseId'
>;

export const weekdayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** The last `n` local days ending with `today`, oldest first. */
export function lastDays(n: number, today: Date): Date[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (n - 1 - i));
    return d;
  });
}

/** Monday to Sunday of the week containing `today`. */
export function currentWeek(today: Date): Date[] {
  const monday = new Date(today);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return lastDays(7, addDaysLocal(monday, 6));
}

function addDaysLocal(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function byDay(sessions: Session[]) {
  const map = new Map<string, Session[]>();
  for (const s of sessions) {
    const key = dayKey(s.startedAt);
    map.set(key, [...(map.get(key) ?? []), s]);
  }
  return map;
}

/** One value per day; days without sessions give `empty`. */
export function dailySeries(
  sessions: Session[],
  days: Date[],
  value: (daySessions: Session[]) => number,
  empty = 0,
): number[] {
  const map = byDay(sessions);
  return days.map((d) => {
    const list = map.get(dayKey(d));
    return list && list.length > 0 ? value(list) : empty;
  });
}

export const maxFlexion = (list: Session[]) => Math.round(Math.max(...list.map((s) => s.maxFlexion)));
export const valgusCount = (list: Session[]) => list.reduce((sum, s) => sum + s.valgusEvents, 0);
export const successCount = (list: Session[]) => list.filter((s) => s.success).length;

export function cleanRepPercent(list: Pick<Session, 'reps' | 'cleanReps'>[]) {
  const reps = list.reduce((sum, s) => sum + s.reps, 0);
  const clean = list.reduce((sum, s) => sum + s.cleanReps, 0);
  return reps === 0 ? 0 : Math.round((clean / reps) * 100);
}

export function totalsFor(list: Session[]) {
  const ms = list.reduce((sum, s) => sum + Math.max((s.endedAt ?? s.startedAt) - s.startedAt, 0), 0);
  return {
    minutes: Math.round(ms / 60000),
    reps: list.reduce((sum, s) => sum + s.reps, 0),
    exercisesDone: new Set(list.filter((s) => s.success).map((s) => s.exerciseId)).size,
  };
}

/** Best flexion on days that had sessions, oldest first, for trend charts. */
export function flexionTrend(sessions: Session[], since: number) {
  const days = [...byDay(sessions.filter((s) => s.startedAt >= since)).entries()].sort(([a], [b]) => a.localeCompare(b));
  return days.map(([, list]) => maxFlexion(list));
}

/** Change in best flexion between the last 7 days and the 7 days before. Null without data in both. */
export function flexionChangeThisWeek(sessions: Session[], today: Date) {
  const week = lastDays(7, today).map(dayKey);
  const prev = lastDays(14, today).slice(0, 7).map(dayKey);
  const best = (keys: string[]) => {
    const list = sessions.filter((s) => keys.includes(dayKey(s.startedAt)));
    return list.length ? maxFlexion(list) : null;
  };
  const a = best(week);
  const b = best(prev);
  return a === null || b === null ? null : a - b;
}

/** Latest pain scores the patient entered, oldest first. */
export function painScores(sessions: Session[], count: number) {
  return sessions
    .filter((s) => s.painScore !== null)
    .sort((a, b) => a.startedAt - b.startedAt)
    .slice(-count)
    .map((s) => s.painScore!);
}
