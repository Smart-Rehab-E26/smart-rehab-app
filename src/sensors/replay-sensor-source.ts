import { hexToBytes } from '@/ble/encoding';
import { parseLiveMessage, type DataRecord } from '@/ble/protocol';

import { BaseSensorSource } from './base-sensor-source';
import { captureLiveHex } from './knee-brace-capture';

const MESSAGE_INTERVAL_MS = 1000;

const capture: DataRecord[] = captureLiveHex
  .flatMap((hex) => parseLiveMessage(hexToBytes(hex)))
  .filter((r): r is DataRecord => r.type === 'data');

/** Replays the packets recorded from the real brace, in a loop, at the recorded 1 Hz. */
export class ReplaySensorSource extends BaseSensorSource {
  private timer: ReturnType<typeof setInterval> | null = null;
  private index = 0;
  private seq = 0;
  private tMs = 0;

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), MESSAGE_INTERVAL_MS);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private tick() {
    const record = capture[this.index];
    this.index = (this.index + 1) % capture.length;
    this.tMs += MESSAGE_INTERVAL_MS;
    // Keep seq and time increasing across loops so the replay looks like one continuous stream.
    this.emit([{ ...record, seq: this.seq++, tMs: this.tMs }]);
  }
}
