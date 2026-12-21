import { describe, expect, it } from '@jest/globals';

import { defaultProfile, parseIsoDate, treatmentProgress, validateProfile } from './treatment';

describe('treatmentProgress', () => {
  const plan = { treatmentStart: '2026-11-02', treatmentEnd: '2027-01-25' };

  it('reports the current week of a 12-week plan', () => {
    expect(treatmentProgress(plan, new Date(2026, 11, 16, 21))).toEqual({
      week: 7,
      totalWeeks: 12,
      daysLeft: 40,
      fraction: 44 / 84,
      phase: 'active',
    });
  });

  it('clamps before the start and after the end', () => {
    expect(treatmentProgress(plan, new Date(2026, 9, 1))).toMatchObject({ week: 1, fraction: 0, phase: 'upcoming' });
    expect(treatmentProgress(plan, new Date(2027, 2, 1))).toMatchObject({ week: 12, fraction: 1, daysLeft: 0, phase: 'finished' });
  });

  it('returns null for impossible plans', () => {
    expect(treatmentProgress({ treatmentStart: '2027-01-25', treatmentEnd: '2026-11-02' })).toBeNull();
  });
});

describe('profile dates', () => {
  it('rejects dates that do not exist', () => {
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('16/12/2026')).toBeNull();
    expect(parseIsoDate('2026-12-16')).toEqual(new Date(2026, 11, 16));
  });

  it('accepts the default ACL profile and rejects a reversed plan', () => {
    const profile = defaultProfile('u1', new Date(2026, 11, 16));
    expect(profile.treatmentEnd).toBe('2027-03-10');
    expect(validateProfile(profile)).toBeNull();
    expect(validateProfile({ ...profile, treatmentEnd: '2026-12-01' })).toBe('Treatment must end after it starts.');
  });

  it('rejects a missing condition and target bends outside 30°–150°', () => {
    const profile = defaultProfile('u1', new Date(2026, 11, 16));
    expect(validateProfile({ ...profile, condition: '  ' })).toBe('Enter what you are recovering from.');
    expect(validateProfile({ ...profile, targetFlexion: 30 })).toBeNull();
    expect(validateProfile({ ...profile, targetFlexion: 150 })).toBeNull();
    expect(validateProfile({ ...profile, targetFlexion: 29 })).toBe('Target bend must be between 30° and 150°.');
    expect(validateProfile({ ...profile, targetFlexion: 151 })).toBe('Target bend must be between 30° and 150°.');
  });
});
