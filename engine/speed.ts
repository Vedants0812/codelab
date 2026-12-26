import type { Point } from './types';
import { classify, type Growth } from './growth';

const PER_SECOND = 10_000_000; // Lines of simple Python a laptop runs in a second, roughly.

export interface Speed { growth: Growth; from: Point; to: Point; big: number; wait: string; say: string }

const SAY: Record<Growth['key'], string> = {
  const: 'It does the same amount of work however big the input is.',
  log: 'It throws away part of the input at every step, so a huge input only takes a few more steps.',
  linear: 'It goes through the input a fixed number of times.',
  nlogn: 'It keeps splitting the input, and goes through all of it at each level.',
  quad: 'For every item, it goes through the items again.',
  cubic: 'It has three loops over the input, one inside another.',
  exp: 'Each call makes more calls of its own, so the number of calls multiplies.',
};

/** Turns measured line counts into plain sentences. */
export function speedOf(points: Point[], unit: 'items' | 'letters' | 'number'): Speed {
  const growth = classify(points);
  const big = unit === 'number' && growth.key === 'exp' ? 60 : 100_000;
  return { growth, from: points[0], to: points[points.length - 1], big, wait: duration(Math.max(growth.predict(big), 1) / PER_SECOND), say: SAY[growth.key] };
}

export function duration(s: number): string {
  const of = (n: number, unit: string) => { const v = n < 10 ? Math.round(n * 10) / 10 : Math.round(n); return `about ${v.toLocaleString('en-IN')} ${unit}${v === 1 ? '' : 's'}`; };
  if (s < 0.1) return 'less than a tenth of a second';
  if (s < 90) return of(s, 'second');
  if (s < 5400) return of(s / 60, 'minute');
  if (s < 129600) return of(s / 3600, 'hour');
  if (s < 3.15e7) return of(s / 86400, 'day');
  if (s < 3.15e13) return of(s / 3.156e7, 'year');
  return 'longer than people have existed';
}
