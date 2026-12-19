import type { Exercise } from '@/data/exercises';

export type Point = [number, number];
export type Leg = { hip: Point; knee: Point; ankle: Point; foot: number };
export const LENGTH = 41;
const RAD = Math.PI / 180;
const FLOOR = 190;
const HEEL = 8.1;
const MAT_HEIGHT = 14.2;

export function point(degrees: number, length = LENGTH): Point {
  return [length * Math.cos(degrees * RAD), length * Math.sin(degrees * RAD)];
}

function along([x, y]: Point, degrees: number, length = LENGTH): Point {
  const [dx, dy] = point(degrees, length);
  return [x + dx, y + dy];
}

// Ease in and out, then settle for the last 7% of each half-cycle.
export function repProgress(phase: number) {
  const elapsed = phase < 0.5 ? phase : phase - 0.5;
  const t = Math.min(1, elapsed / 0.43);
  const p = (1 - Math.cos(t * Math.PI)) / 2;
  return phase < 0.5 ? p : 1 - p;
}

// Segment angles are clockwise from horizontal. Only knee flexion is measured.
// The remaining joint positions illustrate the exercise.
export function pose(exercise: Exercise, progress: number, reading?: number) {
  const id = exercise.id;
  const balance = id === 'single-leg-stand';
  const squat = id === 'mini-squats';
  const seated = id === 'seated-knee-bends';
  const floor = !balance && !squat && !seated;
  const scale = floor ? 1.69 : seated ? 1.29 : 1;
  const measured = exercise.goal === 'flexion' && Number.isFinite(reading) ? reading : undefined;
  const bend = Math.max(0, Math.min(135, measured ?? exercise.targetAngle * progress));
  let x = 163;
  let y = FLOOR - HEEL - 2 * LENGTH;
  let lean = 3;
  let arm = 67;
  let forearm = 43;
  let thigh = 90;
  let shin = 90;
  let foot = 0;
  let back: Leg;

  if (floor) {
    x = 170;
    y = 183 - MAT_HEIGHT * scale;
    lean = -90;
    arm = 2;
    forearm = 6;
    const flex = id === 'quad-sets' ? 10 * (1 - progress) : bend;
    const tilt = id === 'straight-leg-raise' ? -25 * progress : 0;
    // Rotate the two equal leg segments around their bisector to keep the heel on the mat.
    const reach = 2 * LENGTH * Math.cos(flex * RAD / 2);
    const shift = Math.asin((MAT_HEIGHT - HEEL) / reach) / RAD + tilt;
    thigh = shift - flex / 2;
    shin = shift + flex / 2;
    foot = Math.min(0, -80 + tilt + flex * 0.68);
    back = { hip: [4, -2], knee: [46, 1.5], ankle: [89, 5.4], foot: -76 };
  } else if (seated) {
    x = 153;
    y = FLOOR - (LENGTH + HEEL) * scale;
    lean = 6;
    const flex = measured === undefined ? 54 + (exercise.targetAngle - 54) * progress : bend;
    thigh = Math.asin(Math.min(1, 0.5 / Math.cos(flex * RAD / 2))) / RAD - flex / 2;
    shin = thigh + flex;
    arm = 73;
    forearm = 20 + 1.23 * thigh;
    back = { hip: [4, -1.7], knee: [47, -1.4], ankle: [58, 39.6], foot: 0 };
  } else if (squat) {
    const depth = Math.min(1, bend / 45);
    thigh = 90 - bend * 28 / 45;
    shin = 90 + bend * 17 / 45;
    const knee = point(thigh);
    const ankle = along(knee, shin);
    x = 171 - ankle[0];
    y = FLOOR - HEEL - ankle[1];
    lean = 3 + 26 * depth;
    arm = 77 - 68 * depth;
    forearm = 58 - 63 * depth;
    back = {
      hip: [4, -1], knee: [knee[0] + 12, knee[1] - 2],
      ankle: [ankle[0] + 13, ankle[1] - 2], foot: 0,
    };
  } else {
    const knee: Point = [-10, 39];
    back = { hip: [-4, -1], knee, ankle: along(knee, 90 + 65 * progress), foot: 55 * progress ** 2 };
  }

  const knee = point(thigh);
  const front = { thigh, shin, foot, hip: [0, 0] as Point, knee, ankle: along(knee, shin) };
  const shoulder = point(lean - 90, 47);
  const head = along(shoulder, lean - 90, 25);
  if (floor) head[1] += 1.7;
  const elbow = along(shoulder, arm, 25);
  const hand = along(elbow, forearm, 29);
  return { x, y, scale, lean, front, back, shoulder, head, elbow, hand, floor, balance, seated, squat };
}
