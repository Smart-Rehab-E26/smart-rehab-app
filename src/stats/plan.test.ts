import { describe, expect, it, jest } from '@jest/globals';

import { exercises } from '@/data/exercises';
import { MockSensorSource } from '@/sensors/mock-sensor-source';

import { currentStreak, evaluateAttempt, planDays } from './gamification';
import { SessionTracker } from './session-tracker';

describe('daily plans', () => {
  const plan = [{ id: 'mini-squats' }, { id: 'seated-knee-bends' }];
  const now = new Date(2026, 11, 19, 10);
  const session = (exerciseId: string, offset = 0, success = true) => ({
    exerciseId, startedAt: new Date(2026, 11, 19 + offset, 9).getTime(), points: success ? 10 : 0, success,
  });

  it('does not substitute repeats or other exercises for a missing movement', () => {
    const list = [session(plan[0].id), session(plan[0].id), session('heel-slides'), session(plan[1].id, 0, false)];
    expect(planDays(list, plan)).toHaveLength(0);
  });

  it('counts completed plans once per local day, regardless of optional pain entries', () => {
    const sessions = [-1, 0].flatMap((offset) => plan.map((item) => ({ ...session(item.id, offset), painScore: 10 })));
    const days = planDays([...sessions, ...sessions], plan);
    expect(days).toHaveLength(2);
    expect(currentStreak(days, now)).toEqual({ days: 2, doneToday: true });
  });

  it.each(exercises)('can complete $name with the simulator', (exercise) => {
    jest.useFakeTimers();
    const source = new MockSensorSource();
    try {
      source.setExercise(exercise);
      const tracker = new SessionTracker(exercise);
      source.subscribe((records) => tracker.push(records));
      source.start();
      jest.advanceTimersByTime(Math.ceil(exercise.sets * exercise.reps * 4200));
      expect(tracker.current.reps).toBe(exercise.sets * exercise.reps);
      expect(evaluateAttempt(tracker.current, exercise).success).toBe(true);
    } finally {
      source.stop();
      jest.useRealTimers();
    }
  });
});
