import type { SQLiteDatabase } from 'expo-sqlite';

import type { DataRecord } from '@/ble/protocol';
import type { Exercise } from '@/data/exercises';
import { evaluateAttempt, type AttemptResult } from '@/stats/gamification';
import { SessionTracker, type SessionStats } from '@/stats/session-tracker';

import { appendChunk, createSession, deleteSession, finishSession } from './repository';

const FLUSH_INTERVAL_MS = 1000;

/**
 * Records one exercise attempt: tracks stats live and writes raw records to SQLite
 * about once a second, so a crash loses at most a second of data.
 */
export class SessionRecorder {
  readonly tracker: SessionTracker;
  private buffer: DataRecord[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private writing: Promise<void> = Promise.resolve();
  /** Phone time and brace time of the first record, used until the brace supports time anchors. */
  private anchor: { realMs: number; tMs: number } | null = null;

  constructor(
    private db: SQLiteDatabase,
    readonly id: string,
    private userId: string,
    private exercise: Exercise,
    readonly startedAt = Date.now(),
  ) {
    this.tracker = new SessionTracker(exercise);
  }

  async start() {
    const created = createSession(this.db, {
      id: this.id,
      userId: this.userId,
      exerciseId: this.exercise.id,
      startedAt: this.startedAt,
    });
    // Chunks are only written after the session row exists.
    this.writing = created;
    this.timer = setInterval(() => void this.flush(), FLUSH_INTERVAL_MS);
    await created;
  }

  push(records: DataRecord[]) {
    if (records.length === 0) return;
    this.anchor ??= { realMs: Date.now(), tMs: records[0].tMs };
    this.tracker.push(records);
    this.buffer.push(...records);
  }

  get stats(): SessionStats {
    return this.tracker.current;
  }

  /** Saves the result. An attempt without any brace data is discarded instead of counted as failed. */
  async finish(): Promise<{ stats: SessionStats; result: AttemptResult }> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.flush();
    const stats = this.tracker.current;
    const result = evaluateAttempt(stats, this.exercise);
    if (stats.samples === 0) {
      await deleteSession(this.db, this.id);
      return { stats, result };
    }
    const saved = await finishSession(this.db, this.id, stats, result, Date.now());
    return { stats, result: saved };
  }

  private flush() {
    const records = this.buffer;
    if (records.length === 0) return this.writing;
    this.buffer = [];
    const anchor = this.anchor!;
    const t0 = anchor.realMs + (records[0].tMs - anchor.tMs);
    this.writing = this.writing
      .then(() => appendChunk(this.db, this.id, records, t0))
      .catch((error) => console.warn('Could not save sensor data', error));
    return this.writing;
  }
}
