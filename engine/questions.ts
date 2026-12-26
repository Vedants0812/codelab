import { deref, show, topFrame, varsOf } from './values';
import type { Step, Trace } from './types';

/**
 * Builds questions from a recorded run. Every right answer is read out of the
 * trace, and wrong options are the mistakes people really make: the old value,
 * the next one, off by one, or missing that two names share a list.
 */
export type Kind = 'alias' | 'error' | 'return' | 'value' | 'branch' | 'count';
export interface Question {
  kind: Kind;
  at: number;          // asked while step `at` is on screen, before its line runs
  reveal: number;      // the step that shows the answer
  line: number;
  ask: string;         // `backticks` mark code
  options: string[];
  code: boolean;       // options are Python values, not sentences
  answer: number;
  why: string;
}

const MAX_QUESTIONS = 6;
const MAX_OPTION = 48;
const WEIGHT: Record<Kind, number> = { alias: 9, error: 8, return: 5, value: 4, branch: 3, count: 3 };

type Draft = Omit<Question, 'options' | 'answer'> & { right: string; wrong: string[] };

/** Small seeded generator, so a shared link rebuilds the same questions in the same order. */
function random(seedText: string) {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) h = Math.imul(h ^ seedText.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let x = Math.imul(h ^ (h >>> 15), 1 | h);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Next step in the same call, skipping over anything it calls. */
function nextInFrame(t: Trace, i: number): number {
  const id = topFrame(t.steps[i]).id;
  for (let j = i + 1; j < t.steps.length; j++) if (topFrame(t.steps[j]).id === id) return j;
  return -1;
}

const times = (n: number) => (n === 1 ? '1 time' : `${n} times`);

/** Plausible wrong values near the right one. */
function nearby(value: string): string[] {
  if (/^-?\d+$/.test(value) && value.length < 12) {
    const n = Number(value);
    return [n + 1, n - 1, n + 2, n * 2].map(String);
  }
  if (/^-?\d+\.\d+$/.test(value)) return [String(Math.trunc(Number(value))), 'None'];
  if (value === 'True') return ['False', 'None'];
  if (value === 'False') return ['True', 'None'];
  if (value === 'None') return ['0', 'False', '[]'];
  if (value === '[]') return ['None', '[0]', '[[]]'];
  if (value === '{}') return ['None', '{0}', '[]'];
  const list = /^(array\()?\[(.*)\]\)?$/.exec(value);
  if (list && !/[[({]/.test(list[2])) {
    const items = list[2].split(', ');
    const of = (xs: string[]) => (list[1] ? `array([${xs.join(', ')}])` : `[${xs.join(', ')}]`);
    const out = [of(items.slice(0, -1)), of([...items].reverse())];
    if (items.length > 1) out.push(of(items.slice(1)));
    return [...out, 'None'];
  }
  const text = /^'(.*)'$/.exec(value);
  if (text) return [`'${[...text[1]].reverse().join('')}'`, `'${text[1].slice(0, -1)}'`, "''", 'None'];
  return ['None'];
}

function drafts(t: Trace, source: string): Draft[] {
  const out: Draft[] = [];
  const src = source.split('\n');
  const history = new Map<string, string[]>();   // fn + name → values it has held
  const returned = new Map<string, string[]>();  // fn → values it has returned
  const runs = new Map<number, number>();
  const counted = new Set<number>();
  for (const s of t.steps) {
    if (s.ev === 'line') runs.set(s.line, (runs.get(s.line) ?? 0) + 1);
    const fn = topFrame(s).fn;
    if (s.ev === 'return' && s.ret) push(returned, fn, show(t, s, s.ret));
    for (const [k, v] of varsOf(t, s)) push(history, `${fn} ${k}`, v);
  }

  t.steps.forEach((s, i) => {
    if (s.ev !== 'line') return;
    const info = t.lines[s.line];
    if (!info || info.kind === 'def') return;
    const after = t.steps[i + 1];
    if (!after) return;
    const frame = topFrame(s);
    const base = { at: i, line: s.line };

    // The line that crashes.
    if (after.ev === 'error' && after.line === s.line && t.error) {
      const type = t.error.type;
      const others = ['IndexError', 'TypeError', 'KeyError', 'ZeroDivisionError', 'NameError'].filter(x => x !== type);
      out.push({
        ...base, kind: 'error', reveal: i + 1, code: false,
        ask: `Line ${s.line} is about to run. What happens?`,
        right: `It stops with ${type}`,
        wrong: ['It runs normally', `It stops with ${others[0]}`, `It stops with ${others[1]}`],
        why: `Python stopped here: ${type}${t.error.message ? `, ${t.error.message}` : ''}.`,
      });
      return;
    }

    // How often a loop body runs. Asked once, the first time the loop is reached.
    if ((info.kind === 'for' || info.kind === 'while') && info.body && info.body[0] !== s.line && !counted.has(s.line) && !t.truncated && !t.error) {
      counted.add(s.line);
      const n = runs.get(info.body[0]) ?? 0;
      if (n > 0 && n <= 40 && t.lines[info.body[0]]?.kind !== 'def') {
        const header = runs.get(s.line) ?? 0;
        out.push({
          ...base, kind: 'count', reveal: i, code: false,
          ask: `In the whole run, how many times will line ${info.body[0]} run?`,
          right: times(n),
          wrong: [header, n + 1, n - 1, n + 2, n * 2].filter(x => x !== n && x > 0).map(times),
          why: `Line ${info.body[0]} ran ${times(n)} by the time the program finished.`,
        });
      }
    }

    const j = nextInFrame(t, i);
    if (j < 0) return;
    const later = t.steps[j];

    // Which way a condition goes.
    if ((info.kind === 'if' || info.kind === 'while') && info.body && info.body[0] !== s.line) {
      if (later.ev !== 'line') return;
      const taken = later.line >= info.body[0] && later.line <= info.body[1];
      const loop = info.kind === 'while';
      const yes = `True, so line ${info.body[0]} runs next`;
      const no = info.else ? `False, so line ${info.else} runs next` : loop ? 'False, so the loop ends' : 'False, so the block is skipped';
      out.push({
        ...base, kind: 'branch', reveal: j, code: false,
        ask: `Is \`${info.test}\` true right now?`,
        right: taken ? yes : no, wrong: [taken ? no : yes],
        why: `It was ${taken ? 'true' : 'false'}, and Python went to line ${later.line}.`,
      });
      return;
    }

    // What a call hands back.
    if (info.kind === 'return') {
      if (later.ev !== 'return' || !later.ret || info.plain) return;
      const right = show(t, later, later.ret);
      const local = [...varsOf(t, s).values()];
      out.push({
        ...base, kind: 'return', reveal: j, code: true,
        ask: `What does this call to \`${frame.fn}\` return?`,
        right, wrong: [...unique(returned.get(frame.fn) ?? []), ...nearby(right), ...local],
        why: `\`${frame.fn}\` returned \`${right}\`.`,
      });
      return;
    }

    // What a line changes.
    if (info.kind !== 'assign' && info.kind !== 'expr') return;
    if (later.ev === 'error') return;
    const before = varsOf(t, s);
    const now = varsOf(t, later);
    for (const [name, right] of now) {
      const old = before.get(name);
      if (old === right) continue;
      const hidden = !info.names.includes(name);
      if (name === 'self' || (hidden && old === undefined)) continue;
      if (!hidden && info.plain) continue;
      const seen = unique(history.get(`${frame.fn} ${name}`) ?? []);
      out.push({
        ...base, kind: hidden ? 'alias' : 'value', reveal: j, code: true,
        ask: hidden
          ? `Line ${s.line} never mentions \`${name}\`. What is \`${name}\` after it runs?`
          : `After line ${s.line} runs, what is \`${name}\`?`,
        right, wrong: [...(old !== undefined ? [old] : []), ...nearby(right), ...seen],
        why: hidden
          ? `\`${name}\` became \`${right}\`. ${sharedWith(t, s, name)}`
          : `\`${name}\` ${old === undefined ? 'is' : 'became'} \`${right}\`.`,
      });
    }
  });
  return out.filter(d => src[d.line - 1] !== undefined);
}

function sharedWith(t: Trace, s: Step, name: string): string {
  const frame = topFrame(s);
  const mine = frame.vars.find(v => v[0] === name)?.[1];
  if (mine && 'id' in mine) {
    const other = frame.vars.find(([k, v]) => k !== name && 'id' in v && v.id === mine.id);
    if (other) return `\`${name}\` and \`${other[0]}\` are two names for one ${deref(t, s, mine)?.type ?? 'object'}.`;
  }
  return 'It shares data with something this line changed.';
}

const unique = (xs: string[]) => [...new Set(xs)];
function push(m: Map<string, string[]>, k: string, v: string) {
  const list = m.get(k);
  if (list) list.push(v); else m.set(k, [v]);
}

/** Adds shuffled options, or drops the question if it can't be made fair. */
function finish(d: Draft, rnd: () => number): Question | null {
  const { right, wrong, ...rest } = d;
  const fits = (x: string) => x.length <= MAX_OPTION && !x.includes('…') && !x.includes('...');
  if (d.code && !fits(right)) return null;
  const pool = unique(wrong).filter(x => x !== right && (!d.code || fits(x)));
  if (!pool.length || (d.kind !== 'branch' && pool.length < 2)) return null;
  const options = [right, ...pool.slice(0, 3)];
  if (d.kind === 'branch') options.sort((a, b) => Number(b.startsWith('True')) - Number(a.startsWith('True')));
  else if (d.kind === 'count') options.sort((a, b) => parseInt(a) - parseInt(b));
  else for (let i = options.length - 1; i > 0; i--) {
    const k = Math.floor(rnd() * (i + 1));
    [options[i], options[k]] = [options[k], options[i]];
  }
  return { ...rest, options, answer: options.indexOf(right) };
}

/** Picks a short, varied set and puts it in the order the program reaches it. */
export function makeQuestions(t: Trace, source: string): Question[] {
  const rnd = random(source);
  const pool = drafts(t, source).map(d => finish(d, rnd)).filter(q => q !== null);
  const picked: Question[] = [];
  const score = (q: Question) => {
    const sameLine = picked.filter(p => p.line === q.line).length;
    const sameKind = picked.filter(p => p.kind === q.kind).length;
    const visit = pool.filter(p => p.line === q.line && p.at < q.at).length;
    const crowded = picked.some(p => p.at === q.at) ? 20 : 0;
    // The second visit to a line is a better test than the first; later ones are repetition.
    return WEIGHT[q.kind] - sameLine * 4 - sameKind * 1.5 - crowded + (visit === 1 ? 1 : visit > 3 ? -1 : 0);
  };
  while (picked.length < MAX_QUESTIONS) {
    let best: Question | null = null;
    let top = 0;
    for (const q of pool) {
      if (picked.includes(q)) continue;
      const v = score(q);
      if (v > top) { top = v; best = q; }
    }
    if (!best) break;
    picked.push(best);
  }
  return picked.sort((a, b) => a.at - b.at);
}
