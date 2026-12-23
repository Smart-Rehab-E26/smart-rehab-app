import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Exercise } from '@/data/exercises';
import { getSetting, setSetting } from '@/db/repository';
import { SyncReceiver } from '@/db/sync-receiver';
import { useUser } from '@/hooks/use-user';
import { MockSensorSource } from '@/sensors/mock-sensor-source';
import { ReplaySensorSource } from '@/sensors/replay-sensor-source';
import type { SensorSource } from '@/sensors/types';

import type { BraceInfo, DataRecord } from './protocol';
import { transport } from './transport';
import { NotABraceError, type FoundDevice } from './transport-types';

export type BraceKind = 'ble' | 'simulated' | 'replay';
export type BraceStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export type SavedBrace = { kind: BraceKind; id: string; name: string };

type BraceContextValue = {
  bluetoothAvailable: boolean;
  status: BraceStatus;
  brace: SavedBrace | null;
  info: BraceInfo | null;
  error: string | null;
  syncError: string | null;
  scanning: boolean;
  found: FoundDevice[];
  scan(): Promise<void>;
  stopScan(): void;
  connect(device: FoundDevice): Promise<void>;
  startSimulator(kind: 'simulated' | 'replay'): Promise<void>;
  disconnect(): Promise<void>;
  forget(): Promise<void>;
  /** Raw records as they arrive. */
  subscribe(listener: (records: DataRecord[]) => void, exercise?: Exercise): () => void;
};

const SETTING_KEY = 'brace.saved';
const RECONNECT_DELAYS_MS = [1000, 2000, 5000, 10000];

const SIMULATORS: Record<'simulated' | 'replay', { name: string; info: BraceInfo }> = {
  simulated: { name: 'Simulated brace', info: { firmware: 'sim', formatVersion: 1, recordSize: 28, sampleRateHz: 75 } },
  replay: { name: 'Recorded brace (replay)', info: { firmware: '1.0', formatVersion: 1, recordSize: 28, sampleRateHz: 1 } },
};

const BraceContext = createContext<BraceContextValue | null>(null);

export function BraceProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const { id: userId } = useUser();
  const receiver = useRef<SyncReceiver | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [status, setStatus] = useState<BraceStatus>('disconnected');
  const [brace, setBrace] = useState<SavedBrace | null>(null);
  const [info, setInfo] = useState<BraceInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [found, setFound] = useState<FoundDevice[]>([]);

  const listeners = useRef(new Set<(records: DataRecord[]) => void>());
  const stopScanRef = useRef<(() => void) | null>(null);
  const simulator = useRef<{ source: SensorSource; unsubscribe: () => void } | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wanted = useRef<SavedBrace | null>(null);
  const generation = useRef(0);

  const emit = useCallback((records: DataRecord[]) => {
    if (records.length === 0) return;
    listeners.current.forEach((listener) => {
      try {
        listener(records);
      } catch (e) {
        console.warn('Brace listener failed', e);
      }
    });
  }, []);

  const stopSimulator = useCallback(() => {
    simulator.current?.unsubscribe();
    simulator.current?.source.stop();
    simulator.current = null;
  }, []);

  const clearReconnect = useCallback(() => {
    if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    reconnectTimer.current = null;
  }, []);

  const open = useCallback(
    async (target: SavedBrace): Promise<void> => {
      clearReconnect();
      // Every open() gets a generation; callbacks from older attempts see a different one and stop.
      const gen = ++generation.current;
      const isCurrent = () => generation.current === gen;
      wanted.current = target;
      setBrace(target);
      setError(null);
      setSyncError(null);

      if (target.kind !== 'ble') {
        stopSimulator();
        const source = target.kind === 'replay' ? new ReplaySensorSource() : new MockSensorSource();
        simulator.current = { source, unsubscribe: source.subscribe(emit) };
        source.start();
        setInfo(SIMULATORS[target.kind].info);
        setStatus('connected');
        return;
      }

      const retry = (attempt: number) => {
        if (!isCurrent()) return;
        const delay = RECONNECT_DELAYS_MS[Math.min(attempt, RECONNECT_DELAYS_MS.length - 1)];
        setStatus('reconnecting');
        clearReconnect();
        reconnectTimer.current = setTimeout(() => void attemptConnect(attempt + 1), delay);
      };

      const attemptConnect = async (attempt: number): Promise<void> => {
        if (!isCurrent()) return;
        setStatus(attempt === 0 ? 'connecting' : 'reconnecting');
        const reportError = (message: string) => {
          if (isCurrent() && receiver.current === sync) setSyncError(message);
        };
        const sync = new SyncReceiver(db, userId, target.id, reportError);
        receiver.current = sync;
        try {
          const result = await transport.connect(target.id, {
            onRecords: (records) => {
              if (isCurrent()) emit(records.filter((r): r is DataRecord => r.type === 'data'));
            },
            onSync: (bytes) => {
              if (isCurrent()) sync.receive(bytes);
            },
            onSyncError: reportError,
            onDisconnected: () => {
              void sync.close().then(() => {
                if (receiver.current === sync) retry(0);
              });
            },
          });
          if (!isCurrent()) {
            // A newer attempt for the same brace owns the link now; only close links nobody wants.
            if (wanted.current?.id !== target.id) await transport.disconnect(target.id);
            return;
          }
          setInfo(result.info);
          setStatus('connected');
          setError(
            result.info && result.info.recordSize !== 28
              ? `Unsupported brace data format (record size ${result.info.recordSize}).`
              : null,
          );
        } catch (e) {
          void sync.close();
          if (!isCurrent()) return;
          setError(e instanceof Error ? e.message : 'Could not connect to the brace.');
          if (e instanceof NotABraceError) setStatus('disconnected');
          else retry(attempt);
        }
      };

      await attemptConnect(0);
    },
    [clearReconnect, db, emit, stopSimulator, userId],
  );

  // Reconnect to the brace used last time.
  useEffect(() => {
    let cancelled = false;
    void getSetting(db, SETTING_KEY).then((value) => {
      if (cancelled || !value) return;
      try {
        const saved = JSON.parse(value) as SavedBrace;
        if (saved.kind === 'ble' && !transport.available) return;
        void open(saved);
      } catch {
        // Ignore a corrupt setting; the user can pair again.
      }
    });
    return () => {
      cancelled = true;
    };
  }, [db, open]);

  useEffect(
    () => () => {
      generation.current++;
      void receiver.current?.close();
      clearReconnect();
      stopSimulator();
      stopScanRef.current?.();
      if (wanted.current?.kind === 'ble') void transport.disconnect(wanted.current.id);
    },
    [clearReconnect, stopSimulator, userId],
  );

  const stopScan = useCallback(() => {
    stopScanRef.current?.();
    stopScanRef.current = null;
    setScanning(false);
  }, []);

  const scan = useCallback(async () => {
    setError(null);
    setFound([]);
    if (!(await transport.requestPermissions())) {
      setError('Bluetooth permission was denied. Allow it in Settings to connect your brace.');
      return;
    }
    const state = await transport.bluetoothState();
    if (state !== 'on') {
      setError(
        state === 'off'
          ? 'Bluetooth is turned off. Turn it on and try again.'
          : state === 'unauthorized'
            ? 'Bluetooth permission was denied. Allow it in Settings to connect your brace.'
            : 'Bluetooth is not available on this device.',
      );
      return;
    }
    stopScanRef.current?.();
    setScanning(true);
    const stop = transport.scan(
      (device) => setFound((list) => (list.some((d) => d.id === device.id) ? list : [...list, device])),
      (message) => setError(message),
    );
    stopScanRef.current = stop;
    setTimeout(() => {
      if (stopScanRef.current === stop) setScanning(false);
    }, 10_000);
  }, []);

  const save = useCallback((value: SavedBrace | null) => setSetting(db, SETTING_KEY, value && JSON.stringify(value)), [db]);

  const disconnectCurrent = useCallback(async () => {
    clearReconnect();
    generation.current++;
    const current = wanted.current;
    wanted.current = null;
    stopSimulator();
    const pending = receiver.current?.close();
    receiver.current = null;
    await pending;
    setSyncError(null);
    if (current?.kind === 'ble') await transport.disconnect(current.id);
    setStatus('disconnected');
    setInfo(null);
  }, [clearReconnect, stopSimulator]);

  const connect = useCallback(
    async (device: FoundDevice) => {
      stopScan();
      await disconnectCurrent();
      const target: SavedBrace = { kind: 'ble', id: device.id, name: device.name };
      await save(target);
      await open(target);
    },
    [disconnectCurrent, open, save, stopScan],
  );

  const startSimulator = useCallback(
    async (kind: 'simulated' | 'replay') => {
      await disconnectCurrent();
      const target: SavedBrace = { kind, id: kind, name: SIMULATORS[kind].name };
      await save(target);
      await open(target);
    },
    [disconnectCurrent, open, save],
  );

  const forget = useCallback(async () => {
    await disconnectCurrent();
    setBrace(null);
    setError(null);
    await save(null);
  }, [disconnectCurrent, save]);

  const subscribe = useCallback((listener: (records: DataRecord[]) => void, exercise?: Exercise) => {
    const source = simulator.current?.source;
    if (exercise && source instanceof MockSensorSource) source.setExercise(exercise);
    listeners.current.add(listener);
    return () => {
      if (exercise && source instanceof MockSensorSource) source.setExercise();
      listeners.current.delete(listener);
    };
  }, []);

  const value = useMemo<BraceContextValue>(
    () => ({
      bluetoothAvailable: transport.available,
      status,
      brace,
      info,
      error,
      syncError,
      scanning,
      found,
      scan,
      stopScan,
      connect,
      startSimulator,
      disconnect: disconnectCurrent,
      forget,
      subscribe,
    }),
    [status, brace, info, error, syncError, scanning, found, scan, stopScan, connect, startSimulator, disconnectCurrent, forget, subscribe],
  );

  return <BraceContext.Provider value={value}>{children}</BraceContext.Provider>;
}

export function useBrace() {
  const value = useContext(BraceContext);
  if (!value) throw new Error('useBrace must be used inside BraceProvider');
  return value;
}

/**
 * Latest record for display, re-rendering at most every `intervalMs`
 * (25 fps by default) no matter how fast the brace sends.
 */
export function useLatestRecord(intervalMs = 40) {
  const { subscribe } = useBrace();
  const [record, setRecord] = useState<DataRecord | null>(null);
  useEffect(() => {
    let latest: DataRecord | null = null;
    let dirty = false;
    const unsubscribe = subscribe((records) => {
      latest = records[records.length - 1];
      dirty = true;
    });
    const timer = setInterval(() => {
      if (!dirty) return;
      dirty = false;
      setRecord(latest);
    }, intervalMs);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, [subscribe, intervalMs]);
  return record;
}
