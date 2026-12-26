import type { PoolObj, Step, Trace, Val } from './types';

export const deref = (t: Trace, s: Step, v: Val): PoolObj | null =>
  'id' in v ? t.pool[s.heap[v.id]] ?? null : null;

/** Writes a value the way Python would print it. */
export function show(t: Trace, s: Step, v: Val, seen: number[] = []): string {
  if (!('id' in v)) return v.r;
  if (seen.includes(v.id)) return '…';
  const o = deref(t, s, v);
  if (!o) return '…';
  const next = [...seen, v.id];
  const more = (shown: number) => (o.n > shown ? ', …' : '');
  if (o.k === 'dict') {
    const body = o.pairs!.map(([k, x]) => `${show(t, s, k, next)}: ${show(t, s, x, next)}`).join(', ') + more(o.pairs!.length);
    return o.type === 'dict' ? `{${body}}` : `${o.type}({${body}})`;
  }
  if (o.k === 'object') {
    const body = o.pairs!.map(([k, x]) => `${show(t, s, k, next).slice(1, -1)}=${show(t, s, x, next)}`).join(', ');
    return `${o.type}(${body})`;
  }
  const items = o.items!.map(x => show(t, s, x, next));
  const body = items.join(', ') + more(items.length);
  if (o.k === 'tuple') return items.length === 1 ? `(${body},)` : `(${body})`;
  if (o.k === 'set') return items.length ? `{${body}}` : 'set()';
  return o.type === 'list' ? `[${body}]` : `${o.type}([${body}])`;
}

export const topFrame = (s: Step) => s.frames[s.frames.length - 1];

/** Every variable in the running frame, written out. */
export function varsOf(t: Trace, s: Step): Map<string, string> {
  return new Map((topFrame(s)?.vars ?? []).map(([k, v]) => [k, show(t, s, v)]));
}
