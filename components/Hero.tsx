'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { explain } from '@/engine/explain';
import { colorVars, tokenize } from '@/engine/highlight';
import type { Trace } from '@/engine/types';
import { Rich } from './Rich';
import { World, type Insets, type View } from './world/World';

/** The homepage opening: a real recorded run, playing on its own. */
export function Hero({ trace: t, source, slug }: { trace: Trace; source: string; slug: string }) {
  const colors = useMemo(() => colorVars(t), [t]);
  const lines = useMemo(() => tokenize(source, colors), [source, colors]);
  const [at, setAt] = useState(0);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>('chase');
  const [insets, setInsets] = useState<Insets>();
  const last = t.steps.length - 1;

  useEffect(() => {
    if (!ready || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setTimeout(() => setAt(a => (a >= last ? 0 : a + 1)), at === 0 ? 1800 : at === last ? 4500 : 950);
    return () => clearTimeout(id);
  }, [at, last, ready]);
  useEffect(() => {
    const size = () => setInsets(window.innerWidth >= 1000 ? { left: window.innerWidth * 0.36, right: 0, top: 70, bottom: 170 } : { left: 0, right: 0, top: 0, bottom: 0 });
    size();
    window.addEventListener('resize', size);
    return () => window.removeEventListener('resize', size);
  }, []);

  // The line that just ran, which is the one the sentence is about.
  const line = t.steps[Math.max(at - 1, 0)].line;
  return (
    <section className="hero">
      <div className="hero-world"><World trace={t} at={at} colors={colors} view={view} insets={insets} onReady={() => setReady(true)} label="A steel ball rolling along a track that follows a real run of a recursive Fibonacci program." /></div>
      <div className="hero-text">
        <h1>See exactly what your code does</h1>
        <p>Paste any Python program. Watch it run, read every step in plain English, then find what breaks it and what slows it down.</p>
        <div className="hero-go">
          <Link className="btn btn-main btn-big" href="/lab">Paste your code</Link>
          <Link className="btn btn-big" href={`/lab#${slug}`}>Open this example</Link>
        </div>
        <ul className="ticks"><li>Free, no sign-up</li><li>Runs in your browser</li><li>Checked against the real run</li></ul>
      </div>
      <div className="hero-now panel">
        <div className="hero-line"><span className="ln">{line}</span><code>{lines[line - 1].map((k, j) => <span key={j} className={k.cls} style={k.color ? { color: k.color } : undefined}>{j ? k.text : k.text.trimStart()}</span>)}</code></div>
        <p><Rich text={explain(t, at)} colors={colors} /></p>
        <div className="segments" role="group" aria-label="Camera">
          {([['chase', 'Follow'], ['seat', 'On the track'], ['orbit', 'Whole run']] as [View, string][]).map(([v, name]) => <button type="button" key={v} aria-pressed={view === v} onClick={() => setView(v)}>{name}</button>)}
        </div>
      </div>
    </section>
  );
}
