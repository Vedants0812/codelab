/** What tracer.py returns. Keep the two in step. */
export type Val = { t: 'ref'; id: number } | { t: string; r: string };
export interface PoolObj {
  k: 'list' | 'tuple' | 'set' | 'dict' | 'object' | 'table';
  type: string;
  n: number;
  items?: Val[];
  pairs?: [Val, Val][];
  /** For a pandas table: column names, row labels, and the rows shown. */
  cols?: string[];
  index?: string[];
  rows?: Val[][];
  wide?: number;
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
  printed: string;
  error: PyError | null;
  endless: boolean;
  changed: string[];
  replay: string | null;
}
export type BreakResult = { ok: true; name: string; usual: Attempt; tries: Attempt[] } | { ok: false; why: string };
export interface Point { n: number; steps: number }
export type Unit = 'items' | 'letters' | 'number';
export type GrowResult = { ok: true; name: string; unit: Unit; points: Point[] } | { ok: false; why: string };

/** The same input given to two versions of a function. */
export interface Pair { mine: Attempt; theirs: Attempt }
export type CompareResult = {
  ok: true;
  name: string;
  other: string;
  tried: number;
  different: number;
  diffs: Pair[];
  /** Inputs one version hadn't finished after 20,000 lines. */
  stuck: Pair[];
  /** Whether each version changes the values passed to it. */
  changes: [boolean, boolean];
  speed: { unit: Unit; mine: Point[]; theirs: Point[] } | null;
} | { ok: false; why: string };
