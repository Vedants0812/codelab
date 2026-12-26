// Runs student code away from the page. next.config.ts serves this file with a policy that
// only lets it fetch Python itself, so code under test can't call out to anything else.
import { loadPyodide } from 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs';

let jobs;

self.onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      const py = await loadPyodide();
      py.runPython(data.tracer);
      jobs = {
        trace: py.globals.get('trace_program'),
        break: py.globals.get('break_program'),
        grow: py.globals.get('grow_program'),
      };
      self.postMessage({ type: 'ready' });
    } catch (e) {
      self.postMessage({ type: 'failed', message: String(e?.message ?? e) });
    }
    return;
  }
  try {
    self.postMessage({ type: 'result', id: data.id, json: jobs[data.job](data.code, data.stdin) });
  } catch (e) {
    self.postMessage({ type: 'result', id: data.id, crash: String(e?.message ?? e).trim().split('\n').at(-1) });
  }
};
