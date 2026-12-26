import { TRACER } from './tracer.generated';
import type { BreakResult, CompareResult, GrowResult, TraceResult } from './types';

/** Owns the Python worker: loads it once, and replaces it if a program hangs. */
const TIME_LIMIT = 8000;
const LOAD_LIMIT = 90_000;
type Reply = { json?: string; crash?: string };

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let nextId = 1;
const waiting = new Map<number, { begin: () => void; end: (r: Reply) => void }>();

export function warm(): Promise<void> {
  if (ready) return ready;
  const w = new Worker('/py-worker.mjs', { type: 'module' });
  worker = w;
  ready = new Promise<void>((resolve, reject) => {
    w.onmessage = ({ data }) => {
      if (data.type === 'ready') resolve();
      else if (data.type === 'failed') reject(new Error(data.message));
      else if (data.type === 'began') waiting.get(data.id)?.begin();
      else { waiting.get(data.id)?.end(data); waiting.delete(data.id); }
    };
    w.onerror = () => reject(new Error('worker failed to load'));
    w.postMessage({ type: 'init', tracer: TRACER });
  });
  ready.catch(reset);
  return ready;
}

function reset() {
  worker?.terminate();
  worker = null;
  ready = null;
  waiting.clear();
}

const failure = (type: string, message: string): TraceResult => ({ ok: false, error: { type, message, line: 0 } });

type Job = 'trace' | 'break' | 'grow' | 'compare';
type Outcome = { json: string } | { problem: 'load' | 'slow' | 'crash'; detail: string };

async function ask(job: Job, code: string, stdin: string, other?: string): Promise<Outcome> {
  try {
    await warm();
  } catch {
    return { problem: 'load', detail: 'Check your connection, then run it again. The examples work without it.' };
  }
  const id = nextId++;
  // The clock for the program starts once any libraries it imports are ready.
  const reply = await new Promise<Reply | 'slow' | 'load'>(resolve => {
    const after = (ms: number, why: 'slow' | 'load') => setTimeout(() => { reset(); resolve(why); }, ms);
    let timer = after(LOAD_LIMIT, 'load');
    waiting.set(id, {
      begin: () => { clearTimeout(timer); timer = after(TIME_LIMIT, 'slow'); },
      end: r => { clearTimeout(timer); resolve(r); },
    });
    worker!.postMessage({ type: 'run', job, id, code, stdin, other });
  });
  if (reply === 'load') return { problem: 'load', detail: 'A library took too long to download. Check your connection, then run it again.' };
  if (reply === 'slow') return { problem: 'slow', detail: 'One line took too long, so there’s nothing to replay. Try smaller numbers.' };
  if (!reply.json) { reset(); return { problem: 'crash', detail: reply.crash ?? 'Run it again.' }; }
  return { json: reply.json };
}

const TITLE = { load: 'Python didn’t load', slow: 'Stopped after 8 seconds', crash: 'Python crashed' };

export async function trace(code: string, stdin: string): Promise<TraceResult> {
  const r = await ask('trace', code, stdin);
  return 'json' in r ? JSON.parse(r.json) : failure(TITLE[r.problem], r.detail);
}
async function probe<T>(job: Job, code: string, stdin: string, other?: string): Promise<T | { ok: false; why: string }> {
  const r = await ask(job, code, stdin, other);
  if ('json' in r) return JSON.parse(r.json);
  return { ok: false, why: r.problem === 'slow' ? 'One of these inputs took over 8 seconds, so the test was stopped.' : `${TITLE[r.problem]}. ${r.detail}` };
}
export const breakIt = (code: string, stdin: string) => probe<BreakResult>('break', code, stdin);
export const grow = (code: string, stdin: string) => probe<GrowResult>('grow', code, stdin);
export const compare = (code: string, other: string, stdin: string) => probe<CompareResult>('compare', code, stdin, other);
