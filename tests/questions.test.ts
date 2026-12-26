import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXAMPLES } from '../engine/examples';
import { makeQuestions, type Question } from '../engine/questions';
import { markLines, score } from '../engine/report';
import { decode, encode } from '../engine/share';
import { topFrame } from '../engine/values';
import type { Trace } from '../engine/types';
import { python, run } from './py';

const EXTRA = [
  'xs = [3, 1, 2]\nxs.sort()\nys = sorted(xs, reverse=True)\nz = xs + ys',
  'def f(a, b=2):\n    a += b\n    return a * b\nx = f(1)\ny = f(x, x)',
  'text = "level"\nleft, right = 0, len(text) - 1\nsame = True\nwhile left < right:\n    if text[left] != text[right]:\n        same = False\n    left += 1\n    right -= 1\nprint(same)',
  'grid = [[0] * 2] * 2\ngrid[0][0] = 9\nrow = grid[1]',
  'd = {}\nfor w in "a b a c a".split():\n    d[w] = d.get(w, 0) + 1\nbest = max(d, key=d.get)',
];

/**
 * Works out the answer again without using our tracer's values: a tiny
 * separate hook that stops at the reveal step and asks Python itself.
 */
async function oracle(code: string, t: Trace, q: Question, name: string | null): Promise<string> {
  const py = await python();
  const step = t.steps[q.reveal];
  // Which line/return event of the whole run is this?
  const nth = t.steps.slice(0, q.reveal + 1).filter(s => s.ev === step.ev).length;
  py.globals.set('_src', code);
  py.globals.set('_nth', nth);
  py.globals.set('_ev', step.ev === 'return' ? 'return' : 'line');
  py.globals.set('_end', step.ev === 'end');
  py.globals.set('_name', name ?? '');
  return py.runPython(`
import sys, io
def _say(v):
    if type(v).__name__ == "ndarray":
        return "array(" + repr(v.tolist()) + ")"
    return repr(v.item() if type(v).__module__ == "numpy" else v)
def _oracle():
    seen = [0]; got = [None]
    def hook(f, ev, arg):
        c = f.f_code
        if c.co_filename != "<o>" or (c.co_name.startswith("<") and c.co_name != "<module>") or (c.co_name != "<module>" and not c.co_flags & 1):
            return None
        if ev == _ev and not (ev == "return" and c.co_name == "<module>"):
            seen[0] += 1
            if seen[0] == _nth and not _end:
                got[0] = _say(f.f_locals[_name]) if _name else _say(arg)
        return hook
    scope = {"__name__": "__main__"}
    old = sys.stdout; sys.stdout = io.StringIO()
    sys.settrace(hook)
    try:
        exec(compile(_src, "<o>", "exec"), scope)
    except Exception:
        pass
    finally:
        sys.settrace(None); sys.stdout = old
    return _say(scope[_name]) if _end else got[0]
_oracle()`);
}

test('every value and return answer agrees with an independent run', async () => {
  let checked = 0;
  for (const code of [...EXAMPLES.map(e => e.code), ...EXTRA]) {
    const t = await run(code);
    for (const q of makeQuestions(t, code)) {
      if (!q.code) continue;
      const name = q.kind === 'return' ? null : /`(\w+)`(?= after|\?)/.exec(q.ask)![1];
      if (/Node/.test(q.options[q.answer])) continue; // repr() of a custom class is just its address
      assert.equal(q.options[q.answer], await oracle(code, t, q, name), `${q.ask}\n${code}`);
      checked++;
    }
  }
  assert.ok(checked >= 25, `only checked ${checked}`);
});

test('questions are well formed for every example', async () => {
  for (const e of EXAMPLES) {
    const t = await run(e.code);
    const qs = makeQuestions(t, e.code);
    assert.ok(qs.length >= 3, `${e.slug} has only ${qs.length}`);
    assert.ok(qs.length <= 6);
    qs.forEach((q, i) => {
      assert.equal(new Set(q.options).size, q.options.length, `${e.slug}: repeated option`);
      assert.ok(q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length);
      assert.ok(q.reveal >= q.at);
      assert.equal(t.steps[q.at].line, q.line);
      if (i) assert.ok(q.at >= qs[i - 1].at, 'in order');
    });
  }
});

test('the shared list example asks about the name the line never mentions', async () => {
  const e = EXAMPLES.find(x => x.slug === 'shared-list')!;
  const q = makeQuestions(await run(e.code), e.code).find(x => x.kind === 'alias')!;
  assert.match(q.ask, /never mentions `backup`/);
  assert.match(q.why, /two names for one list/);
});

test('the buggy example asks about the crash', async () => {
  const e = EXAMPLES.find(x => x.slug === 'average-bug')!;
  const q = makeQuestions(await run(e.code), e.code).find(x => x.kind === 'error')!;
  assert.equal(q.options[q.answer], 'It stops with ZeroDivisionError');
});

test('the same code always gives the same questions', async () => {
  const { code } = EXAMPLES[0];
  assert.deepEqual(makeQuestions(await run(code), code), makeQuestions(await run(code), code));
});

test('branch answers match where the program went', async () => {
  for (const e of EXAMPLES) {
    const t = await run(e.code);
    for (const q of makeQuestions(t, e.code).filter(x => x.kind === 'branch')) {
      const [from, to] = t.lines[q.line].body!;
      const next = t.steps[q.reveal];
      assert.equal(topFrame(next).id, topFrame(t.steps[q.at]).id);
      assert.equal(q.options[q.answer].startsWith('True'), next.line >= from && next.line <= to);
    }
  }
});

test('code with nothing to ask gives no questions', async () => {
  assert.deepEqual(makeQuestions(await run('x = 1'), 'x = 1'), []);
  assert.deepEqual(makeQuestions(await run(''), ''), []);
});

test('the report marks right, wrong and unreached lines', async () => {
  const code = 'def f(n):\n    if n > 5:\n        return n * 2\n    return n + 1\nx = f(1)';
  const t = await run(code);
  const qs = makeQuestions(t, code);
  const right = qs.map(q => q.answer);
  assert.equal(score(qs, right), qs.length);
  assert.equal(markLines(t, code, qs, right)[2], 'never');
  assert.ok(!markLines(t, code, qs, right).includes('wrong'));
  assert.ok(markLines(t, code, qs, qs.map(q => (q.answer + 1) % q.options.length)).includes('wrong'));
});

test('setting up a class does not count as code that never ran', async () => {
  const code = 'class A:\n    size = 2\n    def go(self):\n        return self.size\n    def other(self):\n        return 0\nx = A().go()';
  assert.deepEqual(markLines(await run(code), code, [], []), ['ran', 'none', 'none', 'ran', 'none', 'never', 'ran']);
});

test('a shared link survives the round trip, and bad links are refused', async () => {
  const s = { code: 'print("नमस्ते")\n', stdin: '1\n2', picks: [0, 2, -1] };
  assert.deepEqual(await decode(await encode(s)), s);
  for (const bad of ['', 'hello', '%%%', await encode({ ...s, picks: [99] })]) assert.equal(await decode(bad), null);
});
