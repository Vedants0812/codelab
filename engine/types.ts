/** What tracer.py returns. Keep the two in step. */
export type Val = { t: 'ref'; id: number } | { t: string; r: string };
export interface PoolObj {
  k: 'list' | 'tuple' | 'set' | 'dict' | 'object';
  type: string;
  n: number;
  items?: Val[];
  pairs?: [Val, Val][];
}
export interface Frame { id: number; fn: string; line: number; vars: [string, Val][] }
export interface Step {
  ev: 'line' | 'return' | 'error' | 'end';
  line: number;
  frames: Frame[];
  heap: Record<string, number>;
  out: number;
  ret?: Val;
}
export interface LineInfo {
  kind: 'if' | 'while' | 'for' | 'def' | 'return' | 'assign' | 'expr' | 'import' | 'break' | 'continue' | 'pass' | 'other';
  names: string[];
  plain: boolean;
  setup?: boolean;
  test?: string;
  iter?: string;
  targets?: string[];
  body?: [number, number];
  else?: number | null;
}
export interface PyError { type: string; message: string; line: number }
export interface Trace {
  ok: true;
  steps: Step[];
  pool: PoolObj[];
  output: string;
  error: PyError | null;
  truncated: boolean;
  lines: Record<string, LineInfo>;
  pointers: [string, string][];
  uncalled: { name: string; args: string[]; cls: string | null }[];
  functions: number;
}
export type TraceResult = Trace | { ok: false; error: PyError };

/** One input thrown at a function by probe.py. */
export interface Attempt {
  what: string;
  call: string;
  result: string | null;
  error: PyError | null;
  endless: boolean;
  changed: string[];
  replay: string | null;
}
export type BreakResult = { ok: true; name: string; usual: Attempt; tries: Attempt[] } | { ok: false; why: string };
export interface Point { n: number; steps: number }
export type GrowResult = { ok: true; name: string; unit: 'items' | 'letters' | 'number'; points: Point[] } | { ok: false; why: string };
