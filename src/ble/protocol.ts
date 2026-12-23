import { LIVE_MESSAGE_HEADER, RECORD_SIZE } from './constants';

export type BraceFlags = {
  angleLimit: boolean;
  pressure1Alert: boolean;
  pressure2Alert: boolean;
  imu1Ok: boolean;
  imu2Ok: boolean;
  potOk: boolean;
};

/** One 75 Hz sample from the brace (record type 0). */
export type DataRecord = {
  type: 'data';
  seq: number;
  /** Milliseconds since the brace booted. */
  tMs: number;
  /** Knee flexion from the potentiometer, degrees (0 = straight). */
  potAngle: number;
  /** Knee flexion from the two IMUs, degrees. */
  imuAngle: number;
  /** Degrees per second. */
  angularVelocity: number;
  /** Raw 0–4095. */
  pressure1: number;
  pressure2: number;
  /** Raw 0–4095. */
  emgQuad: number;
  emgHam: number;
  /** Degrees. */
  thighTilt: number;
  shankTilt: number;
  flags: BraceFlags;
};

export type TimeAnchorRecord = { type: 'anchor'; seq: number; tMs: number; realTimeMs: number };

export type MarkerRecord = {
  type: 'marker';
  seq: number;
  tMs: number;
  exerciseId: number;
  action: 'start' | 'stop';
};

export type BraceRecord = DataRecord | TimeAnchorRecord | MarkerRecord;

export type BraceInfo = {
  firmware: string;
  formatVersion: number;
  recordSize: number;
  sampleRateHz: number;
};

export function parseFlags(byte: number): BraceFlags {
  return {
    angleLimit: (byte & 0x01) !== 0,
    pressure1Alert: (byte & 0x02) !== 0,
    pressure2Alert: (byte & 0x04) !== 0,
    imu1Ok: (byte & 0x08) !== 0,
    imu2Ok: (byte & 0x10) !== 0,
    potOk: (byte & 0x20) !== 0,
  };
}

/** Decodes one 28-byte little-endian record starting at `offset`. Returns null for unknown record types. */
export function parseRecord(bytes: Uint8Array, offset = 0): BraceRecord | null {
  if (bytes.length - offset < RECORD_SIZE) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset + offset, RECORD_SIZE);
  const seq = v.getUint32(0, true);
  const tMs = v.getUint32(4, true);
  const type = v.getUint8(27);

  if (type === 0) {
    return {
      type: 'data',
      seq,
      tMs,
      potAngle: v.getInt16(8, true) / 100,
      imuAngle: v.getInt16(10, true) / 100,
      angularVelocity: v.getInt16(12, true) / 10,
      pressure1: v.getUint16(14, true),
      pressure2: v.getUint16(16, true),
      emgQuad: v.getUint16(18, true),
      emgHam: v.getUint16(20, true),
      thighTilt: v.getInt16(22, true) / 100,
      shankTilt: v.getInt16(24, true) / 100,
      flags: parseFlags(v.getUint8(26)),
    };
  }
  if (type === 1) {
    const realTimeMs = v.getUint32(8, true) + v.getUint32(12, true) * 2 ** 32;
    return { type: 'anchor', seq, tMs, realTimeMs };
  }
  if (type === 2 && (v.getUint8(9) === 1 || v.getUint8(9) === 2)) {
    return {
      type: 'marker',
      seq,
      tMs,
      exerciseId: v.getUint8(8),
      action: v.getUint8(9) === 2 ? 'stop' : 'start',
    };
  }
  return null;
}

/** SD card chunk: [0x02][index u16 LE][count u8][count × 28-byte records]. */
export function parseSyncChunk(bytes: Uint8Array) {
  if (bytes.length < 4 || bytes[0] !== 0x02) return null;
  const count = bytes[3];
  if (count < 1 || count > 18 || bytes.length !== 4 + count * RECORD_SIZE) return null;

  const records: BraceRecord[] = [];
  for (let i = 0; i < count; i++) {
    const record = parseRecord(bytes, 4 + i * RECORD_SIZE);
    if (!record || (i > 0 && record.seq !== records[i - 1].seq + 1)) return null;
    records.push(record);
  }
  return { index: bytes[1] | (bytes[2] << 8), records };
}

/**
 * Live notification: [0x01][count][count × 28-byte records].
 * Malformed messages yield an empty list instead of throwing, so a bad packet never ends a session.
 */
export function parseLiveMessage(bytes: Uint8Array): BraceRecord[] {
  if (bytes.length < 2 || bytes[0] !== LIVE_MESSAGE_HEADER) return [];
  const count = Math.min(bytes[1], Math.floor((bytes.length - 2) / RECORD_SIZE));
  const records: BraceRecord[] = [];
  for (let i = 0; i < count; i++) {
    const record = parseRecord(bytes, 2 + i * RECORD_SIZE);
    if (record) records.push(record);
  }
  return records;
}

/**
 * Info characteristic. Layout inferred from the brace capture (`01 00 01 1C 4B 00 …`):
 * firmware major, minor, format version, record size, sample rate (u16).
 */
export function parseInfo(bytes: Uint8Array): BraceInfo | null {
  if (bytes.length < 6) return null;
  return {
    firmware: `${bytes[0]}.${bytes[1]}`,
    formatVersion: bytes[2],
    recordSize: bytes[3],
    sampleRateHz: bytes[4] | (bytes[5] << 8),
  };
}

/** Inverse of `parseRecord` for data records, used to store samples in the wire format. */
export function encodeRecord(record: DataRecord, target = new Uint8Array(RECORD_SIZE), offset = 0): Uint8Array {
  const v = new DataView(target.buffer, target.byteOffset + offset, RECORD_SIZE);
  const f = record.flags;
  v.setUint32(0, record.seq, true);
  v.setUint32(4, record.tMs, true);
  v.setInt16(8, Math.round(record.potAngle * 100), true);
  v.setInt16(10, Math.round(record.imuAngle * 100), true);
  v.setInt16(12, Math.round(record.angularVelocity * 10), true);
  v.setUint16(14, record.pressure1, true);
  v.setUint16(16, record.pressure2, true);
  v.setUint16(18, record.emgQuad, true);
  v.setUint16(20, record.emgHam, true);
  v.setInt16(22, Math.round(record.thighTilt * 100), true);
  v.setInt16(24, Math.round(record.shankTilt * 100), true);
  v.setUint8(
    26,
    (f.angleLimit ? 0x01 : 0) |
      (f.pressure1Alert ? 0x02 : 0) |
      (f.pressure2Alert ? 0x04 : 0) |
      (f.imu1Ok ? 0x08 : 0) |
      (f.imu2Ok ? 0x10 : 0) |
      (f.potOk ? 0x20 : 0),
  );
  v.setUint8(27, 0);
  return target;
}

/** Packs records back to back, 28 bytes each. */
export function encodeRecords(records: DataRecord[]): Uint8Array {
  const out = new Uint8Array(records.length * RECORD_SIZE);
  records.forEach((r, i) => encodeRecord(r, out, i * RECORD_SIZE));
  return out;
}

export function decodeRecords(bytes: Uint8Array): DataRecord[] {
  const out: DataRecord[] = [];
  for (let o = 0; o + RECORD_SIZE <= bytes.length; o += RECORD_SIZE) {
    const r = parseRecord(bytes, o);
    if (r?.type === 'data') out.push(r);
  }
  return out;
}

/** A record the app writes to the brace so it can turn `tMs` into real dates. */
export function encodeTimeAnchor(realTimeMs: number): Uint8Array {
  const bytes = new Uint8Array(RECORD_SIZE);
  const v = new DataView(bytes.buffer);
  v.setUint32(8, realTimeMs % 2 ** 32, true);
  v.setUint32(12, Math.floor(realTimeMs / 2 ** 32), true);
  v.setUint8(27, 1);
  return bytes;
}
