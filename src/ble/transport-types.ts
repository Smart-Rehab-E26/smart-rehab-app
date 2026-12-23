import type { BraceInfo, BraceRecord } from './protocol';

/** The device connected but does not offer the brace's live data. Retrying cannot help. */
export class NotABraceError extends Error {
  constructor() {
    super('This device is not a Smart Rehab brace (no live data characteristic).');
    this.name = 'NotABraceError';
  }
}

export type FoundDevice = { id: string; name: string; rssi: number | null };

export type BluetoothState = 'on' | 'off' | 'unauthorized' | 'unsupported';

export type ConnectHandlers = {
  onRecords: (records: BraceRecord[]) => void;
  onSync?: (bytes: Uint8Array) => void;
  onSyncError?: (message: string) => void;
  /** Called when the link drops without the app asking for it. */
  onDisconnected: () => void;
};

/** What the app needs from Bluetooth. The native implementation uses react-native-ble-plx. */
export interface BraceTransport {
  /** False on web and in Expo Go, where the BLE native module does not exist. */
  readonly available: boolean;
  requestPermissions(): Promise<boolean>;
  bluetoothState(): Promise<BluetoothState>;
  /** Scans for braces advertising the brace service. Returns a function that stops the scan. */
  scan(onDevice: (device: FoundDevice) => void, onError: (message: string) => void): () => void;
  connect(deviceId: string, handlers: ConnectHandlers): Promise<{ name: string; info: BraceInfo | null }>;
  disconnect(deviceId: string): Promise<void>;
}
