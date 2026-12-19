import { describe, expect, it } from '@jest/globals';

import { exercises, findExercise } from '@/data/exercises';

import { point, pose, repProgress } from './pose';

describe('movement illustrations', () => {
  it.each(exercises)('keeps $name finite through its full range', (exercise) => {
    for (let frame = 0; frame <= 20; frame++) {
      const { x, y, lean, front, back, shoulder, head, elbow, hand } = pose(exercise, frame / 20);
      const joints = [front.hip, front.knee, front.ankle, back.hip, back.knee, back.ankle, shoulder, head, elbow, hand];
      expect([x, y, lean, front.foot, back.foot, ...joints.flat()].every(Number.isFinite)).toBe(true);
    }
  });

  it('pauses at both ends of a repetition', () => {
    expect([0, 0.43, 0.5, 0.93, 1].map(repProgress)).toEqual([0, 1, 1, 0, 0]);
    expect(repProgress(0.215)).toBeCloseTo(0.5);
    expect(repProgress(0.715)).toBeCloseTo(0.5);
  });

  it('keeps the hand on the chair and the supporting foot planted throughout balance practice', () => {
    const exercise = findExercise('single-leg-stand')!;
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const { hand, front, y } = pose(exercise, t);
      expect(Math.abs(hand[0] - 35)).toBeLessThan(3);
      expect(Math.abs(hand[1] + 4)).toBeLessThan(1);
      expect(y + front.ankle[1] + 8.1).toBeCloseTo(190);
    }
  });

  it.each(['heel-slides', 'mini-squats', 'seated-knee-bends'])('uses the brace bend for %s', (id) => {
    const exercise = findExercise(id)!;
    for (const reading of [0, 25, 45, 80, 100, 120]) {
      const { front } = pose(exercise, 0.4, reading);
      expect(front.shin - front.thigh).toBeCloseTo(reading);
    }
  });

  it.each(['heel-slides', 'mini-squats', 'seated-knee-bends'])('keeps the %s ankle level', (id) => {
    const heights = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const { y, scale, front } = pose(findExercise(id)!, t);
      return y + scale * (point(front.thigh)[1] + point(front.shin)[1]);
    });
    for (const h of heights) expect(h).toBeCloseTo(heights[0]);
  });
});
