import type { Trace } from './types';

/** The path a program takes: which line it's on at each step, and how many calls deep. */
export interface Shape { line: number[]; depth: number[] }

export const shapeOf = (t: Trace): Shape => ({
  line: t.steps.map(s => s.line),
  depth: t.steps.map(s => s.frames.length - 1),
});

/** One colour per call depth, used in the list of open calls. */
export const DEPTH_COLORS = ['#9fb0c6', '#ffb454', '#ff8f6b', '#ea8fd2', '#a99dff', '#6cc4ff'];
export const depthColor = (d: number) => DEPTH_COLORS[Math.min(Math.max(Math.round(d), 0), DEPTH_COLORS.length - 1)];
