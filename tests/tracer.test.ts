import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TRACER } from '../engine/tracer.generated';
import { EXAMPLES } from '../engine/examples';
import { show } from '../engine/values';
import type { Trace } from '../engine/types';
import { ready, run, trace } from './py';

const lines = (t: Trace) => t.steps.filter(s => s.ev === 'line').map(s => s.line);
const vars = (t: Trace, i: number) => {
  const s = t.steps.at(i)!;
  return Object.fromEntries(s.frames.at(-1)!.vars.map(([k, v]) => [k, show(t, s, v)]));
};

test('the embedded Python matches the .py files', () => {
  assert.equal(TRACER, ['tracer', 'probe'].map(f => readFileSync(`engine/${f}.py`, 'utf8')).join('\n\n'));
});

test('records each line in the order it runs', async () => {
  const t = await run('x = 1\nfor i in range(2):\n    x += i\nprint(x)');
  assert.deepEqual(lines(t), [1, 2, 3, 2, 3, 2, 4]);
  assert.equal(t.output, '2\n');
});

test('a step holds the state before its line runs, and the last step the final state', async () => {
  const t = await run('a = 1\na = 2');
  assert.deepEqual(vars(t, 1), { a: '1' });
  assert.deepEqual(vars(t, -1), { a: '2' });
});

test('two names for one list point at the same object', async () => {
  const t = await run('a = [1]\nb = a\nb.append(2)');
  const [a, b] = t.steps.at(-1)!.frames[0].vars.map(v => v[1]);
  assert.deepEqual(a, b);
  assert.deepEqual(vars(t, -1), { a: '[1, 2]', b: '[1, 2]' });
});

test('objects that contain themselves do not loop forever', async () => {
  const t = await run('a = []\na.append(a)');
  assert.match(vars(t, -1).a, /^\[/);
});

test('returns carry their value and calls stack up', async () => {
  const t = await run('def f(n):\n    if n == 0:\n        return "done"\n    return f(n - 1)\nf(2)');
  const returns = t.steps.filter(s => s.ev === 'return');
  assert.equal(returns.length, 3);
  assert.ok(returns.every(s => show(t, s, s.ret!) === "'done'"));
  assert.equal(Math.max(...t.steps.map(s => s.frames.length)), 4);
});

test('an uncaught error ends the replay on the line that raised it', async () => {
  const t = await run('def f(x):\n    return 1 / x\nf(1)\nf(0)\nprint("no")');
  assert.equal(t.error?.type, 'ZeroDivisionError');
  const last = t.steps.at(-1)!;
  assert.equal(last.ev, 'error');
  assert.equal(last.line, 2);
  assert.equal(last.frames.length, 2);
});

test('a caught error does not end the replay', async () => {
  const t = await run('try:\n    1 / 0\nexcept ZeroDivisionError:\n    x = 5\ny = x');
  assert.equal(t.error, null);
  assert.deepEqual(vars(t, -1), { x: '5', y: '5' });
});

test('an infinite loop stops at the step limit', async () => {
  const t = await run('n = 0\nwhile True:\n    n += 1');
  assert.equal(t.truncated, true);
  assert.equal(t.steps.length, 1000);
  assert.equal(t.error, null);
});

test('runaway recursion is reported as an error, not a crash', async () => {
  const t = await run('def f():\n    f()\nf()');
  assert.ok(t.truncated || t.error?.type === 'RecursionError');
});

test('syntax errors name the line', async () => {
  const t = await trace('x = 1\nif x\n    pass');
  assert.equal(t.ok, false);
  assert.equal(t.error?.line, 2);
});

test('input() reads the given lines and explains when they run out', async () => {
  assert.equal((await run('print(int(input("n? ")) * 2)', '21')).output, 'n? 21\n42\n');
  assert.equal((await run('input()')).error?.type, 'EOFError');
});

test('functions that are never called are listed', async () => {
  const t = await run('class Solution:\n    def twoSum(self, nums, target):\n        return nums');
  assert.deepEqual(t.uncalled, [{ name: 'twoSum', args: ['nums', 'target'], cls: 'Solution' }]);
});

test('tracing never changes what a program prints', async () => {
  for (const e of EXAMPLES) {
    const py = await ready(e.code);
    const plain = py.runPython(`
import io, contextlib
_o = io.StringIO()
with contextlib.redirect_stdout(_o):
    try:
        exec(${JSON.stringify(e.code)}, {"__name__": "__main__"})
    except Exception:
        pass
_o.getvalue()`);
    const t = await run(e.code);
    assert.equal(t.output, plain, e.slug);
    assert.equal(t.truncated, false, e.slug);
  }
});

test('recorded examples match a fresh run', async () => {
  for (const e of EXAMPLES) {
    const saved = JSON.parse(readFileSync(`engine/recorded/${e.slug}.json`, 'utf8'));
    assert.deepEqual(saved, await run(e.code), `${e.slug} is out of date: npm run gen:hero`);
  }
});
