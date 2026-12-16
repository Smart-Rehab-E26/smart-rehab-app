export const BRACE_SERVICE_UUID = '19791d7b-1a9c-4a13-bad5-4e1926b7a05a';

export const BraceCharacteristic = {
  live: '5fdd89c0-1b85-40b4-871d-69ebd4aaff0f',
  sync: '7327e7b4-081d-424e-82ca-3c0f07ad3527',
  control: 'cddf7bdf-9e38-4f0a-916b-17b745ba77b5',
  status: 'e649e14c-3fff-4db1-aee7-88f81be02488',
  info: '4beae173-494b-4bed-baca-1f2076726ae8',
} as const;

export const RECORD_SIZE = 28;
export const LIVE_MESSAGE_HEADER = 0x01;
export const SUPPORTED_FORMAT_VERSION = 1;
export const PREFERRED_MTU = 517;
