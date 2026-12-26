import type { Point } from './types';

/** How the work grows with the input, worked out from measured line counts. */
export type GrowthKey = 'const' | 'log' | 'linear' | 'nlogn' | 'quad' | 'cubic' | 'exp';
export interface Growth { key: GrowthKey; big: string; name: string; meaning: string; predict: (n: number) => number }

const INFO: Record<GrowthKey, [string, string, string]> = {
  const: ['O(1)', 'Doesn’t grow', 'The size of the input makes no difference.'],
  log: ['O(log n)', 'Barely grows', 'Double the input and it only does a few more steps.'],
  linear: ['O(n)', 'Grows in step', 'Double the input, double the work.'],
  nlogn: ['O(n log n)', 'Grows a little faster than the input', 'Double the input, slightly more than double the work.'],
  quad: ['O(n²)', 'Grows fast', 'Double the input, about four times the work.'],
  cubic: ['O(n³)', 'Grows very fast', 'Double the input, about eight times the work.'],
  exp: ['O(2ⁿ)', 'Explodes', 'Add one to the input and the work is multiplied again.'],
};

const log = (n: number) => Math.log2(Math.max(n, 1));
const TERMS: [GrowthKey, ((n: number) => number)[]][] = [
  ['const', []],
  ['log', [log]],
  ['linear', [n => n]],
  ['nlogn', [n => n * log(n), n => n]],
  ['quad', [n => n * n, n => n]],
  ['cubic', [n => n ** 3, n => n * n, n => n]],
];

/** Least squares on relative error, so small sizes count as much as big ones. */
function fit(points: Point[], terms: ((n: number) => number)[]): { error: number; w: number[]; predict: (n: number) => number } | null {
  const f = [() => 1, ...terms];
  const k = f.length;
  const m = Array.from({ length: k }, () => new Array<number>(k + 1).fill(0));
  for (const p of points) {
    const row = f.map(g => g(p.n) / p.steps);
    for (let i = 0; i < k; i++) { for (let j = 0; j < k; j++) m[i][j] += row[i] * row[j]; m[i][k] += row[i]; }
  }
  for (let i = 0; i < k; i++) {
    let best = i;
    for (let r = i + 1; r < k; r++) if (Math.abs(m[r][i]) > Math.abs(m[best][i])) best = r;
    [m[i], m[best]] = [m[best], m[i]];
    if (Math.abs(m[i][i]) < 1e-14) return null;
    for (let r = 0; r < k; r++) if (r !== i) { const q = m[r][i] / m[i][i]; for (let c = i; c <= k; c++) m[r][c] -= q * m[i][c]; }
  }
  const w = m.map((r, i) => r[k] / r[i]);
  const predict = (n: number) => f.reduce((a, g, i) => a + w[i] * g(n), 0);
  return { error: Math.sqrt(points.reduce((a, p) => a + ((predict(p.n) - p.steps) / p.steps) ** 2, 0) / points.length), w, predict };
}

export function classify(points: Point[]): Growth {
  const make = (key: GrowthKey, predict: (n: number) => number): Growth => {
    const [big, name, meaning] = INFO[key];
    return { key, big, name, meaning, predict };
  };
  const last = points[points.length - 1];

  // Exponential: the ratio between evenly spaced sizes stays high instead of falling towards 1.
  const even = points.every((p, i) => i < 2 || p.n - points[i - 1].n === points[1].n - points[0].n);
  if (even && points.length >= 5) {
    const gap = points[1].n - points[0].n;
    const rates = points.slice(-3).map((p, i, a) => (i ? (p.steps / a[i - 1].steps) ** (1 / gap) : 0)).slice(1);
    if (rates.every(r => r > 1.25) && Math.abs(rates[1] - rates[0]) < 0.06) return make('exp', n => last.steps * rates[1] ** (n - last.n));
  }

  let best: { key: GrowthKey; error: number; predict: (n: number) => number } | null = null;
  for (const [key, terms] of TERMS) {
    if (points.length <= terms.length + 1) break;
    const r = fit(points, terms);
    if (!r || (terms.length && r.w[1] <= 0)) continue;
    // A more complicated curve has to fit clearly better to be worth believing.
    if (!best || r.error < best.error * 0.35 - 0.002) best = { key, ...r };
  }
  return best ? make(best.key, best.predict) : make('const', () => last.steps);
}
