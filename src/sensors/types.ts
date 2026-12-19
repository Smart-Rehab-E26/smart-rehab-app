import type { DataRecord } from '@/ble/protocol';

export type { DataRecord };

/**
 * Anything that delivers brace records: the real BLE brace, the simulator or the
 * capture replay. Records arrive in batches, as they do over BLE.
 */
export interface SensorSource {
  start(): void;
  stop(): void;
  subscribe(listener: (records: DataRecord[]) => void): () => void;
}
