import assert from 'node:assert/strict';
import { test } from 'node:test';
import { explain } from '../engine/explain';
import { makeQuestions } from '../engine/questions';
import { show } from '../engine/values';
import type { Trace } from '../engine/types';
import { breakIt, grow, run } from './py';

const end = (t: Trace) => { const s = t.steps.at(-1)!; return Object.fromEntries(s.frames[0].vars.map(([k, v]) => [k, show(t, s, v)])); };

test('numpy values read the way they print, and tools are left out', async () => {
  const t = await run('import numpy as np\nfrom numpy import sqrt\na = np.array([1, 2, 3])\ng = np.zeros((2, 3), dtype=int)\nn = a.sum()\nm = a.mean()\nbig = a > 1\nroot = sqrt(a[0])');
  assert.equal(t.error, null);
  assert.deepEqual(end(t), { a: 'array([1, 2, 3])', g: 'array([[0, 0, 0], [0, 0, 0]])', n: '6', m: '2.0', big: 'array([False, True, True])', root: '1.0' });
});

test('a numpy slice shares its data, and the explanation says so', async () => {
  const code = 'import numpy as np\nmarks = np.array([71, 64, 88])\ntop = marks[:2]\ntop[0] = 0\nprint(marks)';
  const t = await run(code);
  assert.equal(end(t).marks, 'array([0, 64, 88])');
  assert.ok(t.steps.some((_, i) => explain(t, i).includes('`marks` changes too, because it shares the same data')));
  const q = makeQuestions(t, code).find(x => x.kind === 'alias')!;
  assert.equal(q.options[q.answer], 'array([0, 64, 88])');
  assert.ok(q.options.every(o => o.startsWith('array(')), q.options.join(' | '));
});

test('pandas tables and columns are recorded', async () => {
  const t = await run('import pandas as pd\ndf = pd.DataFrame({"name": ["Asha", "Ravi", "Meera"], "marks": [91, 38, 74]})\ndf["passed"] = df["marks"] >= 40\ntop = df[df["marks"] > 70]\nmean = df["marks"].mean()\nprint(top)');
  assert.equal(t.error, null);
  const s = t.steps.at(-1)!;
  const table = t.pool[s.heap[(s.frames[0].vars.find(v => v[0] === 'top')![1] as { id: number }).id]];
  assert.deepEqual([table.k, table.cols, table.index, table.n], ['table', ['name', 'marks', 'passed'], ['0', '2'], 2]);
  assert.match(end(t).df, /^DataFrame\(\{'name': \['Asha', 'Ravi', 'Meera'\], 'marks': \[91, 38, 74\], 'passed': \[True, False, True\]\}\)$/);
  assert.match(t.output, /Meera/);
  const said = t.steps.map((_, i) => explain(t, i));
  assert.ok(said.includes('`df` starts as a table with 3 rows and 2 columns.') && said.includes('`df` is now a table with 3 rows and 3 columns.'), said.join('\n'));
});

test('break it and time it work on arrays', async () => {
  const code = 'import numpy as np\ndef biggest(a):\n    best = a[0]\n    for x in a:\n        if x > best:\n            best = x\n    return best\nprint(biggest(np.array([3, 9, 4])))';
  const b = await breakIt(code);
  assert.ok(b.ok && b.tries.some(x => x.error?.type === 'IndexError' && x.what === 'An empty array'));
  const g = await grow(code);
  assert.ok(g.ok && g.points.length >= 5);
});

test('programs that use random replay the same way every time', async () => {
  for (const code of ['import random\nxs = [random.randint(1, 100) for _ in range(5)]\nrandom.shuffle(xs)\nprint(xs)', 'import numpy as np\nprint(np.random.randint(1, 100, 5))'])
    assert.equal((await run(code)).output, (await run(code)).output);
});

test('a library that does not exist is reported on its own line', async () => {
  const t = await run('x = 1\nimport not_a_real_library');
  assert.deepEqual([t.error?.type, t.error?.line], ['ModuleNotFoundError', 2]);
});
