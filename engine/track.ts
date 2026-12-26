import type { Shape } from './shape';

/**
 * Turns a run into a track for a steel ball. One step of the program is one point on it.
 * Height is the call depth plus how early in the file the line is, so every pass of a
 * loop is a hill and every function call is a climb.
 */
export interface Course {
  points: [number, number, number][];
  depth: number[];
  /** Points before the first step, so the ball has somewhere to start. */
  lead: number;
  steps: number;
  /** How far the track reaches from the middle. */
  radius: number;
  top: number;
}

const INNER = 13;
const PITCH = 6;
export const LEAD = 4;

const climb = (d: number) => (d <= 6 ? d * 3.2 : 19.2 + 5 * Math.log2(d - 5));

export function courseOf(shape: Shape, broken: boolean): Course {
  const n = shape.line.length;
  const lo = Math.min(...shape.line);
  const span = Math.max(...shape.line) - lo || 1;
  const raw = shape.line.map((l, i) => 2.4 + climb(shape.depth[i]) + (1 - (l - lo) / span) * 3.6);
  const at = (i: number) => raw[Math.min(Math.max(i, 0), n - 1)];
  const tail = broken ? 0 : 3;
  const gap = Math.min(Math.max((2 * Math.PI * INNER * 1.2) / n, n > 300 ? 2.6 : 3.2), 9);

  const points: Course['points'] = [];
  const depth: number[] = [];
  let angle = 0, radius = 0, top = 0;
  for (let i = -LEAD; i < n + tail; i++) {
    const inRun = i >= 0 && i < n;
    const y = inRun ? at(i - 1) * 0.2 + at(i) * 0.6 + at(i + 1) * 0.2 : at(i);
    const r = INNER + (PITCH * angle) / (2 * Math.PI) + Math.sin(i * 0.45) * 0.9;
    points.push([Math.cos(angle) * r, y, Math.sin(angle) * r]);
    depth.push(shape.depth[Math.min(Math.max(i, 0), n - 1)]);
    radius = Math.max(radius, r);
    top = Math.max(top, y);
    angle += (inRun ? gap : 3.2) / r;
  }
  return { points, depth, lead: LEAD, steps: n, radius, top };
}

type P = readonly [number, number, number];
/** Where the following camera sits: turned away from straight behind the ball, and raised above it. */
export interface Shot { turn: number; lift: number }

const BACK = 13;
const SHOTS: Shot[] = [0, 4, 8].flatMap(up => [-0.62, 0.62, -1.15, 1.15, 0, -1.8, 1.8].map(turn => ({ turn, lift: 5.4 + up })));
export const FIRST_SHOT = SHOTS[0];

export function behind([x, y, z]: P, [dx, , dz]: P, { turn, lift }: Shot): P {
  const flat = Math.hypot(dx, dz) || 1, c = Math.cos(turn) / flat, s = Math.sin(turn) / flat;
  return [x - BACK * (dx * c + dz * s), y + lift, z - BACK * (dz * c - dx * s)];
}

/** True when another part of the track passes between the camera and the ball. */
export function blocked(track: P[], ball: P, dir: P, shot: Shot): boolean {
  const eye = behind(ball, dir, shot);
  const ray = [ball[0] - eye[0], ball[1] - eye[1], ball[2] - eye[2]];
  const far = Math.hypot(...ray);
  return track.some(p => {
    const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
    const along = (d[0] * ray[0] + d[1] * ray[1] + d[2] * ray[2]) / far;
    return along > -0.5 && along < far - 3 && Math.hypot(...d) ** 2 - along ** 2 < 1.7 ** 2;
  });
}

/**
 * Picks an angle with a clear view of the ball, looking a few steps ahead so it doesn't keep
 * changing. `path` holds the ball's place now, then its next few.
 */
export function clearShot(track: P[], path: { ball: P; dir: P }[], now: Shot): Shot {
  const cost = (s: Shot) => path.reduce((sum, { ball, dir }, i) => sum + (blocked(track, ball, dir, s) ? (i ? 1 : 10) : 0), 0);
  let best = now, least = cost(now);
  if (least < 10) return now;
  for (const s of SHOTS) { const c = cost(s); if (c < least) { best = s; least = c; } }
  return best;
}
