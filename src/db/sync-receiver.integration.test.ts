import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { SQLiteDatabase } from 'expo-sqlite';

import { BraceCharacteristic, RECORD_SIZE } from '@/ble/constants';
import { bytesToBase64, hexToBytes } from '@/ble/encoding';
import { encodeTimeAnchor, parseLiveMessage, parseSyncChunk } from '@/ble/protocol';
import { transport } from '@/ble/transport';
import { captureLiveHex } from '@/sensors/knee-brace-capture';

import { deleteUserData, listSessions } from './repository';
import { migrateDatabase } from './schema';
import { readStoredRecords, SyncReceiver } from './sync-receiver';
import { openTestDatabase } from './test-database';

type Listener = (error: null, characteristic: { value: string }) => void;
const mockListeners = new Map<string, Listener>();
const mockCharacteristics = [BraceCharacteristic.live, BraceCharacteristic.sync];
jest.mock('expo-constants', () => ({ __esModule: true, default: {}, ExecutionEnvironment: { StoreClient: 'store' } }));
jest.mock('react-native-ble-plx', () => ({
  ConnectionPriority: { High: 1 },
  BleManager: class {
    async connectToDevice() { return { name: 'Test brace' }; }
    async requestMTUForDevice() { return { name: 'Test brace' }; }
    async requestConnectionPriorityForDevice() {}
    async discoverAllServicesAndCharacteristicsForDevice() {}
    async characteristicsForDevice() { return mockCharacteristics.map((uuid) => ({ uuid })); }
    monitorCharacteristicForDevice(_id: string, _service: string, uuid: string, listener: Listener) {
      mockListeners.set(uuid, listener);
      return { remove: () => mockListeners.delete(uuid) };
    }
    onDeviceDisconnected() { return { remove() {} }; }
    async cancelDeviceConnection() {}
  },
}));

// Original payloads from the Dec 16 Live capture, wrapped in synthetic Sync headers.
const samples = captureLiveHex.map((hex) => hexToBytes(hex).slice(2));
function packet(index: number, records: Uint8Array[]) {
  const bytes = new Uint8Array(4 + records.length * RECORD_SIZE);
  bytes.set([0x02, index & 255, index >> 8, records.length]);
  records.forEach((record, i) => bytes.set(record, 4 + i * RECORD_SIZE));
  return bytes;
}

describe('SD packet format', () => {
  it.each([1, 3, 18])('decodes %i records with a two-byte index', (count) => {
    const bytes = packet(513, samples.slice(0, count));
    expect(parseSyncChunk(bytes)).toEqual({
      index: 513,
      records: captureLiveHex.slice(0, count).flatMap((hex) => parseLiveMessage(hexToBytes(hex))),
    });
    expect(parseSyncChunk(bytes.slice(0, -1))).toBeNull();
    expect(parseSyncChunk(new Uint8Array([...bytes, 0]))).toBeNull();
  });

  it('rejects invalid counts, live packets, missing records and unsupported types', () => {
    const invalid = samples[0].slice();
    invalid[27] = 9;
    for (const bytes of [
      new Uint8Array(2), packet(0, []), packet(0, samples.slice(0, 19)),
      hexToBytes(captureLiveHex[0]), packet(0, [samples[0], samples[2]]), packet(0, [invalid]),
    ]) expect(parseSyncChunk(bytes)).toBeNull();
  });
});

describe('simulated SD reception', () => {
  let db: SQLiteDatabase;
  let receiver: SyncReceiver;
  const error = jest.fn();
  const read = () => readStoredRecords(db, 'patient', 'brace');

  beforeEach(async () => {
    error.mockClear();
    db = await openTestDatabase();
    await migrateDatabase(db);
    receiver = new SyncReceiver(db, 'patient', 'brace', error);
  });
  afterEach(async () => {
    await receiver.close();
    await db.closeAsync();
  });

  it('keeps live-only braces usable', async () => {
    mockCharacteristics.pop();
    try {
      await transport.connect('legacy', {
        onRecords: jest.fn(), onDisconnected: jest.fn(), onSync: jest.fn(), onSyncError: error,
      });
      expect([...mockListeners.keys()]).toEqual([BraceCharacteristic.live]);
      expect(error).not.toHaveBeenCalled();
    } finally {
      await transport.disconnect('legacy');
      mockCharacteristics.push(BraceCharacteristic.sync);
    }
  });

  it('routes BLE notifications to separate live and storage paths and removes subscriptions', async () => {
    const onRecords = jest.fn();
    await transport.connect('brace', {
      onRecords, onDisconnected: jest.fn(), onSync: (bytes) => receiver.receive(bytes), onSyncError: error,
    });
    const sync = mockListeners.get(BraceCharacteristic.sync)!;
    const value = bytesToBase64(packet(0, samples.slice(0, 18)));
    sync(null, { value });
    expect(onRecords).not.toHaveBeenCalled();
    mockListeners.get(BraceCharacteristic.live)!(null, { value: bytesToBase64(hexToBytes(captureLiveHex[0])) });
    expect(onRecords).toHaveBeenCalledTimes(1);
    await transport.disconnect('brace');
    expect(mockListeners.size).toBe(0);
    sync(null, { value: bytesToBase64(packet(1, [samples[18]])) });
    await receiver.close();
    expect(error).not.toHaveBeenCalled();
    expect(await read()).toHaveLength(18);
    expect(await listSessions(db, 'patient')).toEqual([]);
  });

  it('orders chunks by sequence, accepts retransmissions and fills a gap on reconnect', async () => {
    receiver.receive(packet(2, samples.slice(5, 8)));
    receiver.receive(packet(0, samples.slice(0, 3)));
    await receiver.close();
    receiver.receive(packet(1, samples.slice(3, 5)));
    expect((await read()).map((r) => r.seq)).toEqual([0, 1, 2, 5, 6, 7]);
    const next = new SyncReceiver(db, 'patient', 'brace', error);
    const bytes = packet(0, samples.slice(2, 7));
    next.receive(bytes);
    next.receive(bytes);
    bytes.fill(0);
    await next.close();
    expect(error).not.toHaveBeenCalled();
    expect(await read()).toEqual(captureLiveHex.slice(0, 8).flatMap((hex) => parseLiveMessage(hexToBytes(hex))));
  });

  it('keeps time anchors and exercise markers intact', async () => {
    const anchor = encodeTimeAnchor(1797421200000);
    const marker = samples[1].slice();
    marker[27] = 2;
    marker[8] = 7;
    marker[9] = 1;
    receiver.receive(packet(0, [anchor, marker, samples[2]]));
    await receiver.close();
    expect(await read()).toMatchObject([
      { type: 'anchor', realTimeMs: 1797421200000 },
      { type: 'marker', exerciseId: 7, action: 'start' },
      { type: 'data', seq: 2 },
    ]);
  });

  it('stops at a malformed packet and drains earlier writes', async () => {
    receiver.receive(packet(0, [samples[0]]));
    receiver.receive(packet(1, [samples[1]]).slice(0, -1));
    receiver.receive(packet(2, [samples[2]]));
    await receiver.close();
    expect(error).toHaveBeenCalledTimes(1);
    expect(await read()).toHaveLength(1);
  });

  it('rolls back a conflicting chunk without overwriting prior measurements', async () => {
    receiver.receive(packet(0, [samples[1]]));
    const conflict = samples[1].slice();
    conflict[8] ^= 1;
    receiver.receive(packet(1, [samples[0], conflict]));
    receiver.receive(packet(2, [samples[2]]));
    await receiver.close();
    expect(error).toHaveBeenCalledTimes(1);
    expect(await read()).toEqual(parseLiveMessage(hexToBytes(captureLiveHex[1])));
  });

  it('bounds the write queue during a burst', async () => {
    for (let i = 0; i < 65; i++) receiver.receive(packet(i, [samples[i]]));
    await receiver.close();
    expect(error).toHaveBeenCalledTimes(1);
    expect(await read()).toHaveLength(64);
  });

  it('persists 64 full chunks and pages through all 1,152 records', async () => {
    for (let i = 0; i < 64; i++) {
      const records = samples.slice(0, 18).map((sample, j) => {
        const copy = sample.slice();
        new DataView(copy.buffer).setUint32(0, i * 18 + j, true);
        return copy;
      });
      receiver.receive(packet(i, records));
    }
    await receiver.close();
    expect(error).not.toHaveBeenCalled();
    const sequences: number[] = [];
    for (let i = 0; i < 5; i++) {
      const page = await readStoredRecords(db, 'patient', 'brace', sequences.at(-1));
      sequences.push(...page.map((r) => r.seq));
    }
    expect(sequences).toEqual(Array.from({ length: 1152 }, (_, i) => i));
  });

  it('isolates users and devices and deletes only the selected user’s staged records', async () => {
    for (const [user, device] of [['patient', 'brace'], ['patient', 'other'], ['second', 'brace']]) {
      const session = new SyncReceiver(db, user, device, error);
      session.receive(packet(0, [samples[0]]));
      await session.close();
    }
    expect(await read()).toHaveLength(1);
    await deleteUserData(db, 'patient');
    expect(await read()).toEqual([]);
    expect(await readStoredRecords(db, 'patient', 'other')).toEqual([]);
    expect(await readStoredRecords(db, 'second', 'brace')).toHaveLength(1);
  });
});
