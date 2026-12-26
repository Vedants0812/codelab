'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { EXAMPLES, type Example } from '@/engine/examples';
import { loadRecorded } from '@/engine/recorded';
import { trace, warm } from '@/engine/runner';
import { canShare, decode, encode } from '@/engine/share';
import type { PyError, Trace } from '@/engine/types';
import { ExampleCard } from './ExampleCard';
import { Player, type Back } from './Player';
import { Rich } from './Rich';

const Editor = dynamic(() => import('./Editor'), { ssr: false, loading: () => <div className="editor" /> });
const DRAFT = 'codelab:draft';

type Run = { key: number; title: string; source: string; trace: Trace; slug?: string; back?: Back; from?: Run };

export function Lab() {
  const [code, setCode] = useState('');
  const [stdin, setStdin] = useState('');
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PyError | null>(null);
  const [uncalled, setUncalled] = useState<Trace['uncalled'][number] | null>(null);

  const openExample = useCallback(async (e: Example) => {
    setCode(e.code); setStdin(''); setError(null); setUncalled(null);
    const t = await loadRecorded(e.slug);
    setRun({ key: Date.now(), title: e.title, source: e.code, trace: t, slug: e.slug });
    window.scrollTo(0, 0);
  }, []);

  // Open what the link asks for, or pick up the last draft.
  useEffect(() => {
    const open = async () => {
      const hash = window.location.hash.slice(1);
      const example = EXAMPLES.find(e => e.slug === hash);
      if (example) return openExample(example);
      const shared = hash.startsWith('c=') ? await decode(hash.slice(2)) : null;
      setRun(null);
      if (shared) { setCode(shared.code); setStdin(shared.stdin); }
      else { try { setCode(c => c || localStorage.getItem(DRAFT) || ''); } catch { /* storage is off */ } }
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, [openExample]);

  const edit = (v: string) => {
    setCode(v); setError(null); setUncalled(null);
    warm().catch(() => {});
    try { localStorage.setItem(DRAFT, v); } catch { /* storage is off */ }
  };

  const start = async () => {
    if (busy) return;
    if (!code.trim()) { setError({ type: 'Nothing to run', message: 'Paste some Python, or open an example.', line: 0 }); return; }
    setBusy(true); setError(null); setUncalled(null);
    const t = await trace(code, stdin);
    setBusy(false);
    if (!t.ok) { setError(t.error); return; }
    if (t.functions > 0 && t.uncalled.length === t.functions && !t.error) { setUncalled(t.uncalled[0]); return; }
    if (!t.steps.length) { setError({ type: 'Nothing to replay', message: 'This code has no lines that run.', line: 0 }); return; }
    const known = EXAMPLES.find(e => e.code === code);
    setRun({ key: Date.now(), title: known?.title ?? 'Your code', source: code, trace: t, slug: known?.slug });
    window.scrollTo(0, 0);
  };

  const back = () => { setRun(null); if (window.location.hash) history.replaceState(null, '', '/lab'); };

  // Replays one input on its own, and remembers where to come back to.
  const replay = async (source: string, title: string, back: Back) => {
    const t = await trace(source, '');
    if (t.ok) setRun(from => ({ key: Date.now(), title, source, trace: t, from: from ? { ...from, back } : undefined }));
  };

  if (run) return (
    <main id="main">
      <Player
        key={run.key} title={run.title} source={run.source} trace={run.trace} stdin={stdin} slug={run.slug} back={run.back}
        against={EXAMPLES.find(e => e.slug === run.slug)?.against} onReplay={replay}
        actions={run.from
          ? <button type="button" className="btn" onClick={() => setRun({ ...run.from!, key: Date.now() })}>Back to your program</button>
          : <button type="button" className="btn" onClick={back}>Edit code</button>}
        share={picks => <Share code={run.source} stdin={run.from ? '' : stdin} picks={picks} />}
      />
    </main>
  );

  const needsInput = /\binput\s*\(/.test(code);
  return (
    <main className="lab" id="main">
      <div className="lab-edit">
        <section>
          <div><h1>Paste your code</h1><p className="lede">Any Python program, numpy and pandas included, with a call that makes it do something.</p></div>
          <Editor value={code} onChange={edit} onRun={start} />
          {needsInput && (
            <label className="stdin">What to type when the program asks for input, one line each
              <textarea rows={3} value={stdin} onChange={e => setStdin(e.target.value)} spellCheck={false} />
            </label>
          )}
          {error && <p className="crash" role="alert"><strong>{error.type}{error.line > 0 && ` on line ${error.line}`}.</strong> {error.message}</p>}
          {uncalled && (
            <div className="crash" role="alert">
              <p><Rich text={`This code defines \`${uncalled.name}\` but never calls it, so nothing happens when it runs. Add a call with real values at the end.`} /></p>
              <button type="button" className="btn" onClick={() => edit(`${code.trimEnd()}\n\nprint(${uncalled.cls ? `${uncalled.cls}().` : ''}${uncalled.name}(${uncalled.args.join(', ')}))\n`)}>Add the call for me to fill in</button>
            </div>
          )}
          <div className="run-row">
            <button type="button" className="btn btn-main btn-big" onClick={start} disabled={busy}>{busy ? 'Running…' : 'Run it'}</button>
            <p>{busy ? /\b(numpy|pandas)\b/.test(code) ? 'The first run loads Python and its libraries, which can take up to half a minute.' : 'The first run loads Python, which can take a few seconds.' : 'Your code runs in this browser tab. It isn’t uploaded.'}</p>
          </div>
        </section>
        <section className="examples" aria-labelledby="ex">
          <h2 id="ex">Or open an example</h2>
          <ul>
            {EXAMPLES.map(e => (
              <li key={e.slug}><button type="button" onClick={() => openExample(e)}><ExampleCard slug={e.slug} title={e.title} trap={e.trap} small /></button></li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

function Share({ code, stdin, picks }: { code: string; stdin: string; picks: number[] }) {
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => { encode({ code, stdin, picks }).then(h => setLink(`${window.location.origin}/r#${h}`)); }, [code, stdin, picks]);
  if (!canShare(code)) return <p>This program is too long to fit in a link, so its result can’t be shared.</p>;
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); window.prompt('Copy this link', link); }
  };
  return (
    <>
      <p>The link holds your code and your answers. Anyone with it can see both.</p>
      <div className="share">
        <button type="button" className="btn btn-main" onClick={copy} disabled={!link}>{copied ? 'Link copied' : 'Copy result link'}</button>
        <a className="btn" href={link || undefined}>See the result</a>
      </div>
    </>
  );
}
