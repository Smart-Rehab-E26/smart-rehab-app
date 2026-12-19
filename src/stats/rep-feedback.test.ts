import { describe, expect, it } from '@jest/globals';

import { hexToBytes } from '@/ble/encoding';
import { parseLiveMessage, type DataRecord } from '@/ble/protocol';
import { findExercise } from '@/data/exercises';
import { captureLiveHex } from '@/sensors/knee-brace-capture';

import { repFeedback, setProgress, spokenCount } from './rep-feedback';
import { SessionTracker } from './session-tracker';

const exercise = findExercise('heel-slides')!;
const base = parseLiveMessage(hexToBytes(captureLiveHex[0]))[0] as DataRecord;
const sample = (tMs: number, potAngle: number, alert = false): DataRecord => ({
  ...base, tMs, potAngle,
  flags: { ...base.flags, pressure1Alert: alert, pressure2Alert: false, angleLimit: false },
});

describe('rep coaching', () => {
  it('keeps individual peaks and clears alerts between reps', () => {
    const tracker = new SessionTracker(exercise);
    tracker.push([sample(0, 81), sample(400, 91, true), sample(1000, 10)]);
    expect(repFeedback(exercise, tracker.lastRep!)).toEqual({ text: 'Knee moved inward', caution: true });
    tracker.push([sample(2000, 82), sample(3000, 15)]);
    expect(tracker.lastRep).toMatchObject({ number: 2, peakAngle: 82, alignmentAlert: false });
    expect(repFeedback(exercise, tracker.lastRep!).text).toBe('82° of 90° target');
    expect(tracker.current.maxFlexion).toBe(91);
    tracker.push([sample(4000, 90), sample(5000, 12)]);
    expect(repFeedback(exercise, tracker.lastRep!).caution).toBe(false);
  });

  it('never counts a fast bounce or overwrites the last valid rep', () => {
    const tracker = new SessionTracker(exercise);
    tracker.push([sample(0, 88), sample(900, 0), sample(1400, 81), sample(1500, 5)]);
    expect(tracker.lastRep).toMatchObject({ number: 1, peakAngle: 88 });
  });

  it('does not congratulate a bend with a limit alert', () => {
    expect(repFeedback(exercise, { number: 1, peakAngle: 90, alignmentAlert: false, angleAlert: true }).caution).toBe(true);
  });

  it('counts out loud within each set and announces boundaries once', () => {
    expect(spokenCount(exercise, 3)).toBe('3');
    expect(spokenCount(exercise, 10)).toBe('10. Set 1 complete.');
    expect(spokenCount(exercise, 11)).toBe('1');
    expect(spokenCount(exercise, 30)).toBe('10. Exercise complete.');
    expect(setProgress(exercise, 10)).toEqual({ set: 2, count: 0 });
    expect(setProgress(exercise, 30)).toEqual({ set: 3, count: 10 });
  });
});
