// Runs student code away from the page. next.config.ts serves this file with a policy that
// only lets it fetch Python itself, so code under test can't call out to anything else.
import { loadPyodide } from 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs';

let py, jobs;
const silent = { messageCallback() {}, errorCallback() {} };

/** Downloads any library the code imports, such as numpy, from Pyodide's own collection. */
async function libraries(code) {
  try { await py.loadPackagesFromImports(code, silent); } catch { /* the program will say what's missing */ }
  jobs.preload(code);
}

self.onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      py = await loadPyodide();
      py.runPython(data.tracer);
      jobs = {
        trace: py.globals.get('trace_program'),
        break: py.globals.get('break_program'),
        grow: py.globals.get('grow_program'),
        compare: py.globals.get('compare_programs'),
        preload: py.globals.get('preload'),
      };
      self.postMessage({ type: 'ready' });
    } catch (e) {
      self.postMessage({ type: 'failed', message: String(e?.message ?? e) });
    }
    return;
  }
  try {
    await libraries(data.code);
    if (data.other) await libraries(data.other);
    self.postMessage({ type: 'began', id: data.id });
    const json = data.job === 'compare' ? jobs.compare(data.code, data.other, data.stdin) : jobs[data.job](data.code, data.stdin);
    self.postMessage({ type: 'result', id: data.id, json });
  } catch (e) {
    self.postMessage({ type: 'result', id: data.id, crash: String(e?.message ?? e).trim().split('\n').at(-1) });
  }
};
