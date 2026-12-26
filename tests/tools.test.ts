import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXAMPLES } from '../engine/examples';
import { explain } from '../engine/explain';
import { classify } from '../engine/growth';
import { duration, speedOf } from '../engine/speed';
import { blocked, clearShot, courseOf, FIRST_SHOT } from '../engine/track';
import { shapeOf } from '../engine/shape';
import type { GrowthKey } from '../engine/growth';
import { breakIt, grow, run, trace } from './py';

const example = (slug: string) => EXAMPLES.find(e => e.slug === slug)!.code;
const story = async (code: string) => { const t = await run(code); return t.steps.map((_, i) => explain(t, i)); };

test('explains assignments, loops, conditions and printing', async () => {
  assert.deepEqual(await story('total = 0\nfor x in [5, 7]:\n    if x > 6:\n        total += x\nprint(total)'), [
    'The program starts.',
    '`total` starts as `0`.',
    'The loop takes the next one: `x` is `5`.',
    '`x > 6` is false, so it skips that part.',
    'The loop takes the next one: `x` is `7`.',
    '`x > 6` is true, so it goes inside.',
    '`total` goes from `0` to `7`.',
    'There’s nothing left to loop over, so it moves on.',
    'It prints `7`. The program is finished.',
  ]);
});

test('explains calls, returns, shared data and crashes', async () => {
  const f = await story('def f(n):\n    return n * 2\na = f(4)');
  assert.ok(f.includes('`f` is called with `n = 4`.'));
  assert.ok(f.some(x => x.startsWith('`f` gives back `8`, so `a` starts as `8`.')), f.join('\n'));
  assert.ok((await story(example('shared-list'))).some(x => x.includes('`backup` changes too, because it shares the same data')));
  assert.ok((await story(example('fibonacci'))).some(x => x.includes('calls itself, now with `n = 4`')));
  assert.match((await story(example('average-bug'))).at(-1)!, /divide by zero/);
});

test('every step of every example has an explanation', async () => {
  for (const e of EXAMPLES) for (const line of await story(e.code)) {
    assert.ok(line.length > 5 && !/undefined|\[object/.test(line), `${e.slug}: ${line}`);
    assert.equal(line.split('`').length % 2, 1, `unbalanced code marks: ${line}`);
  }
});

test('break it finds the empty list that crashes average()', async () => {
  const r = await breakIt(example('average-bug'));
  assert.ok(r.ok);
  assert.equal(r.usual.result, '80.0');
  const hit = r.tries.find(x => x.error)!;
  assert.equal(hit.call, 'average([])');
  assert.equal(hit.error!.type, 'ZeroDivisionError');
  const again = await trace(hit.replay!);
  assert.ok(again.ok && again.error?.type === 'ZeroDivisionError', 'the crash can be replayed');
});

test('break it reports inputs that never finish, and input that gets changed', async () => {
  const loop = await breakIt('def down(n):\n    while n != 0:\n        n -= 1\n    return "done"\ndown(5)');
  assert.ok(loop.ok && loop.tries.some(x => x.endless && x.call === 'down(-5)'));
  const sort = await breakIt(example('bubble-sort'));
  assert.ok(sort.ok && sort.tries.some(x => x.changed.includes('nums')));
});

test('break it works on class methods and says when there is nothing to test', async () => {
  const r = await breakIt('class S:\n    def first(self, xs):\n        return xs[0]\nprint(S().first([1, 2]))');
  assert.ok(r.ok && r.tries.some(x => x.call === 'S().first([])' && x.error?.type === 'IndexError'));
  assert.equal((await breakIt('x = 1')).ok, false);
});

const GROWS: [string, string, GrowthKey][] = [
  ['two sum', example('two-sum'), 'linear'],
  ['binary search', example('binary-search'), 'log'],
  ['bubble sort', example('bubble-sort'), 'quad'],
  ['fibonacci', example('fibonacci'), 'exp'],
  ['tower of hanoi', example('hanoi'), 'exp'],
  ['first item', 'def first(xs):\n    return xs[0]\nfirst([3, 1, 2])', 'const'],
  ['add up', 'def add(xs):\n    t = 0\n    for x in xs:\n        t += x\n    return t\nadd([3, 1, 2])', 'linear'],
  ['all pairs', 'def pairs(xs):\n    c = 0\n    for a in xs:\n        for b in xs:\n            c += 1\n    return c\npairs([3, 1, 2])', 'quad'],
  ['all triples', 'def t(xs):\n    c = 0\n    for a in xs:\n        for b in xs:\n            for d in xs:\n                c += 1\n    return c\nt([3, 1, 2])', 'cubic'],
  ['count up', 'def up(n):\n    t = 0\n    for i in range(n):\n        t += i\n    return t\nup(9)', 'linear'],
  ['halving', 'def half(n):\n    c = 0\n    while n > 1:\n        n //= 2\n        c += 1\n    return c\nhalf(40)', 'log'],
  ['merge sort', 'def ms(a):\n    if len(a) < 2:\n        return a\n    m = len(a) // 2\n    l = ms(a[:m])\n    r = ms(a[m:])\n    out = []\n    i = 0\n    j = 0\n    while i < len(l) and j < len(r):\n        if l[i] <= r[j]:\n            out.append(l[i])\n            i += 1\n        else:\n            out.append(r[j])\n            j += 1\n    return out + l[i:] + r[j:]\nms([3, 1, 2])', 'nlogn'],
];
test('time it recognises how work grows', async () => {
  const wrong: string[] = [];
  for (const [name, code, want] of GROWS) {
    const r = await grow(code);
    const got = r.ok ? classify(r.points).key : r.why;
    if (got !== want) wrong.push(`${name}: wanted ${want}, got ${got} ${r.ok ? JSON.stringify(r.points.map(p => [p.n, p.steps])) : ''}`);
  }
  assert.deepEqual(wrong, []);
});

test('waiting times read naturally', () => {
  assert.deepEqual([0.01, 1, 42, 600, 7200, 1e40].map(duration), ['less than a tenth of a second', 'about 1 second', 'about 42 seconds', 'about 10 minutes', 'about 2 hours', 'longer than people have existed']);
});

test('time it describes bubble sort as slow on a big list and binary search as fast', async () => {
  const speed = async (slug: string) => { const r = await grow(example(slug)); assert.ok(r.ok); return speedOf(r.points, r.unit); };
  assert.match((await speed('bubble-sort')).wait, /minutes/);
  assert.equal((await speed('binary-search')).wait, 'less than a tenth of a second');
});

test('the track has one point per step, never dips into the ground, and never crosses itself', async () => {
  for (const e of EXAMPLES) {
    const t = await run(e.code);
    const c = courseOf(shapeOf(t), !!t.error);
    assert.ok(c.points.length >= t.steps.length + c.lead, e.slug);
    for (const p of c.points) assert.ok(p.every(Number.isFinite) && p[1] > 2, e.slug);
    for (let i = 0; i < c.points.length; i++) for (let j = i + 6; j < c.points.length; j++)
      assert.ok(Math.hypot(c.points[i][0] - c.points[j][0], c.points[i][2] - c.points[j][2]) > 3, `${e.slug}: ${i} and ${j}`);
  }
});

test('the following camera keeps the ball in view', async () => {
  let steps = 0, fixed = 0, moving = 0;
  for (const e of EXAMPLES) {
    const t = await run(e.code);
    const c = courseOf(shapeOf(t), !!t.error);
    type P = [number, number, number];
    const mix = (a: P, b: P, f: number) => a.map((v, k) => v + (b[k] - v) * f) as P;
    const track = c.points.flatMap((p, i) => (i + 1 < c.points.length ? Array.from({ length: 12 }, (_, k) => mix(p, c.points[i + 1], k / 12)) : [p]));
    const place = (step: number) => {
      const i = Math.min(step + c.lead, c.points.length - 1), a = c.points[Math.max(i - 1, 0)], b = c.points[Math.min(i + 1, c.points.length - 1)];
      return { ball: [c.points[i][0], c.points[i][1] + 0.645, c.points[i][2]] as P, dir: b.map((v, k) => v - a[k]) as P };
    };
    let shot = FIRST_SHOT;
    for (let s = 0; s < t.steps.length; s++) {
      const { ball, dir } = place(s);
      shot = clearShot(track, [0, 1, 2, 3].map(k => place(s + k)), shot);
      steps++;
      if (blocked(track, ball, dir, FIRST_SHOT)) fixed++;
      if (blocked(track, ball, dir, shot)) moving++;
    }
  }
  console.log(`ball hidden on ${fixed} of ${steps} steps from a fixed angle, ${moving} with a moving one`);
  assert.equal(moving, 0);
});
