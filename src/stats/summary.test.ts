import { describe, expect, it } from '@jest/globals';

import {
  cleanRepPercent,
  currentWeek,
  dailySeries,
  flexionChangeThisWeek,
  maxFlexion,
  painScores,
  totalsFor,
} from './summary';

const today = new Date(2026, 11, 16);
const at = (dayOffset: number, hour = 10) => new Date(2026, 11, 16 + dayOffset, hour).getTime();

const session = (dayOffset: number, overrides: object = {}) => ({
  startedAt: at(dayOffset),
  endedAt: at(dayOffset) + 5 * 60000,
  reps: 10,
  cleanReps: 8,
  maxFlexion: 80,
  valgusEvents: 1,
  success: true,
  painScore: null,
  exerciseId: 'heel-slides',
  ...overrides,
});

describe('summary', () => {
  it('builds a daily series with gaps for days without sessions', () => {
    const sessions = [session(0, { maxFlexion: 92.4 }), session(0, { maxFlexion: 85 }), session(-2, { maxFlexion: 70 })];
    expect(dailySeries(sessions, currentWeek(today), maxFlexion)).toEqual([70, 0, 92, 0, 0, 0, 0]);
  });

  it('starts the week on Monday', () => {
    expect(currentWeek(today).map((d) => d.getDate())).toEqual([14, 15, 16, 17, 18, 19, 20]);
  });

  it('totals minutes, reps and distinct completed exercises', () => {
    const list = [session(0), session(0), session(0, { exerciseId: 'quad-sets', success: false })];
    expect(totalsFor(list)).toEqual({ minutes: 15, reps: 30, exercisesDone: 1 });
    expect(cleanRepPercent(list)).toBe(80);
  });

  it('compares this week’s best bend with last week’s', () => {
    expect(flexionChangeThisWeek([session(-1, { maxFlexion: 90 }), session(-9, { maxFlexion: 84 })], today)).toBe(6);
    expect(flexionChangeThisWeek([session(-1)], today)).toBeNull();
  });

  it('returns the latest pain scores in time order', () => {
    const list = [session(0, { painScore: 2 }), session(-3, { painScore: 5 }), session(-1)];
    expect(painScores(list, 7)).toEqual([5, 2]);
  });
});
