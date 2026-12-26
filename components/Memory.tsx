import type { ReactNode } from 'react';
import { depthColor } from '@/engine/shape';
import { deref, show, topFrame, varsOf } from '@/engine/values';
import type { PoolObj, Step, Trace, Val } from '@/engine/types';

interface Props { trace: Trace; at: number; colors: Map<string, string> }

/** What the program is holding in the current step. */
export function Memory({ trace: t, at, colors }: Props) {
  const s = t.steps[at];
  const frame = topFrame(s);
  const prev = t.steps[at - 1];
  const old = prev && topFrame(prev).id === frame.id ? varsOf(t, prev) : null;
  const changed = (name: string, v: Val) => !!old && old.get(name) !== show(t, s, v);
  const color = (n: string) => colors.get(n);

  const chain = chainFrom(t, s);
  const inChain = new Set(chain.flat());
  const pointers = (name: string) =>
    t.pointers.filter(([seq]) => seq === name).flatMap(([, idx]) => {
      const v = frame.vars.find(x => x[0] === idx)?.[1];
      return v && !('id' in v) && /^-?\d+$/.test(v.r) ? [{ name: idx, i: Number(v.r) }] : [];
    });

  // Group names that point at the same object, across every open call.
  const names = new Map<number, string[]>();
  const others = new Map<number, string[]>();
  for (const [name, v] of frame.vars) if ('id' in v) names.set(v.id, [...(names.get(v.id) ?? []), name]);
  for (const f of s.frames.slice(0, -1)) for (const [name, v] of f.vars)
    if ('id' in v && names.has(v.id)) others.set(v.id, [...(others.get(v.id) ?? []), `${name} in ${f.fn || 'the main program'}`]);

  const drawn = new Set<number>();
  const rows: ReactNode[] = [];
  for (const [name, v] of frame.vars) {
    if ('id' in v) {
      if (drawn.has(v.id) || inChain.has(v.id)) continue;
      drawn.add(v.id);
      const o = deref(t, s, v);
      if (name === 'self' && o?.k === 'object' && !o.n) continue;
      const mine = names.get(v.id)!;
      const also = [...new Set(others.get(v.id) ?? [])].slice(0, 2);
      rows.push(
        <div key={name} className="mem-row" data-changed={mine.some(n => changed(n, v))}>
          <div className="mem-names">{mine.map(n => <Name key={n} name={n} color={color(n)} />)}</div>
          <div className="mem-value">
            {o ? <Obj t={t} s={s} o={o} pointers={mine.flatMap(pointers)} color={color} /> : '…'}
            {mine.length > 1 && <p className="mem-note">{mine.length} names, one {o?.type ?? 'object'}</p>}
            {also.length > 0 && <p className="mem-note">Same {o?.type ?? 'object'} as {also.join(' and ')}</p>}
          </div>
        </div>,
      );
      continue;
    }
    const cells = v.t === 'str' && pointers(name).length > 0;
    rows.push(
      <div key={name} className="mem-row" data-changed={changed(name, v)}>
        <div className="mem-names"><Name name={name} color={color(name)} /></div>
        <div className="mem-value">
          {cells ? <Cells values={[...v.r.slice(1, -1)]} pointers={pointers(name)} color={color} /> : <code className="prim">{v.r}</code>}
        </div>
      </div>,
    );
  }

  return (
    <div className="memory">
      <ol className="stack" aria-label="Open calls">
        {s.frames.map((f, i) => {
          const first = f.vars[0];
          const arg = first && !('id' in first[1]) ? ` ${first[0]} = ${first[1].r}` : '';
          if (s.frames.length > 6 && i > 0 && i < s.frames.length - 4) return i === 1 ? <li key={f.id}>{s.frames.length - 5} more</li> : null;
          return (
            <li key={f.id} data-top={i === s.frames.length - 1}>
              <i style={{ background: depthColor(i) }} />{f.fn ? <code>{f.fn}{arg.length < 20 ? arg : ''}</code> : 'Main program'}
            </li>
          );
        })}
      </ol>
      {s.ev === 'return' && s.ret && <p className="returns"><code>{frame.fn}</code> returns <code className="prim">{show(t, s, s.ret)}</code></p>}
      {rows}
      {chain.map((ids, k) => (
        <div className="chain" key={k}>
          {ids.map(id => {
            const o = t.pool[s.heap[id]];
            return (
              <div className="node" key={id}>
                <div className="node-names">{frame.vars.filter(([, v]) => 'id' in v && v.id === id).map(([n]) => <Name key={n} name={n} color={color(n)} />)}</div>
                <div className="node-box">{o.pairs!.filter(([key]) => !isLink(t, s, o, key)).map(([, v], i) => <code key={i}>{show(t, s, v)}</code>)}</div>
              </div>
            );
          })}
          <span className="node-end">None</span>
        </div>
      ))}
      {!rows.length && !chain.length && <p className="empty">No variables yet.</p>}
    </div>
  );
}

const Name = ({ name, color }: { name: string; color?: string }) => <code className="name" style={{ color }}>{name}</code>;

function Obj({ t, s, o, pointers, color }: { t: Trace; s: Step; o: PoolObj; pointers: Pointer[]; color: (n: string) => string | undefined }) {
  if (o.k === 'table') {
    const less = [o.n > o.rows!.length && `${o.n - o.rows!.length} more rows`, o.wide! > o.cols!.length && `${o.wide! - o.cols!.length} more columns`].filter(Boolean);
    return (
      <div className="table" tabIndex={0} role="group" aria-label="Table">
        <table>
          <thead><tr><td />{o.cols!.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
          <tbody>{o.rows!.map((r, i) => <tr key={i}><th scope="row">{o.index![i]}</th>{r.map((v, j) => <td key={j}>{show(t, s, v)}</td>)}</tr>)}</tbody>
        </table>
        {!o.n && <p className="mem-note">No rows</p>}
        {less.length > 0 && <p className="mem-note">and {less.join(', ')}</p>}
      </div>
    );
  }
  if (o.k === 'dict' || o.k === 'object') {
    if (!o.pairs!.length) return <code className="prim">{o.k === 'dict' ? '{}' : `${o.type}()`}</code>;
    return (
      <div className="dict">
        {o.pairs!.map(([k, v], i) => (
          <div key={i}><code>{o.k === 'object' && !('id' in k) ? k.r.slice(1, -1) : show(t, s, k)}</code><code>{show(t, s, v)}</code></div>
        ))}
      </div>
    );
  }
  const items = o.items!;
  if (!items.length) return <code className="prim">{o.k === 'list' ? '[]' : o.k === 'tuple' ? '()' : 'set()'}</code>;
  const grid = items.every(v => deref(t, s, v)?.k === 'list');
  if (grid) return (
    <div className="grid-rows">
      {items.map((v, i) => <Cells key={i} values={deref(t, s, v)!.items!.map(x => show(t, s, x))} pointers={[]} color={color} bare />)}
    </div>
  );
  return <Cells values={items.map(v => show(t, s, v))} pointers={pointers} color={color} bare={o.k === 'set'} more={o.n - items.length} />;
}

interface Pointer { name: string; i: number }
function Cells({ values, pointers, color, bare, more = 0 }: { values: string[]; pointers: Pointer[]; color: (n: string) => string | undefined; bare?: boolean; more?: number }) {
  return (
    <div className="cells">
      {values.map((v, i) => {
        const here = pointers.filter(p => p.i === i || p.i === i - values.length);
        return (
          <div className="cell" key={i} data-hit={here.length > 0}>
            {pointers.length > 0 && <span className="cell-ptr">{here.map(p => <code key={p.name} style={{ color: color(p.name) }}>{p.name}</code>)}</span>}
            <code className="cell-v">{v}</code>
            {!bare && <span className="cell-i">{i}</span>}
          </div>
        );
      })}
      {more > 0 && <span className="mem-note">and {more} more</span>}
    </div>
  );
}

/** Finds linked lists: objects whose `next` field leads to another of the same kind. */
function isLink(t: Trace, s: Step, o: PoolObj, key: Val) {
  return o.k === 'object' && !('id' in key) && key.r === "'next'";
}
function nextId(t: Trace, s: Step, id: number): number | null {
  const o = t.pool[s.heap[id]];
  const link = o?.pairs?.find(([k]) => isLink(t, s, o, k));
  return link && 'id' in link[1] ? link[1].id : null;
}
function chainFrom(t: Trace, s: Step): number[][] {
  const nodes = topFrame(s).vars.flatMap(([, v]) => {
    const o = deref(t, s, v);
    return 'id' in v && o?.pairs?.some(([k]) => isLink(t, s, o, k)) ? [v.id] : [];
  });
  const all = new Set<number>();
  for (const n of nodes) for (let id: number | null = n; id !== null && !all.has(id); id = nextId(t, s, id)) all.add(id);
  const pointed = new Set([...all].map(id => nextId(t, s, id)));
  const used = new Set<number>();
  const out: number[][] = [];
  for (const head of [...[...all].filter(id => !pointed.has(id)), ...all]) {
    const line: number[] = [];
    for (let id: number | null = head; id !== null && !used.has(id); id = nextId(t, s, id)) { used.add(id); line.push(id); }
    if (line.length) out.push(line);
  }
  return out;
}
