import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { SQLiteDatabase } from 'expo-sqlite';

import { hexToBytes } from '@/ble/encoding';
import { parseLiveMessage, type DataRecord } from '@/ble/protocol';
import { findExercise } from '@/data/exercises';
import { captureLiveHex } from '@/sensors/knee-brace-capture';
import { defaultProfile } from '@/stats/treatment';

import { SessionRecorder } from './recorder';
import { recoverOpenSessions } from './recovery';
import {
  appendChunk,
  createSession,
  deleteUserData,
  getProfile,
  listOpenSessions,
  listSessions,
  readSessionRecords,
  saveProfile,
  setPainScore,
} from './repository';
import { migrateDatabase } from './schema';
import { openTestDatabase } from './test-database';

const capture = captureLiveHex.flatMap((hex) => parseLiveMessage(hexToBytes(hex))) as DataRecord[];
const heelSlides = findExercise('heel-slides')!;
const start = new Date(2026, 11, 16, 10).getTime();

let db: SQLiteDatabase;

beforeEach(async () => {
  db = await openTestDatabase();
  await migrateDatabase(db);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('database schema', () => {
  it('creates every table and records the schema version', async () => {
    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );
    expect(tables.map((t) => t.name)).toEqual(['patient_profile', 'sample_chunks', 'sd_records', 'sessions', 'settings']);
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 2 });
  });

  it('can run again on an up-to-date database without failing', async () => {
    await expect(migrateDatabase(db)).resolves.toBeUndefined();
  });

  it('upgrades a version 1 database without changing the existing patient profile', async () => {
    await db.execAsync('DROP TABLE sd_records; PRAGMA user_version = 1;');
    const profile = defaultProfile('existing', new Date(2026, 11, 16));
    await saveProfile(db, profile);
    await migrateDatabase(db);
    expect(await getProfile(db, 'existing')).toEqual(profile);
    expect(await db.getAllAsync('SELECT * FROM sd_records')).toEqual([]);
  });
});

describe('patient profile', () => {
  it('saves a profile and updates it in place', async () => {
    const profile = defaultProfile('u1', new Date(2026, 11, 16));
    await saveProfile(db, profile);
    await saveProfile(db, { ...profile, operatedSide: 'left', targetFlexion: 110 });
    expect(await getProfile(db, 'u1')).toEqual({ ...profile, operatedSide: 'left', targetFlexion: 110 });
  });

  it('returns null for a user without a profile', async () => {
    expect(await getProfile(db, 'nobody')).toBeNull();
  });
});

describe('session recording', () => {
  it('stores raw brace data byte-for-byte and the finished result', async () => {
    jest.useFakeTimers({ now: start });
    const recorder = new SessionRecorder(db, 's1', 'u1', heelSlides, start);
    await recorder.start();
    recorder.push(capture.slice(0, 8));
    const { stats, result } = await recorder.finish();

    expect(await readSessionRecords(db, 's1')).toEqual(capture.slice(0, 8));
    const [row] = await listSessions(db, 'u1');
    expect(row).toMatchObject({
      id: 's1',
      status: 'closed',
      reps: stats.reps,
      cleanReps: 2,
      success: result.success,
      failReasons: result.reasons,
      painScore: null,
    });

    await setPainScore(db, 's1', 3);
    expect((await listSessions(db, 'u1'))[0].painScore).toBe(3);
  });

  it('discards an attempt that never received brace data', async () => {
    const recorder = new SessionRecorder(db, 'empty', 'u1', heelSlides, start);
    await recorder.start();
    await recorder.finish();
    expect(await db.getAllAsync('SELECT id FROM sessions')).toEqual([]);
  });

  it('only lists sessions that belong to the user', async () => {
    jest.useFakeTimers({ now: start });
    for (const [id, user] of [['a', 'u1'], ['b', 'u2']]) {
      const recorder = new SessionRecorder(db, id, user, heelSlides, start);
      await recorder.start();
      recorder.push(capture.slice(0, 4));
      await recorder.finish();
    }
    expect((await listSessions(db, 'u1')).map((s) => s.id)).toEqual(['a']);
  });
});

describe('crash recovery', () => {
  it('rebuilds an interrupted session from the data saved before the crash', async () => {
    jest.useFakeTimers({ now: start });
    const recorder = new SessionRecorder(db, 'crashed', 'u1', heelSlides, start);
    await recorder.start();
    recorder.push(capture.slice(0, 8));
    // One flush interval passes, then the app is killed before finish() runs.
    await jest.advanceTimersByTimeAsync(1000);
    expect(await listOpenSessions(db)).toHaveLength(1);

    await recoverOpenSessions(db);

    expect(await listOpenSessions(db)).toEqual([]);
    const [row] = await listSessions(db, 'u1');
    expect(row).toMatchObject({ id: 'crashed', status: 'closed', reps: 2, cleanReps: 2, endedAt: start });
  });

  it('removes interrupted sessions with no data or an unknown exercise', async () => {
    await createSession(db, { id: 'no-data', userId: 'u1', exerciseId: 'heel-slides', startedAt: start });
    await createSession(db, { id: 'unknown', userId: 'u1', exerciseId: 'removed-exercise', startedAt: start });
    await appendChunk(db, 'unknown', capture.slice(0, 4), start);

    await recoverOpenSessions(db);

    expect(await db.getAllAsync('SELECT id FROM sessions')).toEqual([]);
    expect(await db.getAllAsync('SELECT id FROM sample_chunks')).toEqual([]);
  });
});

describe('GDPR deletion', () => {
  it('removes the profile, sessions and raw sensor data of one user only', async () => {
    jest.useFakeTimers({ now: start });
    await saveProfile(db, defaultProfile('u1'));
    await saveProfile(db, defaultProfile('u2'));
    for (const [id, user] of [['a', 'u1'], ['b', 'u2']]) {
      const recorder = new SessionRecorder(db, id, user, heelSlides, start);
      await recorder.start();
      recorder.push(capture.slice(0, 4));
      await recorder.finish();
    }

    await deleteUserData(db, 'u1');

    expect(await getProfile(db, 'u1')).toBeNull();
    expect(await listSessions(db, 'u1')).toEqual([]);
    expect(await readSessionRecords(db, 'a')).toEqual([]);
    expect(await getProfile(db, 'u2')).not.toBeNull();
    expect(await readSessionRecords(db, 'b')).toHaveLength(4);
  });
});
