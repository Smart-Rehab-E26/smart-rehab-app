import { BaseSensorSource } from './base-sensor-source';
import type { DataRecord } from './types';

const SAMPLE_RATE_HZ = 75;
const RECORDS_PER_MESSAGE = 3;
const MESSAGE_INTERVAL_MS = (1000 / SAMPLE_RATE_HZ) * RECORDS_PER_MESSAGE;

/** Simulated brace at the final firmware rate: slow knee bends between 0° and 90°. */
export class MockSensorSource extends BaseSensorSource {
  private timer: ReturnType<typeof setInterval> | null = null;
  private seq = 0;
  private bootTime = Date.now();

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), MESSAGE_INTERVAL_MS);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private tick() {
    const records: DataRecord[] = [];
    for (let i = 0; i < RECORDS_PER_MESSAGE; i++) records.push(this.sample());
    this.emit(records);
  }

  private sample(): DataRecord {
    const tMs = Math.round((this.seq * 1000) / SAMPLE_RATE_HZ);
    const t = tMs / 1000;
    // One bend every ~4 seconds.
    const bend = (Math.sin(t * 1.5 - Math.PI / 2) + 1) / 2;
    const angle = bend * 90;
    const noise = () => Math.random() * 40;
    const valgus = bend > 0.85 && Math.sin(t * 0.2) > 0.8;
    return {
      type: 'data',
      seq: this.seq++,
      tMs: tMs + (this.bootTime % 100000),
      potAngle: round2(angle),
      imuAngle: round2(angle + (Math.random() - 0.5)),
      angularVelocity: Math.round(Math.cos(t * 1.5 - Math.PI / 2) * 67.5 * 10) / 10,
      pressure1: Math.round((valgus ? 2800 : 1000) + noise()),
      pressure2: Math.round(900 + noise()),
      emgQuad: Math.round(300 + (1 - bend) * 1700 + noise()),
      emgHam: Math.round(260 + bend * 230 + noise()),
      thighTilt: 88,
      shankTilt: round2(88 - angle),
      flags: {
        angleLimit: false,
        pressure1Alert: valgus,
        pressure2Alert: false,
        imu1Ok: true,
        imu2Ok: true,
        potOk: true,
      },
    };
  }
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}
