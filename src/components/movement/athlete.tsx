import type { ReactNode } from 'react';
import { Circle, G, Path, Rect } from 'react-native-svg';

import type { Exercise } from '@/data/exercises';
import { type Leg, type Point, pose } from './pose';

const navy = '#102747';
const porcelain = '#FFFDF4';
const far = '#B0CFDD';
const torso = 'M-9.5 0 C-7 -16 -12.5 -30 -12.5 -45 C-12.5 -62 12.5 -62 12.5 -45 C13 -28 7 -22 9.5 0 A9.5 9.5 0 0 1 -9.5 0Z';
const foot = 'M-5.8 -1 Q-4 -6 3.8 -3 Q9 0 15 0 C20 0 20 6 16 6 H0 Q-6 6 -5.8 -1Z';

function Chair({ support }: { support: boolean }) {
  // The feet end 34 units below the seat in both poses.
  return (
    <G transform={support ? 'translate(34 56)' : 'translate(-20 15)'}>
      <Path fill={navy} d="M2 4H7L3 32Q3 34 1 34H0Q-2 34 -2 32Z M31 4H36L40 32Q40 34 38 34H37Q35 34 35 32Z" />
      <Path
        d="M-3 -51 Q-4 -56 1 -56 Q5 -56 6 -51 L9 -10 Q10 -4 17 -4 H36 Q42 -4 42 1 Q42 6 36 6 H12 Q1 6 0 -7Z"
        fill="#67B4C0" stroke={navy} strokeWidth={2.4}
      />
      <Path d="M7 1 H34" stroke="#337785" strokeWidth={1.8} strokeLinecap="round" />
    </G>
  );
}

// Draw all the outlines before the fill so adjoining parts have no seams at the joints.
function Outline({ children, color = porcelain }: { children: ReactNode; color?: string }) {
  return (
    <G>
      <G fill={navy} stroke={navy} strokeWidth={4} strokeLinejoin="round">{children}</G>
      <G fill={color}>{children}</G>
    </G>
  );
}

// A tapered capsule between two joints, with round ends that pivot in place.
function segment([x, y]: Point, [endX, endY]: Point, start: number, end: number) {
  const dx = endX - x;
  const dy = endY - y;
  const length = Math.hypot(dx, dy);
  const nx = dy / length;
  const ny = -dx / length;
  return `M${x + nx * start} ${y + ny * start}
    L${endX + nx * end} ${endY + ny * end}
    A${end} ${end} 0 0 1 ${endX - nx * end} ${endY - ny * end}
    L${x - nx * start} ${y - ny * start}
    A${start} ${start} 0 0 1 ${x + nx * start} ${y + ny * start}Z`;
}

function LegArt({ leg, back = false }: { leg: Leg; back?: boolean }) {
  const { hip, knee, ankle } = leg;
  return (
    <G>
      <Path d={segment(hip, knee, back ? 8.5 : 9.5, 6.6)} />
      <Path d={segment(knee, ankle, 6.6, 4.3)} />
      <G transform={`translate(${ankle[0]} ${ankle[1]}) rotate(${leg.foot})`}>
        <Path d={foot} />
        <Circle r={6} />
      </G>
    </G>
  );
}

type Props = { exercise: Exercise; progress: number; reading?: number };

export function Athlete({ exercise, progress, reading }: Props) {
  const p = pose(exercise, progress, reading);
  const [kx, ky] = p.front.knee;
  const arm = (
    <G>
      <Path d={segment(p.shoulder, p.elbow, 5.8, 4.7)} />
      <Path d={segment(p.elbow, p.hand, 4.7, 3.8)} />
    </G>
  );
  return (
    <G transform={`translate(${p.x} ${p.y}) scale(${p.scale})`}>
      {p.floor && (
        <G>
          <Rect x={-92} y={14.2} width={191} height={4.5} rx={2.25} fill={navy} />
          <Rect x={-91.4} y={14.4} width={189.8} height={1.3} rx={0.65} fill="#497DA3" />
        </G>
      )}
      {(p.seated || p.balance) && <Chair support={p.balance} />}
      <Outline color={far}><LegArt leg={p.back} back /></Outline>
      {(p.squat || p.balance) && (
        <G transform={p.balance ? 'translate(3 0)' : 'translate(5 -3.6)'}>
          <Outline color={far}>{arm}</Outline>
        </G>
      )}
      <Outline>
        <G transform={`rotate(${p.lean})`}>
          <Rect x={-4.5} y={-68} width={9} height={21} />
          <Path d={torso} />
        </G>
        <Circle cx={p.head[0]} cy={p.head[1]} r={10.4} />
        <LegArt leg={p.front} />
      </Outline>
      {exercise.id === 'quad-sets' && (
        <Path transform={`rotate(${p.front.thigh})`} opacity={progress} fill="#43DCB5"
          d="M9 -4 Q16 -9 31 -5 Q35 -3 31 0 Q20 3 10 0 Q7 -1 9 -4Z" />
      )}
      <Outline>{arm}</Outline>
      <Circle cx={kx} cy={ky} r={5.3} fill={navy} />
      <Circle cx={kx} cy={ky} r={2.9} fill="#51F1C5" />
    </G>
  );
}
