import { describe, expect, it } from '@jest/globals';

import { exercises, findExercise } from '@/data/exercises';

import { currentStreak, evaluateAttempt, longestStreak, newlyUnlocked, nextUnlock, totalPoints } from './gamification';

const heelSlides = findExercise('heel-slides')!;
const quadSets = findExercise('quad-sets')!;

describe('evaluateAttempt', () => {
  it('awards points when every rep is done at the target angle', () => {
    expect(evaluateAttempt({ reps: 30, cleanReps: 28, maxFlexion: 88, valgusEvents: 0 }, heelSlides)).toEqual({
      success: true,
      points: 10,
      reasons: [],
    });
  });

  it('explains every reason an attempt failed', () => {
    const result = evaluateAttempt({ reps: 6, cleanReps: 2, maxFlexion: 72, valgusEvents: 3 }, heelSlides);
    expect(result.success).toBe(false);
    expect(result.points).toBe(0);
    expect(result.reasons).toEqual(['6 of 30 reps', 'Reached 72° of 90°', 'Knee caved in 3 times']);
  });

  it('accepts a bend within 5° of the target and rejects one just outside', () => {
    const done = { reps: 30, cleanReps: 30, valgusEvents: 0 };
    expect(evaluateAttempt({ ...done, maxFlexion: 85 }, heelSlides).success).toBe(true);
    expect(evaluateAttempt({ ...done, maxFlexion: 84.4 }, heelSlides).reasons).toEqual(['Reached 84° of 90°']);
  });

  it('fails straight-leg exercises when the knee bends', () => {
    const result = evaluateAttempt({ reps: 36, cleanReps: 36, maxFlexion: 40, valgusEvents: 0 }, quadSets);
    expect(result.reasons).toEqual(['Knee bent to 40°, keep it straight']);
  });
});

const day = (offset: number, hour = 10) => new Date(2026, 11, 16 + offset, hour).getTime();
const now = new Date(2026, 11, 16, 20);

describe('streaks', () => {
  it('counts consecutive successful days including today', () => {
    const sessions = [day(0), day(-1), day(-2), day(-4)].map((startedAt) => ({ startedAt, success: true, points: 10 }));
    expect(currentStreak(sessions, now)).toEqual({ days: 3, doneToday: true });
  });

  it('keeps yesterday’s streak alive until today is over', () => {
    const sessions = [day(-1), day(-2)].map((startedAt) => ({ startedAt, success: true, points: 10 }));
    expect(currentStreak(sessions, now)).toEqual({ days: 2, doneToday: false });
  });

  it('ignores failed attempts and resets after a missed day', () => {
    const sessions = [
      { startedAt: day(0), success: false, points: 0 },
      { startedAt: day(-2), success: true, points: 10 },
    ];
    expect(currentStreak(sessions, now)).toEqual({ days: 0, doneToday: false });
  });

  it('finds the longest streak across month boundaries', () => {
    const sessions = [day(-16), day(-15), day(-14), day(-13), day(0)].map((startedAt) => ({
      startedAt,
      success: true,
      points: 10,
    }));
    expect(longestStreak(sessions)).toBe(4);
  });
});

describe('unlocks', () => {
  it('unlocks a new exercise every 50 points', () => {
    expect(totalPoints([{ points: 10 }, { points: 0 }, { points: 10 }])).toBe(20);
    expect(nextUnlock(exercises, 30)).toEqual({ exercise: findExercise('straight-leg-raise'), pointsNeeded: 20 });
    expect(newlyUnlocked(exercises, 40, 50).map((e) => e.id)).toEqual(['straight-leg-raise']);
    expect(newlyUnlocked(exercises, 50, 60)).toEqual([]);
    expect(nextUnlock(exercises, 1000)).toBeNull();
  });
});
