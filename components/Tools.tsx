'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { explain, plainError } from '@/engine/explain';
import { speedOf } from '@/engine/speed';
import type { Attempt, BreakResult, CompareResult, GrowResult, Trace } from '@/engine/types';
import { Rich } from './Rich';

const Editor = dynamic(() => import('./Editor'), { ssr: false, loading: () => <div className="editor" /> });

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

/** What a call did, as the end of a sentence. */
export function Gave({ a }: { a: Attempt }) {
  if (a.error) return <>stops with <code>{a.error.type}</code> on line {a.error.line}</>;
  if (a.endless) return <>was still going after 20,000 lines</>;
  if (a.printed && a.result === 'None') return <>prints <code>{a.printed}</code></>;
  return <>gives <code>{a.result}</code>{a.printed && <> and prints <code>{a.printed}</code></>}</>;
}

export function BreakIt({ result, onReplay }: { result: BreakResult | null; onReplay?: (code: string, title: string) => void }) {
  if (!result) return <p className="working" role="status">Throwing strange inputs at your code…</p>;
  if (!result.ok) return <p>{result.why} For example, <code>print(average([70, 90]))</code>.</p>;
  const bad = result.tries.filter(broke);
  const tries = [...bad, ...result.tries.filter(a => !broke(a))];
  return (
    <div className="tool">
      <h2>{bad.length ? `${bad.length} of ${tries.length} strange inputs broke it` : `Nothing broke it in ${tries.length} tries`}</h2>
      <p>{bad.length ? 'Decide if your code should handle these. An examiner may well try them.' : 'Still check the answers below are the ones you’d want.'}</p>
      <ul className="tries">
        {tries.map((a, i) => (
          <li key={i} data-bad={broke(a)}>
            <h3>{a.what}</h3>
            <code className="call">{a.call}</code>
            {a.error && <p><strong>{a.error.type} on line {a.error.line}.</strong> {plainError(a.error.type)}</p>}
            {a.endless && <p><strong>Stopped.</strong> It was still going after 20,000 lines.</p>}
            {!broke(a) && <p>It <Gave a={a} /></p>}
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
      <h2>{growth.name}</h2>
      <p className="speed-say">{growth.meaning}</p>
      <dl className="facts">
        <div><dt>With {size(from.n)}</dt><dd>took {count(from.steps)} steps</dd></div>
        <div><dt>With {size(to.n)}</dt><dd>took {count(to.steps)} steps</dd></div>
        <div><dt>With {size(big)}</dt><dd>would take {wait}</dd></div>
      </dl>
      <h3>If an interviewer asks</h3>
      <p>“It’s <strong>{growth.big}</strong>. {say}”</p>
      <p className="small">Steps were counted by running <code>{result.name}</code>, including work hidden inside built-ins such as <code>sorted()</code>, <code>sum()</code> and <code>in</code>. Work inside numpy or pandas isn’t counted. The last time is an estimate for a normal laptop.</p>
    </div>
  );
}

export interface Rival { text: string; result: CompareResult | null }

/** Runs another version of the same function against this one. */
export function CompareIt({ rival, about, onChange, onCompare, onReplay }: {
  rival: Rival;
  about?: string;
  onChange: (r: Rival) => void;
  onCompare: (text: string) => Promise<CompareResult>;
  onReplay: (code: string, title: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const found = useRef<HTMLDivElement>(null);
  const { text, result: r } = rival;
  const go = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    const result = await onCompare(text);
    setBusy(false);
    onChange({ text, result });
    requestAnimationFrame(() => found.current?.scrollIntoView({ block: 'nearest' }));
  };
  return (
    <div className="tool">
      <h2>Compare two versions</h2>
      <p>{about ? `${about}. Compare it with this one, or paste your own.` : 'Paste a friend’s, an AI’s or your own rewrite. Both run on the same inputs, and you see where they disagree.'}</p>
      <Editor value={text} onChange={v => onChange({ text: v, result: null })} onRun={go} label="The other version" hint="Paste the other version here" />
      <button type="button" className="btn btn-main" onClick={go} disabled={busy || !text.trim()}>{busy ? 'Running both…' : 'Compare them'}</button>
      <div ref={found} role="status">{r && (r.ok ? <Verdict r={r} onReplay={onReplay} /> : <p>{r.why}</p>)}</div>
    </div>
  );
}

export function Verdict({ r, onReplay }: { r: Extract<CompareResult, { ok: true }>; onReplay?: (code: string, title: string) => void }) {
  const [mineChanges, theirsChanges] = r.changes;
  const compared = r.tried - r.stuck.length;
  const speed = r.speed && { mine: speedOf(r.speed.mine, r.speed.unit), theirs: speedOf(r.speed.theirs, r.speed.unit) };
  // The biggest size both versions were measured at.
  const at = r.speed?.mine.filter(p => r.speed!.theirs.some(q => q.n === p.n)).at(-1);
  return (
    <div className="tool verdict">
      <h2>{r.different ? `They disagree on ${r.different} of ${compared} inputs` : `Same answer on all ${compared} inputs`}</h2>
      <p>{r.different ? 'Either one is wrong, or the question doesn’t say what should happen here. Start with the first input and work out what the answer should be.' : 'That’s good evidence they do the same job, though testing can never prove it.'}</p>
      {(r.diffs.length > 0 || r.stuck.length > 0) && (
        <ul className="tries">
          {[...r.diffs, ...r.stuck].map((d, i) => (
            <li key={i} data-bad="true">
              <h3><code>{d.mine.call}</code></h3>
              <p>Yours <Gave a={d.mine} /></p>
              <p>The other <Gave a={d.theirs} /></p>
              {i >= r.diffs.length && <p>So this input couldn’t be compared.</p>}
              {onReplay && i < r.diffs.length && d.mine.replay && d.theirs.replay && (
                <div className="pair">
                  <button type="button" className="btn btn-small" onClick={() => onReplay(d.mine.replay!, d.mine.call)}>Replay yours</button>
                  <button type="button" className="btn btn-small" onClick={() => onReplay(d.theirs.replay!, d.theirs.call)}>Replay the other</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {mineChanges !== theirsChanges && <p>{mineChanges ? 'Yours' : 'The other'} also changes the values passed in, and {mineChanges ? 'the other' : 'yours'} leaves them alone.</p>}
      {speed && at && r.speed && (
        <>
          <h3>Which does less work?</h3>
          <dl className="facts">
            <div><dt>Yours</dt><dd>{speed.mine.growth.name}, {speed.mine.growth.big}</dd></div>
            <div><dt>The other</dt><dd>{speed.theirs.growth.name}, {speed.theirs.growth.big}</dd></div>
            <div><dt>With {r.speed.unit === 'number' ? `the number ${count(at.n)}` : `${count(at.n)} ${r.speed.unit}`}</dt><dd>{count(at.steps)} steps against {count(r.speed.theirs.find(q => q.n === at.n)!.steps)}</dd></div>
          </dl>
          <p className="small">This includes work hidden inside built-ins such as <code>sorted()</code> and <code>in</code>.</p>
        </>
      )}
    </div>
  );
}
