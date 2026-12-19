import type { Exercise } from '@/data/exercises';
import { ANGLE_TOLERANCE, STRAIGHT_TOLERANCE } from './gamification';
import type { RepSummary } from './session-tracker';

export function repFeedback(exercise: Exercise, rep: RepSummary) {
  const peak = Math.round(rep.peakAngle);
  if (rep.angleAlert) return { text: 'Angle limit alert', caution: true };
  if (rep.alignmentAlert) return { text: 'Knee moved inward', caution: true };
  if (exercise.goal === 'straight') {
    const above = rep.peakAngle > exercise.targetAngle + STRAIGHT_TOLERANCE;
    return { text: above ? `Knee bent to ${peak}°` : 'Knee stayed in range', caution: above };
  }
  if (rep.peakAngle < exercise.targetAngle - ANGLE_TOLERANCE) {
    return { text: `${peak}° of ${exercise.targetAngle}° target`, caution: true };
  }
  return { text: `Target met · ${peak}° bend`, caution: false };
}

export function setProgress(exercise: Exercise, completed: number) {
  const set = Math.min(exercise.sets, Math.floor(completed / exercise.reps) + 1);
  const count = Math.min(exercise.reps, completed - (set - 1) * exercise.reps);
  return { set, count };
}

export function spokenCount(exercise: Exercise, completed: number) {
  const number = ((completed - 1) % exercise.reps) + 1;
  if (number !== exercise.reps) return String(number);
  return completed === exercise.reps * exercise.sets
    ? `${number}. Exercise complete.`
    : `${number}. Set ${completed / exercise.reps} complete.`;
}
