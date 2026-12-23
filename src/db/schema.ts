import type { SQLiteDatabase } from 'expo-sqlite';

export const DATABASE_NAME = 'smart-rehab.db';

/** Each entry upgrades the schema by one version. Never edit an entry once released; append a new one. */
const migrations: string[] = [
  `
  CREATE TABLE patient_profile (
    user_id TEXT PRIMARY KEY NOT NULL,
    condition TEXT NOT NULL,
    operated_side TEXT NOT NULL,
    surgery_date TEXT,
    treatment_start TEXT NOT NULL,
    treatment_end TEXT NOT NULL,
    target_flexion INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    synced INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE sessions (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    exercise_id TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    status TEXT NOT NULL DEFAULT 'open',
    reps INTEGER NOT NULL DEFAULT 0,
    clean_reps INTEGER NOT NULL DEFAULT 0,
    max_flexion REAL NOT NULL DEFAULT 0,
    min_angle REAL NOT NULL DEFAULT 0,
    valgus_events INTEGER NOT NULL DEFAULT 0,
    angle_limit_events INTEGER NOT NULL DEFAULT 0,
    emg_quad_peak INTEGER NOT NULL DEFAULT 0,
    emg_ham_peak INTEGER NOT NULL DEFAULT 0,
    form_percent INTEGER NOT NULL DEFAULT 0,
    success INTEGER NOT NULL DEFAULT 0,
    points INTEGER NOT NULL DEFAULT 0,
    fail_reasons TEXT,
    pain_score INTEGER,
    synced INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX sessions_user_started ON sessions (user_id, started_at);

  CREATE TABLE sample_chunks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
    first_seq INTEGER NOT NULL,
    last_seq INTEGER NOT NULL,
    t0_real_ms INTEGER NOT NULL,
    data BLOB NOT NULL
  );
  CREATE INDEX sample_chunks_session ON sample_chunks (session_id);

  CREATE TABLE settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
  `
  -- Unverified SD data stays outside session history. Packet boundaries can
  -- change on reconnect, so deduplicate by record sequence, not chunk number.
  CREATE TABLE sd_records (
    user_id TEXT NOT NULL,
    device_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    data BLOB NOT NULL CHECK(length(data) = 28),
    PRIMARY KEY (user_id, device_id, seq)
  ) WITHOUT ROWID;

  -- A replacement card may reuse a sequence. Until the firmware supplies a
  -- log ID, reject the entire insert instead of silently mixing recordings.
  CREATE TRIGGER sd_record_conflict BEFORE INSERT ON sd_records
  WHEN EXISTS (
    SELECT 1 FROM sd_records WHERE user_id = NEW.user_id AND device_id = NEW.device_id
      AND seq = NEW.seq AND data <> NEW.data
  )
  BEGIN
    SELECT RAISE(ABORT, 'Conflicting SD record sequence');
  END;
  `,
];

export async function migrateDatabase(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < migrations.length) {
    const sql = migrations[version];
    const next = version + 1;
    // The version bump commits together with the schema change, so a crash cannot leave them out of step.
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
      await db.execAsync(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
}
