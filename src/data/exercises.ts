export type ExerciseCategory = 'Mobility' | 'Strength' | 'Balance';

/** Which brace signal a rep is counted on. */
export type RepSignal = 'knee' | 'quad' | 'thigh';

export type Exercise = {
  id: string;
  name: string;
  description: string;
  category: ExerciseCategory;
  sets: number;
  reps: number;
  durationMin: number;
  /**
   * `flexion`: the knee must bend to at least `targetAngle`.
   * `straight`: the knee must stay at or below `targetAngle` (plus tolerance).
   */
  goal: 'flexion' | 'straight';
  targetAngle: number;
  /** A rep is counted when the signal rises above `high` and then falls below `low`. */
  rep: { signal: RepSignal; high: number; low: number };
  /** Total points needed before this exercise can be started. */
  unlockPoints: number;
};

export const exerciseCategories: ('All' | ExerciseCategory)[] = ['All', 'Mobility', 'Strength', 'Balance'];

/** Points needed for each new exercise to unlock. */
export const UNLOCK_STEP = 50;

/** ACL reconstruction programme, ordered from easiest to hardest. */
export const exercises: Exercise[] = [
  {
    id: 'heel-slides',
    name: 'Heel slides',
    description: 'Lying down, slide your heel towards you and back.',
    category: 'Mobility',
    sets: 3,
    reps: 10,
    durationMin: 5,
    goal: 'flexion',
    targetAngle: 90,
    rep: { signal: 'knee', high: 80, low: 20 },
    unlockPoints: 0,
  },
  {
    id: 'quad-sets',
    name: 'Quad sets',
    description: 'Tighten the thigh and press the back of the knee down.',
    category: 'Strength',
    sets: 3,
    reps: 12,
    durationMin: 4,
    goal: 'straight',
    targetAngle: 0,
    rep: { signal: 'quad', high: 1200, low: 600 },
    unlockPoints: 0,
  },
  {
    id: 'straight-leg-raise',
    name: 'Straight leg raise',
    description: 'Keep the knee straight and lift the leg 30 cm.',
    category: 'Strength',
    sets: 3,
    reps: 10,
    durationMin: 6,
    goal: 'straight',
    targetAngle: 0,
    rep: { signal: 'thigh', high: 15, low: 5 },
    unlockPoints: UNLOCK_STEP,
  },
  {
    id: 'seated-knee-bends',
    name: 'Seated knee bends',
    description: 'Sit on a chair and slide your foot back under the seat.',
    category: 'Mobility',
    sets: 3,
    reps: 10,
    durationMin: 5,
    goal: 'flexion',
    targetAngle: 100,
    rep: { signal: 'knee', high: 90, low: 60 },
    unlockPoints: UNLOCK_STEP * 2,
  },
  {
    id: 'mini-squats',
    name: 'Mini squats',
    description: 'Bend both knees slightly, keeping them over your toes.',
    category: 'Strength',
    sets: 2,
    reps: 8,
    durationMin: 5,
    goal: 'flexion',
    targetAngle: 45,
    rep: { signal: 'knee', high: 35, low: 10 },
    unlockPoints: UNLOCK_STEP * 3,
  },
  {
    id: 'single-leg-stand',
    name: 'Single leg stand',
    description: 'Stand on the operated leg, holding a chair if needed.',
    category: 'Balance',
    sets: 3,
    reps: 3,
    durationMin: 4,
    goal: 'straight',
    targetAngle: 10,
    rep: { signal: 'quad', high: 1200, low: 600 },
    unlockPoints: UNLOCK_STEP * 4,
  },
];

export function findExercise(id: string) {
  return exercises.find((e) => e.id === id);
}

export function describeTarget(exercise: Exercise) {
  return exercise.goal === 'flexion' ? `bend to ${exercise.targetAngle}°` : 'keep the knee straight';
}
