import type { DataRecord } from '@/ble/protocol';
import type { Exercise } from '@/data/exercises';

/** Summary of one exercise attempt, built incrementally while records stream in. */
export type SessionStats = {
  reps: number;
  cleanReps: number;
  maxFlexion: number;
  minAngle: number;
  valgusEvents: number;
  angleLimitEvents: number;
  emgQuadPeak: number;
  emgHamPeak: number;
  samples: number;
  firstTMs: number | null;
  lastTMs: number | null;
};

export type RepSummary = {
  number: number;
  peakAngle: number;
  alignmentAlert: boolean;
  angleAlert: boolean;
};

const MIN_REP_MS = 800;

export function emptyStats(): SessionStats {
  return {
    reps: 0,
    cleanReps: 0,
    maxFlexion: 0,
    minAngle: 0,
    valgusEvents: 0,
    angleLimitEvents: 0,
    emgQuadPeak: 0,
    emgHamPeak: 0,
    samples: 0,
    firstTMs: null,
    lastTMs: null,
  };
}

/**
 * Counts reps with hysteresis on the exercise's signal and tracks form problems.
 * Works at any sample rate (the test brace sends 1 Hz, the final firmware 75 Hz).
 */
export class SessionTracker {
  private stats = emptyStats();
  private inRep = false;
  private repStartTMs = 0;
  private alignmentAlert = false;
  private angleAlert = false;
  private peakAngle = 0;
  private lastAngle = 0;
  private completed: RepSummary | null = null;

  get lastRep() { return this.completed; }
  get returning() {
    return this.inRep && (this.peakAngle >= this.exercise.targetAngle || this.peakAngle - this.lastAngle > 1.5);
  }
  private wasValgus = false;
  private wasAngleLimit = false;
  private thighBaseline: number | null = null;

  constructor(private exercise: Exercise) {}

  push(records: DataRecord[]) {
    for (const record of records) this.add(record);
  }

  get current(): SessionStats {
    return { ...this.stats };
  }

  private add(r: DataRecord) {
    const s = this.stats;
    this.lastAngle = r.potAngle;
    s.samples++;
    s.firstTMs ??= r.tMs;
    s.lastTMs = r.tMs;
    s.maxFlexion = s.samples === 1 ? r.potAngle : Math.max(s.maxFlexion, r.potAngle);
    s.minAngle = s.samples === 1 ? r.potAngle : Math.min(s.minAngle, r.potAngle);
    s.emgQuadPeak = Math.max(s.emgQuadPeak, r.emgQuad);
    s.emgHamPeak = Math.max(s.emgHamPeak, r.emgHam);

    const valgus = r.flags.pressure1Alert || r.flags.pressure2Alert;
    if (valgus && !this.wasValgus) s.valgusEvents++;
    if (r.flags.angleLimit && !this.wasAngleLimit) s.angleLimitEvents++;
    this.wasValgus = valgus;
    this.wasAngleLimit = r.flags.angleLimit;

    const value = this.signal(r);
    const { high, low } = this.exercise.rep;
    if (!this.inRep && value >= high) {
      this.inRep = true;
      this.repStartTMs = r.tMs;
      this.alignmentAlert = false;
      this.angleAlert = false;
      this.peakAngle = r.potAngle;
    }
    if (this.inRep) {
      this.alignmentAlert ||= valgus;
      this.angleAlert ||= r.flags.angleLimit;
      this.peakAngle = Math.max(this.peakAngle, r.potAngle);
      if (value <= low) {
        this.inRep = false;
        if (r.tMs - this.repStartTMs >= MIN_REP_MS) {
          s.reps++;
          if (!this.alignmentAlert && !this.angleAlert) s.cleanReps++;
          this.completed = {
            number: s.reps, peakAngle: this.peakAngle,
            alignmentAlert: this.alignmentAlert, angleAlert: this.angleAlert,
          };
        }
      }
    }
  }

  private signal(r: DataRecord) {
    switch (this.exercise.rep.signal) {
      case 'knee':
        return r.potAngle;
      case 'quad':
        return r.emgQuad;
      case 'thigh':
        this.thighBaseline ??= r.thighTilt;
        return Math.abs(r.thighTilt - this.thighBaseline);
    }
  }
}

export function formPercent(stats: Pick<SessionStats, 'reps' | 'cleanReps'>) {
  return stats.reps === 0 ? 0 : Math.round((stats.cleanReps / stats.reps) * 100);
}
