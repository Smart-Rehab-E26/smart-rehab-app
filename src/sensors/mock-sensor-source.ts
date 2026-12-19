import type { Exercise } from '@/data/exercises';

import { BaseSensorSource } from './base-sensor-source';
import type { DataRecord } from './types';

const SAMPLE_RATE_HZ = 75;
const RECORDS_PER_MESSAGE = 2;
const MESSAGE_INTERVAL_MS = (1000 / SAMPLE_RATE_HZ) * RECORDS_PER_MESSAGE;

/** Synthetic movements only. The physical brace and replay use different sources. */
export class MockSensorSource extends BaseSensorSource {
  private timer: ReturnType<typeof setInterval> | null = null;
  private seq = 0;
  private bootTime = Date.now();

  private exercise?: Exercise;
  private firstSample = 0;
  private lastTick = 0;
  private fraction = 0;

  setExercise(exercise?: Exercise) {
    this.exercise = exercise;
    this.firstSample = this.seq;
  }

  start() {
    if (this.timer) return;
    this.lastTick = Date.now();
    this.timer = setInterval(() => this.tick(), MESSAGE_INTERVAL_MS);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private tick() {
    const records: DataRecord[] = [];
    // Account for timer jitter without synthesising a backlog after backgrounding.
    const now = Date.now();
    const elapsed = Math.min(120, Math.max(0, now - this.lastTick));
    this.lastTick = now;
    const due = this.fraction + elapsed * SAMPLE_RATE_HZ / 1000;
    this.fraction = due % 1;
    for (let i = 0; i < Math.floor(due); i++) records.push(this.sample());
    if (records.length) this.emit(records);
  }

  private sample(): DataRecord {
    const tMs = Math.round((this.seq * 1000) / SAMPLE_RATE_HZ);
    const t = (this.seq - this.firstSample) / SAMPLE_RATE_HZ;
    // One bend every ~4 seconds.
    const bend = (Math.sin(t * 1.5 - Math.PI / 2) + 1) / 2;
    const min = this.exercise?.id === 'seated-knee-bends' ? 54 : 0;
    const max = this.exercise?.goal === 'straight' ? 4 : this.exercise?.targetAngle ?? 90;
    const angle = min + bend * (max - min);
    const thigh = this.exercise?.rep.signal === 'thigh' ? 88 - 24 * bend : 88;
    const noise = () => Math.random() * 40;
    const valgus = bend > 0.85 && Math.floor((t * 1.5) / (2 * Math.PI)) % 6 === 3;
    return {
      type: 'data',
      seq: this.seq++,
      tMs: tMs + (this.bootTime % 100000),
      potAngle: round2(angle),
      imuAngle: round2(angle + (Math.random() - 0.5)),
      angularVelocity: Math.round(Math.cos(t * 1.5 - Math.PI / 2) * 0.75 * (max - min) * 10) / 10,
      pressure1: Math.round((valgus ? 2800 : 1000) + noise()),
      pressure2: Math.round(900 + noise()),
      emgQuad: Math.round(300 + bend * 1700 + noise()),
      emgHam: Math.round(260 + bend * 230 + noise()),
      thighTilt: round2(thigh),
      shankTilt: round2(thigh - angle),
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
