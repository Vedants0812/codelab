import { loadPyodide, type PyodideAPI } from 'pyodide';
import { TRACER } from '../engine/tracer.generated';
import type { BreakResult, CompareResult, GrowResult, Trace, TraceResult } from '../engine/types';

let loading: Promise<PyodideAPI> | null = null;
export const python = () => (loading ??= loadPyodide().then(py => { py.runPython(TRACER); return py; }));

/** Python with whatever libraries the code imports, as the worker loads them. */
export async function ready(code: string): Promise<PyodideAPI> {
  const py = await python();
  if (/\b(numpy|pandas)\b/.test(code)) await py.loadPackagesFromImports(code, { messageCallback() {} });
  return py;
}

/** Same Python, same tracer as the browser. */
export async function trace(code: string, stdin = ''): Promise<TraceResult> {
  const py = await ready(code);
  const f = py.globals.get('trace_program');
  return JSON.parse(f(code, stdin));
}
export async function run(code: string, stdin = ''): Promise<Trace> {
  const t = await trace(code, stdin);
  if (!t.ok) throw new Error(t.error.message);
  return t;
}

async function call(name: string, code: string, ...rest: string[]) {
  const py = await ready(code);
  return JSON.parse(py.globals.get(name)(code, ...rest));
}
export const breakIt = (code: string): Promise<BreakResult> => call('break_program', code);
export const grow = (code: string): Promise<GrowResult> => call('grow_program', code);
export const compare = (code: string, other: string): Promise<CompareResult> => call('compare_programs', code, other);
