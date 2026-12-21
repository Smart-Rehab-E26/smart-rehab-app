import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { SQLiteDatabase } from 'expo-sqlite';

import { hexToBytes } from '@/ble/encoding';
import { parseLiveMessage, type DataRecord } from '@/ble/protocol';
import { exercises, findExercise } from '@/data/exercises';
import { SessionRecorder } from '@/db/recorder';
import { listSessions, readSessionRecords } from '@/db/repository';
import { migrateDatabase } from '@/db/schema';
import { openTestDatabase } from '@/db/test-database';
import { currentStreak, evaluateAttempt, nextUnlock, totalPoints } from '@/stats/gamification';
import { SessionTracker } from '@/stats/session-tracker';

import { captureLiveHex } from './knee-brace-capture';
import { MockSensorSource } from './mock-sensor-source';
import { ReplaySensorSource } from './replay-sensor-source';
import type { SensorSource } from './types';

const heelSlides = findExercise('heel-slides')!;
const capture = captureLiveHex.flatMap((hex) => parseLiveMessage(hexToBytes(hex))) as DataRecord[];
const now = new Date(2026, 11, 16, 10).getTime();

let db: SQLiteDatabase;

beforeEach(async () => {
  db = await openTestDatabase();
  await migrateDatabase(db);
  jest.useFakeTimers({ now });
});

afterEach(() => {
  jest.useRealTimers();
});

/** Streams a sensor source into a recorder for `ms` of simulated time, like the live session screen. */
async function record(source: SensorSource, id: string, ms: number) {
  const recorder = new SessionRecorder(db, id, 'u1', heelSlides);
  await recorder.start();
  const unsubscribe = source.subscribe((records) => recorder.push(records));
  source.start();
  await jest.advanceTimersByTimeAsync(ms);
  source.stop();
  unsubscribe();
  return recorder.finish();
}

/** Synthetic heel slides: 0° → 90° → 0° every two seconds with no alerts. */
function perfectBends(count: number): DataRecord[] {
  const angles = [0, 45, 90, 45];
  return Array.from({ length: count * angles.length + 1 }, (_, i) => ({
    ...capture[0],
    seq: i,
    tMs: i * 500,
    potAngle: angles[i % angles.length],
  }));
}

describe('brace → app pipeline', () => {
  it('turns the recorded brace packets into stored data and a session result', async () => {
    const { stats, result } = await record(new ReplaySensorSource(), 'replay', capture.length * 1000);

    const stored = await readSessionRecords(db, 'replay');
    expect(stored).toHaveLength(capture.length);
    expect(stored.every((r, i) => i === 0 || r.seq > stored[i - 1].seq)).toBe(true);
    expect(stats.angleLimitEvents).toBe(5);
    expect(stats.maxFlexion).toBeCloseTo(90.15);

    const [row] = await listSessions(db, 'u1');
    expect(row).toMatchObject({ reps: stats.reps, success: result.success, failReasons: result.reasons });
  });

  it('counts reps and flags knee valgus from the simulated 75 Hz brace', async () => {
    const { stats } = await record(new MockSensorSource(), 'mock', 60_000);

    expect(stats.samples).toBeGreaterThanOrEqual(4400);
    expect(stats.reps).toBeGreaterThanOrEqual(13);
    expect(stats.reps).toBeLessThanOrEqual(15);
    expect(stats.valgusEvents).toBeGreaterThan(0);
    expect(stats.cleanReps).toBeLessThan(stats.reps);
  });

  it('decodes live BLE bytes into patient feedback', () => {
    const tracker = new SessionTracker(heelSlides);
    for (const hex of captureLiveHex.slice(0, 8)) tracker.push(parseLiveMessage(hexToBytes(hex)) as DataRecord[]);

    expect(evaluateAttempt(tracker.current, heelSlides)).toEqual({
      success: false,
      points: 0,
      reasons: ['2 of 30 reps'],
    });
  });
});

describe('gamification after a completed session', () => {
  it('awards points, starts a streak and moves towards the next unlock', async () => {
    const recorder = new SessionRecorder(db, 'good', 'u1', heelSlides);
    await recorder.start();
    recorder.push(perfectBends(heelSlides.sets * heelSlides.reps));
    const { result } = await recorder.finish();

    expect(result).toEqual({ success: true, points: 10, reasons: [] });
    const sessions = await listSessions(db, 'u1');
    expect(totalPoints(sessions)).toBe(10);
    expect(currentStreak(sessions, new Date(now))).toEqual({ days: 1, doneToday: true });
    expect(nextUnlock(exercises, totalPoints(sessions))?.pointsNeeded).toBe(40);
  });
});
