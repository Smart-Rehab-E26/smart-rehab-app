import type { DataRecord, SensorSource } from './types';

type Listener = (records: DataRecord[]) => void;

/** Shared listener bookkeeping for the sources below. */
export abstract class BaseSensorSource implements SensorSource {
  private listeners = new Set<Listener>();

  abstract start(): void;
  abstract stop(): void;

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  protected emit(records: DataRecord[]) {
    if (records.length === 0) return;
    this.listeners.forEach((listener) => {
      try {
        listener(records);
      } catch (error) {
        console.warn('Sensor listener failed', error);
      }
    });
  }
}
