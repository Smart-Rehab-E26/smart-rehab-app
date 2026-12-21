import { describe, expect, it } from '@jest/globals';

import { base64ToBytes, bytesToBase64, hexToBytes } from '@/ble/encoding';
import {
  decodeRecords,
  encodeRecords,
  encodeTimeAnchor,
  parseFlags,
  parseInfo,
  parseLiveMessage,
  parseRecord,
  type DataRecord,
} from '@/ble/protocol';
import { captureInfoHex, captureLiveHex } from '@/sensors/knee-brace-capture';

describe('parseLiveMessage', () => {
  it('decodes the first captured packet', () => {
    const [record] = parseLiveMessage(hexToBytes(captureLiveHex[0])) as DataRecord[];
    expect(record).toEqual({
      type: 'data',
      seq: 0,
      tMs: 311572,
      potAngle: 89.87,
      imuAngle: 89.84,
      angularVelocity: 0,
      pressure1: 982,
      pressure2: 893,
      emgQuad: 342,
      emgHam: 384,
      thighTilt: 88.14,
      shankTilt: -1.87,
      flags: { angleLimit: false, pressure1Alert: false, pressure2Alert: false, imu1Ok: true, imu2Ok: true, potOk: true },
    });
  });

  it('decodes negative velocity and the angle-limit flag', () => {
    const records = captureLiveHex.flatMap((hex) => parseLiveMessage(hexToBytes(hex))) as DataRecord[];
    expect(records).toHaveLength(captureLiveHex.length);
    expect(records[1].angularVelocity).toBe(-28.1);
    const limited = records.filter((r) => r.flags.angleLimit);
    expect(limited.length).toBe(5);
    expect(limited.every((r) => r.potAngle < 0)).toBe(true);
  });

  it('handles several records per message', () => {
    const one = hexToBytes(captureLiveHex[0]).slice(2);
    const two = hexToBytes(captureLiveHex[1]).slice(2);
    const message = new Uint8Array([0x01, 2, ...one, ...two]);
    expect(parseLiveMessage(message).map((r) => r.seq)).toEqual([0, 1]);
  });

  it('ignores malformed messages instead of throwing', () => {
    expect(parseLiveMessage(new Uint8Array([]))).toEqual([]);
    expect(parseLiveMessage(new Uint8Array([0x02, 1]))).toEqual([]);
    expect(parseLiveMessage(new Uint8Array([0x01, 3, 0, 0]))).toEqual([]);
  });
});

describe('parseFlags', () => {
  it('decodes the pressure (valgus) alerts and sensor health bits independently', () => {
    expect(parseFlags(0b000110)).toEqual({
      angleLimit: false,
      pressure1Alert: true,
      pressure2Alert: true,
      imu1Ok: false,
      imu2Ok: false,
      potOk: false,
    });
    expect(Object.values(parseFlags(0x3f)).every(Boolean)).toBe(true);
    expect(Object.values(parseFlags(0)).some(Boolean)).toBe(false);
  });
});

describe('parseRecord', () => {
  it('decodes exercise start and stop markers', () => {
    const marker = new Uint8Array(28);
    marker.set([3, 2], 8);
    marker[27] = 2;
    expect(parseRecord(marker)).toEqual({ type: 'marker', seq: 0, tMs: 0, exerciseId: 3, action: 'stop' });
  });

  it('returns null for unknown record types and truncated buffers', () => {
    const unknown = new Uint8Array(28);
    unknown[27] = 9;
    expect(parseRecord(unknown)).toBeNull();
    expect(parseRecord(new Uint8Array(27))).toBeNull();
    expect(parseInfo(new Uint8Array(5))).toBeNull();
  });
});

describe('time anchor', () => {
  it('round-trips a real timestamp', () => {
    const now = 1797432000123;
    expect(parseRecord(encodeTimeAnchor(now))).toEqual({ type: 'anchor', seq: 0, tMs: 0, realTimeMs: now });
  });
});

describe('encodeRecords', () => {
  it('reproduces the exact bytes the brace sent', () => {
    const packets = captureLiveHex.map(hexToBytes);
    const records = packets.flatMap((p) => parseLiveMessage(p)) as DataRecord[];
    const stored = encodeRecords(records);
    expect(Array.from(stored.subarray(0, 28))).toEqual(Array.from(packets[0].subarray(2)));
    expect(decodeRecords(stored)).toEqual(records);
  });
});

describe('parseInfo', () => {
  it('decodes the captured info value', () => {
    expect(parseInfo(hexToBytes(captureInfoHex))).toEqual({
      firmware: '1.0',
      formatVersion: 1,
      recordSize: 28,
      sampleRateHz: 75,
    });
  });
});

describe('base64', () => {
  it('round-trips bytes of every padding length', () => {
    for (const bytes of [[], [1], [1, 2], [1, 2, 3], [255, 0, 128, 7]]) {
      const input = new Uint8Array(bytes);
      expect(Array.from(base64ToBytes(bytesToBase64(input)))).toEqual(bytes);
    }
    expect(bytesToBase64(new Uint8Array([1, 2, 3, 4]))).toBe('AQIDBA==');
  });
});
