import type { PatientProfile } from '@/db/repository';

import { dayKey } from './gamification';

export const DEFAULT_CONDITION = 'ACL reconstruction rehabilitation';
export const DEFAULT_TREATMENT_WEEKS = 12;
export const DEFAULT_TARGET_FLEXION = 120;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Parses "YYYY-MM-DD" as a local date. Returns null for anything else. */
export function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}

export function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function defaultProfile(userId: string, now = new Date()): PatientProfile {
  return {
    userId,
    condition: DEFAULT_CONDITION,
    operatedSide: 'right',
    surgeryDate: null,
    treatmentStart: dayKey(now),
    treatmentEnd: dayKey(addDays(now, DEFAULT_TREATMENT_WEEKS * 7)),
    targetFlexion: DEFAULT_TARGET_FLEXION,
  };
}

export type TreatmentProgress = {
  /** 1-based week of treatment, clamped to the plan. */
  week: number;
  totalWeeks: number;
  daysLeft: number;
  /** 0–1 */
  fraction: number;
  phase: 'upcoming' | 'active' | 'finished';
};

export function treatmentProgress(
  profile: Pick<PatientProfile, 'treatmentStart' | 'treatmentEnd'>,
  now = new Date(),
): TreatmentProgress | null {
  const start = parseIsoDate(profile.treatmentStart);
  const end = parseIsoDate(profile.treatmentEnd);
  if (!start || !end || end <= start) return null;
  const today = parseIsoDate(dayKey(now))!;
  const totalDays = Math.round((end.getTime() - start.getTime()) / DAY_MS);
  const elapsed = Math.round((today.getTime() - start.getTime()) / DAY_MS);
  const totalWeeks = Math.ceil(totalDays / 7);
  return {
    week: Math.min(Math.max(Math.floor(elapsed / 7) + 1, 1), totalWeeks),
    totalWeeks,
    daysLeft: Math.max(totalDays - Math.max(elapsed, 0), 0),
    fraction: Math.min(Math.max(elapsed / totalDays, 0), 1),
    phase: elapsed < 0 ? 'upcoming' : elapsed >= totalDays ? 'finished' : 'active',
  };
}

/** Returns an error message, or null when the profile can be saved. */
export function validateProfile(p: PatientProfile): string | null {
  if (!p.condition.trim()) return 'Enter what you are recovering from.';
  if (p.surgeryDate && !parseIsoDate(p.surgeryDate)) return 'Surgery date must look like 2026-11-02.';
  const start = parseIsoDate(p.treatmentStart);
  const end = parseIsoDate(p.treatmentEnd);
  if (!start) return 'Treatment start must look like 2026-11-02.';
  if (!end) return 'Treatment end must look like 2027-02-01.';
  if (end <= start) return 'Treatment must end after it starts.';
  if (!Number.isFinite(p.targetFlexion) || p.targetFlexion < 30 || p.targetFlexion > 150) {
    return 'Target bend must be between 30° and 150°.';
  }
  return null;
}

export function formatDate(iso: string | null) {
  const date = iso ? parseIsoDate(iso) : null;
  return date ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
}
