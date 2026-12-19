import { describe, expect, it } from '@jest/globals';

import { hexToBytes } from '@/ble/encoding';
import { parseLiveMessage, type DataRecord } from '@/ble/protocol';
import { findExercise } from '@/data/exercises';
import { captureLiveHex } from '@/sensors/knee-brace-capture';

import { formPercent, SessionTracker } from './session-tracker';

const capture = captureLiveHex.flatMap((hex) => parseLiveMessage(hexToBytes(hex))) as DataRecord[];
const heelSlides = findExercise('heel-slides')!;

describe('SessionTracker', () => {
  it('counts one rep per bend cycle in the real 1 Hz capture', () => {
    const tracker = new SessionTracker(heelSlides);
    tracker.push(capture.slice(0, 8));
    // 90 → 62 → 2 → 30 → 90 → 62 → 2 → 30: two complete bends.
    expect(tracker.current.reps).toBe(2);
    expect(tracker.current.cleanReps).toBe(2);
  });

  it('marks reps with an angle-limit flag as not clean', () => {
    const tracker = new SessionTracker(heelSlides);
    tracker.push(capture);
    const stats = tracker.current;
    expect(stats.angleLimitEvents).toBe(5);
    expect(stats.reps - stats.cleanReps).toBe(5);
    expect(stats.maxFlexion).toBeCloseTo(90.15);
    expect(stats.minAngle).toBeCloseTo(-7.13);
    expect(formPercent(stats)).toBeGreaterThan(80);
  });

  it('ignores bounces shorter than a real rep', () => {
    const tracker = new SessionTracker(heelSlides);
    const base = capture[0];
    tracker.push([
      { ...base, tMs: 0, potAngle: 85 },
      { ...base, tMs: 100, potAngle: 10 },
    ]);
    expect(tracker.current.reps).toBe(0);
  });

  it('counts valgus events once per episode', () => {
    const tracker = new SessionTracker(heelSlides);
    const base = capture[0];
    const alert = { ...base.flags, pressure1Alert: true };
    tracker.push([
      { ...base, flags: alert },
      { ...base, flags: alert },
      base,
      { ...base, flags: alert },
    ]);
    expect(tracker.current.valgusEvents).toBe(2);
  });
});
