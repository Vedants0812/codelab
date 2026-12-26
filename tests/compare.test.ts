import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXAMPLES } from '../engine/examples';
import { compare } from './py';

const same = async (a: string, b: string) => { const r = await compare(a, b); assert.ok(r.ok, r.ok ? '' : r.why); return r; };
const search = (end: string) => `def find(nums, target):
    low = 0
    high = len(nums) - 1
    while low ${end} high:
        mid = (low + high) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1
print(find([3, 8, 15, 21, 34], 21))`;

test('finds the input that separates a right binary search from a wrong one', async () => {
  const r = await same(search('<='), search('<'));
  assert.ok(r.different > 0);
  const [d] = r.diffs;
  assert.notEqual(d.mine.result, d.theirs.result);
  assert.equal(d.theirs.result, '-1');
  assert.ok(d.mine.replay && d.theirs.replay);
  assert.ok(r.diffs.every((x, i) => !i || r.diffs[i - 1].mine.call.length <= x.mine.call.length), 'simplest first');
});

test('two right answers agree, and the quicker one is measured as quicker', async () => {
  const slow = 'def dup(xs):\n    for i in range(len(xs)):\n        for j in range(i + 1, len(xs)):\n            if xs[i] == xs[j]:\n                return True\n    return False\nprint(dup([4, 1, 7]))';
  const fast = 'def has_repeat(items):\n    seen = set()\n    for x in items:\n        if x in seen:\n            return True\n        seen.add(x)\n    return False';
  const r = await same(slow, fast);
  assert.equal(r.different, 0);
  assert.equal(r.other, 'has_repeat');
  assert.ok(r.tried >= 25, `${r.tried} tried`);
  assert.ok(r.speed!.mine.at(-1)!.steps > r.speed!.theirs.find(p => p.n === r.speed!.mine.at(-1)!.n)!.steps * 5);
});

test('compares what is printed, and what happens to the list passed in', async () => {
  assert.ok((await same('def f(n):\n    print(n)\nf(3)', 'def f(n):\n    print(n + 1)')).different > 0);
  assert.equal((await same('def f(n):\n    print(n)\nf(3)', 'def f(n):\n    print(n)')).different, 0);
  assert.ok((await same('def f(xs):\n    xs.sort()\nf([3, 1])', 'def f(xs):\n    xs.reverse()')).different > 0);
  const r = await same('def f(xs):\n    xs.sort()\n    return xs\nf([3, 1])', 'def f(xs):\n    return sorted(xs)');
  assert.equal(r.different, 0);
  assert.deepEqual(r.changes, [true, false]);
});

test('a crash in one version only is a difference, and the same crash in both is not', async () => {
  const first = 'def f(xs):\n    return xs[0]\nf([3, 1])';
  const r = await same(first, 'def f(xs):\n    return xs[0] if xs else None');
  assert.deepEqual(r.diffs.map(d => [d.mine.call, d.mine.error?.type, d.theirs.result]), [['f([])', 'IndexError', 'None']]);
  assert.equal((await same(first, first)).different, 0);
});

test('works with lru_cache, close decimals, methods and linked objects', async () => {
  const fib = 'def fib(n):\n    return n if n < 2 else fib(n - 1) + fib(n - 2)\nprint(fib(6))';
  const cached = await same(fib, 'from functools import lru_cache\n@lru_cache(None)\ndef fib(n):\n    if n < 2:\n        return n\n    return fib(n - 1) + fib(n - 2)\nprint(fib(6))');
  assert.equal(cached.different, 0);
  assert.ok(cached.stuck.some(p => p.mine.endless && !p.theirs.endless), 'too slow is kept apart from wrong');
  assert.equal((await same('def f(x):\n    return x * 0.1 * 3\nf(2.0)', 'def f(x):\n    return x * 0.3\nf(2.0)')).different, 0);
  assert.equal((await same('class A:\n    def __init__(self):\n        self.k = 2\n    def f(self, n):\n        return n * self.k\nA().f(4)', 'class A:\n    def f(self, n):\n        return n + n')).different > 0, false);
  const list = (body: string) => `class Node:\n    def __init__(self, v, next=None):\n        self.v = v\n        self.next = next\ndef flip(head):\n${body}\nflip(Node(1, Node(2, Node(3))))`;
  const loop = list('    back = None\n    while head:\n        head.next, back, head = back, head, head.next\n    return back');
  assert.equal((await same(loop, list('    if not head or not head.next:\n        return head\n    rest = flip(head.next)\n    head.next.next = head\n    head.next = None\n    return rest'))).different, 0);
  assert.equal((await same(loop, list('    return head'))).different, 1);
});

test('says plainly why two programs cannot be compared', async () => {
  const f = 'def f(n):\n    return n\nf(1)';
  const why = async (a: string, b: string) => { const r = await compare(a, b); return r.ok ? 'compared' : r.why; };
  assert.match(await why(f, 'def f(n)\n    return n'), /^Line 1 of the other version can't be read/);
  assert.match(await why(f, 'def f(a, b):\n    return a'), /takes 1 value\.$/);
  assert.match(await why('x = 1', f), /needs a function/);
});

test('the versions offered with the examples show what they claim to', async () => {
  const got: Record<string, [number, string]> = {};
  for (const e of EXAMPLES) if (e.against) { const r = await same(e.code, e.against.code); got[e.slug] = [r.different, r.diffs[0]?.mine.call ?? '']; }
  assert.deepEqual(Object.keys(got).sort(), ['average-bug', 'binary-search', 'brackets', 'bubble-sort', 'fibonacci']);
  assert.equal(got['bubble-sort'][0], 0);
  assert.ok(got['binary-search'][0] > 0 && got['brackets'][0] > 0);
  assert.deepEqual(got['average-bug'], [1, 'average([])']);
  assert.deepEqual(got['fibonacci'], [1, 'fib(-5)']);
});
