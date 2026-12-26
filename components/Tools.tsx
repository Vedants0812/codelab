'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { explain, plainError } from '@/engine/explain';
import { speedOf } from '@/engine/speed';
import type { Attempt, BreakResult, GrowResult, Trace } from '@/engine/types';
import { Rich } from './Rich';

/** The whole run, written out in plain English. */
export function Story({ trace: t, at, colors, onSeek }: { trace: Trace; at: number; colors: Map<string, string>; onSeek: (i: number) => void }) {
  const lines = useMemo(() => t.steps.map((_, i) => explain(t, i)), [t]);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const box = list.current?.closest<HTMLElement>('.side-body');
    const el = list.current?.children[at] as HTMLElement | undefined;
    if (box && el && box.scrollHeight > box.clientHeight) box.scrollTop = el.offsetTop - box.clientHeight / 3;
  }, [at]);
  return (
    <ol className="story" ref={list}>
      {lines.map((text, i) => (
        <li key={i}>
          <button type="button" aria-current={i === at || undefined} onClick={() => onSeek(i)}>
            <span className="story-n">Line {t.steps[Math.max(i - 1, 0)].line}</span>
            <span><Rich text={text} colors={colors} /></span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** Loads a tool's result, from the recording for an example or by running the code. */
export function useProbe<T>(load: () => Promise<T>): T | null {
  const [got, setGot] = useState<T | null>(null);
  const once = useRef(load);
  useEffect(() => { let live = true; once.current().then(r => live && setGot(r)); return () => { live = false; }; }, []);
  return got;
}

const broke = (a: Attempt) => !!a.error || a.endless;

export function BreakIt({ result, onReplay }: { result: BreakResult | null; onReplay?: (code: string, title: string) => void }) {
  if (!result) return <p className="working" role="status">Throwing strange inputs at your code…</p>;
  if (!result.ok) return <p>{result.why} For example, <code>print(average([70, 90]))</code>.</p>;
  const bad = result.tries.filter(broke);
  const tries = [...bad, ...result.tries.filter(a => !broke(a))];
  return (
    <div className="tool">
      <h3>{bad.length ? `${bad.length} of ${tries.length} strange inputs broke it` : `Nothing broke it in ${tries.length} tries`}</h3>
      <p>{bad.length ? 'Decide if your code should handle these. An examiner may well try them.' : 'Still check the answers below are the ones you’d want.'}</p>
      <ul className="tries">
        {tries.map((a, i) => (
          <li key={i} data-bad={broke(a)}>
            <h4>{a.what}</h4>
            <code className="call">{a.call}</code>
            {a.error && <p><strong>{a.error.type} on line {a.error.line}.</strong> {plainError(a.error.type)}</p>}
            {a.endless && <p><strong>Stopped.</strong> It was still going after 20,000 lines.</p>}
            {!broke(a) && <p>Gives <code>{a.result}</code></p>}
            {a.changed.length > 0 && <p>It also changed the <code>{a.changed[0]}</code> you passed in.</p>}
            {broke(a) && a.replay && onReplay && <button type="button" className="btn btn-main btn-small" onClick={() => onReplay(a.replay!, a.call)}>Replay this crash</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

const count = (n: number) => n.toLocaleString('en-IN');

export function TimeIt({ result }: { result: GrowResult | null }) {
  if (!result) return <p className="working" role="status">Running your code on bigger and bigger inputs…</p>;
  if (!result.ok) return <p>{result.why}</p>;
  const { unit } = result;
  const { growth, from, to, big, wait, say } = speedOf(result.points, unit);
  const size = (n: number) => (unit === 'number' ? `the number ${count(n)}` : `${count(n)} ${unit}`);
  return (
    <div className="tool">
      <h3>{growth.name}</h3>
      <p className="speed-say">{growth.meaning}</p>
      <dl className="facts">
        <div><dt>With {size(from.n)}</dt><dd>ran {count(from.steps)} lines</dd></div>
        <div><dt>With {size(to.n)}</dt><dd>ran {count(to.steps)} lines</dd></div>
        <div><dt>With {size(big)}</dt><dd>would take {wait}</dd></div>
      </dl>
      <h4>If an interviewer asks</h4>
      <p>“It’s <strong>{growth.big}</strong>. {say}”</p>
      <p className="small">Lines were counted by running <code>{result.name}</code>. The last time is an estimate for a normal laptop. Work hidden inside built-in tools like <code>sorted()</code> or <code>in</code> isn’t counted, so check for those yourself.</p>
    </div>
  );
}
