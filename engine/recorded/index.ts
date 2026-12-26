import type { BreakResult, CompareResult, GrowResult, Trace } from '../types';

/** Each recording is its own chunk, loaded only when that example is opened. */
export const loadRecorded = (slug: string): Promise<Trace> =>
  import(`./${slug}.json`).then(m => m.default as unknown as Trace);

export type Probes = Record<string, { break: BreakResult; grow: GrowResult; compare?: CompareResult }>;
export const loadProbes = (): Promise<Probes> => import('./probes.json').then(m => m.default as unknown as Probes);
