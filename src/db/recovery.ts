import type { SQLiteDatabase } from 'expo-sqlite';

import { findExercise } from '@/data/exercises';
import { evaluateAttempt } from '@/stats/gamification';
import { SessionTracker } from '@/stats/session-tracker';

import { deleteSession, finishSession, lastChunkTime, listOpenSessions, readSessionRecords } from './repository';

/**
 * Sessions still marked open at app start were interrupted (crash, app killed, phone died).
 * Rebuild their result from the stored records so nothing the patient did is lost.
 */
export async function recoverOpenSessions(db: SQLiteDatabase) {
  for (const open of await listOpenSessions(db)) {
    const exercise = findExercise(open.exerciseId);
    const records = await readSessionRecords(db, open.id);
    if (!exercise || records.length === 0) {
      await deleteSession(db, open.id);
      continue;
    }
    const tracker = new SessionTracker(exercise);
    tracker.push(records);
    const stats = tracker.current;
    const endedAt = (await lastChunkTime(db, open.id)) ?? open.startedAt;
    await finishSession(db, open.id, stats, evaluateAttempt(stats, exercise), endedAt);
  }
}
