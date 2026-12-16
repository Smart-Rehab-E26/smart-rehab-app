import type { BraceTransport } from './transport-types';

/** Browsers have no BLE support in this app; the simulated brace is used instead. */
export const transport: BraceTransport = {
  available: false,
  requestPermissions: async () => false,
  bluetoothState: async () => 'unsupported',
  scan: (_onDevice, onError) => {
    onError('Bluetooth is not available in the browser.');
    return () => {};
  },
  connect: async () => {
    throw new Error('Bluetooth is not available in the browser.');
  },
  disconnect: async () => {},
};
