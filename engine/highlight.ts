import { parser } from '@lezer/python';
import type { Trace } from './types';

export interface Token { text: string; cls?: string; color?: string }

const VAR_COLORS = ['#7fb6ff', '#ff9cc4', '#74dcb8', '#c3a8ff', '#f3c66b', '#7fd4ee'];

/** Each variable keeps one colour in the code, in memory and in questions. */
export function colorVars(t: Trace): Map<string, string> {
  const m = new Map<string, string>();
  for (const s of t.steps) for (const f of s.frames) for (const [name] of f.vars)
    if (!m.has(name)) m.set(name, VAR_COLORS[m.size % VAR_COLORS.length]);
  return m;
}

/** Splits source into coloured pieces, one array per line. */
export function tokenize(source: string, colors: Map<string, string>): Token[][] {
  const out: Token[][] = [[]];
  const push = (text: string, extra: Omit<Token, 'text'> = {}) => {
    text.split('\n').forEach((part, i) => {
      if (i) out.push([]);
      if (part) out[out.length - 1].push({ text: part, ...extra });
    });
  };
  const src = source.replace(/\n$/, '');
  let at = 0;
  parser.parse(src).iterate({
    enter(n) {
      if (n.node.firstChild && n.name !== 'String') return;
      if (n.from < at || n.from === n.to) return;
      const text = src.slice(n.from, n.to);
      push(src.slice(at, n.from));
      at = n.to;
      if (n.name === 'VariableName' && colors.has(text)) push(text, { color: colors.get(text) });
      else if (n.name === 'String' || n.name === 'Number') push(text, { cls: 'tok-lit' });
      else if (n.name === 'Comment') push(text, { cls: 'tok-com' });
      else if (n.name === text && /^[a-z]/i.test(text)) push(text, { cls: 'tok-key' });
      else push(text);
      return n.name !== 'String';
    },
  });
  push(src.slice(at));
  return out;
}
