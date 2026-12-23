import type { SQLiteDatabase } from 'expo-sqlite';

import { RECORD_SIZE } from '@/ble/constants';
import { parseRecord, parseSyncChunk } from '@/ble/protocol';

// Limit queued notifications to the firmware's advertised window. No ACKs or
// commits are sent: receiving a chunk does not establish a complete transfer.
const MAX_PENDING_CHUNKS = 64;

/** One receiver per connection. Only accepts SD notifications, never live data. */
export class SyncReceiver {
  private pending = 0;
  private stopped = false;
  private failed = false;
  private writes = Promise.resolve();

  constructor(
    private db: SQLiteDatabase,
    private userId: string,
    private deviceId: string,
    private onError: (message: string) => void,
  ) {}

  receive(bytes: Uint8Array) {
    if (this.stopped || this.failed) return;
    if (this.pending >= MAX_PENDING_CHUNKS) {
      this.stop('SD card buffer full. The transfer is incomplete.');
      return;
    }
    const chunk = parseSyncChunk(bytes);
    if (!chunk) {
      this.stop('Invalid SD card packet. The transfer is incomplete.');
      return;
    }

    // Copy the original bytes, including marker and time anchor payloads.
    // One SQLite statement per chunk keeps inserts atomic alongside live recording.
    const params = chunk.records.flatMap(({ seq }, i) => {
      const start = 4 + i * RECORD_SIZE;
      return [this.userId, this.deviceId, seq, new Uint8Array(bytes.subarray(start, start + RECORD_SIZE))];
    });
    this.pending++;
    this.writes = this.writes.then(async () => {
      try {
        if (this.failed) return;
        const values = chunk.records.map(() => '(?, ?, ?, ?)').join(', ');
        await this.db.runAsync(
          `INSERT INTO sd_records (user_id, device_id, seq, data) VALUES ${values}
           ON CONFLICT (user_id, device_id, seq) DO NOTHING`,
          ...params,
        );
      } catch {
        this.failed = true;
        this.onError(`Could not save SD card chunk ${chunk.index}. The transfer is incomplete.`);
      } finally {
        this.pending--;
      }
    });
  }

  private stop(message: string) {
    this.stopped = true;
    this.onError(message);
  }

  /** Reject late notifications and let all accepted writes finish. */
  close() {
    this.stopped = true;
    return this.writes;
  }
}

/** Read staged records in brace order, even if chunks arrived out of order. */
export async function readStoredRecords(db: SQLiteDatabase, userId: string, deviceId: string, afterSeq = -1) {
  const rows = await db.getAllAsync<{ data: Uint8Array }>(
    'SELECT data FROM sd_records WHERE user_id = ? AND device_id = ? AND seq > ? ORDER BY seq LIMIT 256',
    userId, deviceId, afterSeq,
  );
  return rows.map(({ data }) => {
    const record = parseRecord(data);
    if (!record) throw new Error('Invalid stored SD record');
    return record;
  });
}
