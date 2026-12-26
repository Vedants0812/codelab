import { loadPyodide, type PyodideAPI } from 'pyodide';
import { TRACER } from '../engine/tracer.generated';
import type { BreakResult, GrowResult, Trace, TraceResult } from '../engine/types';

let ready: Promise<PyodideAPI> | null = null;
export const python = () => (ready ??= loadPyodide().then(py => { py.runPython(TRACER); return py; }));

/** Same Python, same tracer as the browser. */
export async function trace(code: string, stdin = ''): Promise<TraceResult> {
  const py = await python();
  const f = py.globals.get('trace_program');
  return JSON.parse(f(code, stdin));
}
export async function run(code: string, stdin = ''): Promise<Trace> {
  const t = await trace(code, stdin);
  if (!t.ok) throw new Error(t.error.message);
  return t;
}

async function call(name: string, code: string) {
  const py = await python();
  return JSON.parse(py.globals.get(name)(code, ''));
}
export const breakIt = (code: string): Promise<BreakResult> => call('break_program', code);
export const grow = (code: string): Promise<GrowResult> => call('grow_program', code);
