import type { SQLiteDatabase } from 'expo-sqlite';

import { decodeRecords, encodeRecords, type DataRecord } from '@/ble/protocol';
import type { AttemptResult } from '@/stats/gamification';
import { formPercent, type SessionStats } from '@/stats/session-tracker';

import { notifyDataChanged } from './changes';

export type OperatedSide = 'left' | 'right';

export type PatientProfile = {
  userId: string;
  condition: string;
  operatedSide: OperatedSide;
  /** ISO date, e.g. "2026-11-02". */
  surgeryDate: string | null;
  treatmentStart: string;
  treatmentEnd: string;
  targetFlexion: number;
};

export type SessionRow = {
  id: string;
  exerciseId: string;
  startedAt: number;
  endedAt: number | null;
  status: 'open' | 'closed';
  reps: number;
  cleanReps: number;
  maxFlexion: number;
  minAngle: number;
  valgusEvents: number;
  angleLimitEvents: number;
  emgQuadPeak: number;
  emgHamPeak: number;
  formPercent: number;
  success: boolean;
  points: number;
  failReasons: string[];
  painScore: number | null;
};

type ProfileRecord = {
  user_id: string;
  condition: string;
  operated_side: OperatedSide;
  surgery_date: string | null;
  treatment_start: string;
  treatment_end: string;
  target_flexion: number;
};

type SessionRecord = {
  id: string;
  exercise_id: string;
  started_at: number;
  ended_at: number | null;
  status: 'open' | 'closed';
  reps: number;
  clean_reps: number;
  max_flexion: number;
  min_angle: number;
  valgus_events: number;
  angle_limit_events: number;
  emg_quad_peak: number;
  emg_ham_peak: number;
  form_percent: number;
  success: number;
  points: number;
  fail_reasons: string | null;
  pain_score: number | null;
};

export async function getProfile(db: SQLiteDatabase, userId: string): Promise<PatientProfile | null> {
  const row = await db.getFirstAsync<ProfileRecord>('SELECT * FROM patient_profile WHERE user_id = ?', userId);
  if (!row) return null;
  return {
    userId: row.user_id,
    condition: row.condition,
    operatedSide: row.operated_side,
    surgeryDate: row.surgery_date,
    treatmentStart: row.treatment_start,
    treatmentEnd: row.treatment_end,
    targetFlexion: row.target_flexion,
  };
}

export async function saveProfile(db: SQLiteDatabase, p: PatientProfile) {
  await db.runAsync(
    `INSERT INTO patient_profile
       (user_id, condition, operated_side, surgery_date, treatment_start, treatment_end, target_flexion, updated_at, synced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
     ON CONFLICT (user_id) DO UPDATE SET
       condition = excluded.condition, operated_side = excluded.operated_side, surgery_date = excluded.surgery_date,
       treatment_start = excluded.treatment_start, treatment_end = excluded.treatment_end,
       target_flexion = excluded.target_flexion, updated_at = excluded.updated_at, synced = 0`,
    p.userId,
    p.condition,
    p.operatedSide,
    p.surgeryDate,
    p.treatmentStart,
    p.treatmentEnd,
    p.targetFlexion,
    Date.now(),
  );
  notifyDataChanged();
}

export async function createSession(
  db: SQLiteDatabase,
  s: { id: string; userId: string; exerciseId: string; startedAt: number },
) {
  await db.runAsync(
    'INSERT INTO sessions (id, user_id, exercise_id, started_at) VALUES (?, ?, ?, ?)',
    s.id,
    s.userId,
    s.exerciseId,
    s.startedAt,
  );
}

export async function appendChunk(db: SQLiteDatabase, sessionId: string, records: DataRecord[], t0RealMs: number) {
  if (records.length === 0) return;
  await db.runAsync(
    'INSERT INTO sample_chunks (session_id, first_seq, last_seq, t0_real_ms, data) VALUES (?, ?, ?, ?, ?)',
    sessionId,
    records[0].seq,
    records[records.length - 1].seq,
    Math.round(t0RealMs),
    encodeRecords(records),
  );
}

export async function readSessionRecords(db: SQLiteDatabase, sessionId: string): Promise<DataRecord[]> {
  const chunks = await db.getAllAsync<{ data: Uint8Array }>(
    'SELECT data FROM sample_chunks WHERE session_id = ? ORDER BY id',
    sessionId,
  );
  return chunks.flatMap((c) => decodeRecords(c.data));
}

export async function finishSession(
  db: SQLiteDatabase,
  id: string,
  stats: SessionStats,
  result: AttemptResult,
  endedAt: number,
) {
  await db.runAsync(
    `UPDATE sessions SET
       ended_at = ?, status = 'closed', reps = ?, clean_reps = ?, max_flexion = ?, min_angle = ?,
       valgus_events = ?, angle_limit_events = ?, emg_quad_peak = ?, emg_ham_peak = ?, form_percent = ?,
       success = ?, points = CASE WHEN EXISTS (
         SELECT 1 FROM sessions prior
         WHERE prior.user_id = sessions.user_id AND prior.exercise_id = sessions.exercise_id
           AND prior.id <> sessions.id AND prior.status = 'closed' AND prior.points > 0
           AND date(prior.started_at / 1000, 'unixepoch', 'localtime') =
               date(sessions.started_at / 1000, 'unixepoch', 'localtime')
       ) THEN 0 ELSE ? END, fail_reasons = ?, synced = 0
     WHERE id = ?`,
    endedAt,
    stats.reps,
    stats.cleanReps,
    stats.maxFlexion,
    stats.minAngle,
    stats.valgusEvents,
    stats.angleLimitEvents,
    stats.emgQuadPeak,
    stats.emgHamPeak,
    formPercent(stats),
    result.success ? 1 : 0,
    result.points,
    JSON.stringify(result.reasons),
    id,
  );
  const saved = await db.getFirstAsync<{ points: number }>('SELECT points FROM sessions WHERE id = ?', id);
  notifyDataChanged();
  return { ...result, points: saved?.points ?? 0 };
}

export async function setPainScore(db: SQLiteDatabase, id: string, painScore: number) {
  await db.runAsync('UPDATE sessions SET pain_score = ?, synced = 0 WHERE id = ?', painScore, id);
  notifyDataChanged();
}

export async function listSessions(db: SQLiteDatabase, userId: string): Promise<SessionRow[]> {
  const rows = await db.getAllAsync<SessionRecord>(
    "SELECT * FROM sessions WHERE user_id = ? AND status = 'closed' ORDER BY started_at DESC",
    userId,
  );
  return rows.map(toSessionRow);
}

export async function listOpenSessions(db: SQLiteDatabase): Promise<{ id: string; exerciseId: string; startedAt: number }[]> {
  const rows = await db.getAllAsync<{ id: string; exercise_id: string; started_at: number }>(
    "SELECT id, exercise_id, started_at FROM sessions WHERE status = 'open'",
  );
  return rows.map((r) => ({ id: r.id, exerciseId: r.exercise_id, startedAt: r.started_at }));
}

export async function lastChunkTime(db: SQLiteDatabase, sessionId: string): Promise<number | null> {
  const row = await db.getFirstAsync<{ t: number | null }>(
    'SELECT MAX(t0_real_ms) AS t FROM sample_chunks WHERE session_id = ?',
    sessionId,
  );
  return row?.t ?? null;
}

export async function deleteSession(db: SQLiteDatabase, id: string) {
  await db.runAsync('DELETE FROM sessions WHERE id = ?', id);
  notifyDataChanged();
}

/** GDPR: removes everything stored on this phone for the user. */
export async function deleteUserData(db: SQLiteDatabase, userId: string) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM sd_records WHERE user_id = ?', userId);
    await db.runAsync('DELETE FROM sessions WHERE user_id = ?', userId);
    await db.runAsync('DELETE FROM patient_profile WHERE user_id = ?', userId);
  });
  notifyDataChanged();
}

export async function getSetting(db: SQLiteDatabase, key: string) {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setSetting(db: SQLiteDatabase, key: string, value: string | null) {
  if (value === null) await db.runAsync('DELETE FROM settings WHERE key = ?', key);
  else
    await db.runAsync(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      key,
      value,
    );
}

function toSessionRow(r: SessionRecord): SessionRow {
  return {
    id: r.id,
    exerciseId: r.exercise_id,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    status: r.status,
    reps: r.reps,
    cleanReps: r.clean_reps,
    maxFlexion: r.max_flexion,
    minAngle: r.min_angle,
    valgusEvents: r.valgus_events,
    angleLimitEvents: r.angle_limit_events,
    emgQuadPeak: r.emg_quad_peak,
    emgHamPeak: r.emg_ham_peak,
    formPercent: r.form_percent,
    success: r.success === 1,
    points: r.points,
    failReasons: r.fail_reasons ? (JSON.parse(r.fail_reasons) as string[]) : [],
    painScore: r.pain_score,
  };
}
