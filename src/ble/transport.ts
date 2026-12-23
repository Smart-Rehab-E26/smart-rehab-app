import Constants, { ExecutionEnvironment } from 'expo-constants';
import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager, ConnectionPriority, State, type Subscription } from 'react-native-ble-plx';

import { BRACE_SERVICE_UUID, BraceCharacteristic, PREFERRED_MTU, RECORD_SIZE, SUPPORTED_FORMAT_VERSION } from './constants';
import { base64ToBytes } from './encoding';
import { parseInfo, parseLiveMessage } from './protocol';
import {
  NotABraceError,
  type BluetoothState,
  type BraceTransport,
  type ConnectHandlers,
  type FoundDevice,
} from './transport-types';

const SCAN_TIMEOUT_MS = 10_000;

let manager: BleManager | null = null;
let managerFailed = false;

/** Created lazily: constructing it throws in Expo Go, where the native module is missing. */
function getManager(): BleManager | null {
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return null;
  if (manager || managerFailed) return manager;
  try {
    manager = new BleManager();
  } catch (error) {
    managerFailed = true;
    console.warn('Bluetooth is not available in this build', error);
  }
  return manager;
}

const subscriptions = new Map<string, Subscription[]>();
const manualDisconnects = new Set<string>();

function dropSubscriptions(deviceId: string) {
  const active = subscriptions.get(deviceId);
  subscriptions.delete(deviceId);
  active?.forEach((s) => s.remove());
}

async function requestPermissions() {
  if (Platform.OS !== 'android') return true;
  const P = PermissionsAndroid.PERMISSIONS;
  const wanted =
    Number(Platform.Version) >= 31 ? [P.BLUETOOTH_SCAN, P.BLUETOOTH_CONNECT] : [P.ACCESS_FINE_LOCATION];
  const result = await PermissionsAndroid.requestMultiple(wanted);
  return wanted.every((p) => result[p] === PermissionsAndroid.RESULTS.GRANTED);
}

async function bluetoothState(): Promise<BluetoothState> {
  const ble = getManager();
  if (!ble) return 'unsupported';
  let state = await ble.state();
  // The state is Unknown for a moment right after the manager is created.
  for (let i = 0; i < 10 && (state === State.Unknown || state === State.Resetting); i++) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    state = await ble.state();
  }
  if (state === State.PoweredOn) return 'on';
  if (state === State.Unauthorized) return 'unauthorized';
  if (state === State.Unsupported) return 'unsupported';
  return 'off';
}

function scan(onDevice: (device: FoundDevice) => void, onError: (message: string) => void) {
  const ble = getManager();
  if (!ble) {
    onError('Bluetooth is not available in this build. Use a development build instead of Expo Go.');
    return () => {};
  }
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    void ble.stopDeviceScan();
  };
  const timer = setTimeout(stop, SCAN_TIMEOUT_MS);
  void ble.startDeviceScan([BRACE_SERVICE_UUID], { allowDuplicates: false }, (error, device) => {
    if (error) {
      onError(error.message);
      stop();
      return;
    }
    if (device) onDevice({ id: device.id, name: device.localName ?? device.name ?? 'Smart brace', rssi: device.rssi });
  });
  return stop;
}

async function connect(deviceId: string, { onRecords, onDisconnected, onSync, onSyncError }: ConnectHandlers) {
  const ble = getManager();
  if (!ble) throw new Error('Bluetooth is not available in this build.');
  manualDisconnects.delete(deviceId);
  dropSubscriptions(deviceId);

  let device = await ble.connectToDevice(deviceId, { timeout: 10_000 });
  try {
    if (Platform.OS === 'android') {
      // A live message is 86 bytes, more than the default 20-byte payload. iOS negotiates this itself.
      device = await ble.requestMTUForDevice(deviceId, PREFERRED_MTU).catch(() => device);
      await ble.requestConnectionPriorityForDevice(deviceId, ConnectionPriority.High).catch(() => undefined);
    }
    await ble.discoverAllServicesAndCharacteristicsForDevice(deviceId);

    const characteristics = await ble
      .characteristicsForDevice(deviceId, BRACE_SERVICE_UUID)
      .catch(() => [] as { uuid: string }[]);
    const has = (uuid: string) => characteristics.some((c) => c.uuid.toLowerCase() === uuid);
    if (!has(BraceCharacteristic.live)) {
      throw new NotABraceError();
    }

    let info = null;
    if (has(BraceCharacteristic.info)) {
      const value = await ble
        .readCharacteristicForDevice(deviceId, BRACE_SERVICE_UUID, BraceCharacteristic.info)
        .catch(() => null);
      if (value?.value) info = parseInfo(base64ToBytes(value.value));
    }

    const subs: Subscription[] = [];
    subscriptions.set(deviceId, subs);
    subs.push(
      ble.monitorCharacteristicForDevice(deviceId, BRACE_SERVICE_UUID, BraceCharacteristic.live, (error, c) => {
        if (error || !c?.value) return;
        try {
          onRecords(parseLiveMessage(base64ToBytes(c.value)));
        } catch (e) {
          console.warn('Bad live packet', e);
        }
      }),
    );
    // Older braces can still provide live measurements without Sync.
    if (onSync && has(BraceCharacteristic.sync)) {
      if (info && (info.recordSize !== RECORD_SIZE || info.formatVersion !== SUPPORTED_FORMAT_VERSION)) {
        onSyncError?.('Unsupported SD card record format.');
      } else {
        try {
          subs.push(
            ble.monitorCharacteristicForDevice(deviceId, BRACE_SERVICE_UUID, BraceCharacteristic.sync, (error, c) => {
              if (subscriptions.get(deviceId) !== subs) return;
              if (error || !c?.value) {
                onSyncError?.('Could not receive stored measurements.');
                return;
              }
              onSync(base64ToBytes(c.value));
            }),
          );
        } catch {
          onSyncError?.('Could not listen for stored measurements.');
        }
      }
    }
    subs.push(
      ble.onDeviceDisconnected(deviceId, () => {
        if (subscriptions.get(deviceId) !== subs) return;
        dropSubscriptions(deviceId);
        if (!manualDisconnects.delete(deviceId)) onDisconnected();
      }),
    );
    return { name: device.localName ?? device.name ?? 'Smart brace', info };
  } catch (error) {
    // Close the half-open link, otherwise Android refuses every reconnect with "already connected".
    dropSubscriptions(deviceId);
    await ble.cancelDeviceConnection(deviceId).catch(() => undefined);
    throw error;
  }
}

async function disconnect(deviceId: string) {
  const ble = getManager();
  if (!ble) return;
  manualDisconnects.add(deviceId);
  dropSubscriptions(deviceId);
  await ble.cancelDeviceConnection(deviceId).catch(() => undefined);
}

export const transport: BraceTransport = {
  get available() {
    return getManager() !== null;
  },
  requestPermissions,
  bluetoothState,
  scan,
  connect,
  disconnect,
};
