'use client';
import { useEffect, useMemo, useState } from 'react';
import { colorVars, tokenize } from '@/engine/highlight';
import { makeQuestions } from '@/engine/questions';
import { markLines, score, type Mark } from '@/engine/report';
import { trace } from '@/engine/runner';
import { decode, encode, type Shared } from '@/engine/share';
import type { Trace } from '@/engine/types';
import { CodeLines } from './CodeLines';
import { Rich } from './Rich';

type State = { s: 'loading' } | { s: 'bad'; why: string } | { s: 'done'; shared: Shared; trace: Trace; retry: string };

const LABEL: Record<Mark, string> = { right: 'Predicted correctly', wrong: 'Got it wrong', ran: 'Not asked about', never: 'Never ran', none: '' };

/** Rebuilds a result from its link by running the code again. */
export function Result() {
  const [state, setState] = useState<State>({ s: 'loading' });
  useEffect(() => {
    let live = true;
    const load = async () => {
      setState({ s: 'loading' });
      const shared = await decode(window.location.hash.slice(1));
      if (!live) return;
      if (!shared) return setState({ s: 'bad', why: 'This link is incomplete. Ask for it again, and check the whole link was copied.' });
      const t = await trace(shared.code, shared.stdin);
      if (!live) return;
      if (!t.ok) return setState({ s: 'bad', why: `${t.error.type}. ${t.error.message}` });
      const retry = `/lab#c=${await encode({ ...shared, picks: [] })}`;
      if (live) setState({ s: 'done', shared, trace: t, retry });
    };
    load();
    window.addEventListener('hashchange', load);
    return () => { live = false; window.removeEventListener('hashchange', load); };
  }, []);

  if (state.s === 'loading') return <main className="result" id="main"><h1>Running the code again to check the answers</h1><p className="lede">This loads Python, so it can take a few seconds.</p></main>;
  if (state.s === 'bad') return <main className="result" id="main"><h1>This result can’t be opened</h1><p className="lede">{state.why}</p><p><a className="btn btn-main" href="/lab">Try your own code</a></p></main>;
  return <Done {...state} />;
}

function Done({ shared, trace: t, retry }: { shared: Shared; trace: Trace; retry: string }) {
  const { code, picks } = shared;
  const qs = useMemo(() => makeQuestions(t, code), [t, code]);
  const colors = useMemo(() => colorVars(t), [t]);
  const lines = useMemo(() => tokenize(code, colors), [code, colors]);
  const marks = markLines(t, code, qs, picks);
  const right = score(qs, picks);
  const used = [...new Set(marks)].filter(m => LABEL[m]);
  return (
    <main className="result" id="main">
      <h1>{right} of {qs.length} predictions right</h1>
      <p className="lede">Someone read this program and predicted what it would do. The code was run again just now to check their answers.</p>
      <div className="result-cols">
        <section aria-label="Code">
          <div className="panel marked"><CodeLines lines={lines} marks={marks} titles={LABEL} /></div>
          <ul className="legend">{used.map(m => <li key={m}><i data-mark={m} />{LABEL[m]}</li>)}</ul>
        </section>
        <section aria-label="Answers" className="panel answers-panel">
          <ol className="answers">
            {qs.map((q, i) => {
              const ok = picks[i] === q.answer;
              return (
                <li key={i} data-ok={ok}>
                  <h2><Rich text={q.ask} colors={colors} /></h2>
                  <p>
                    {(picks[i] ?? -1) < 0 ? 'Not answered.' : <>Said <code>{q.options[picks[i]]}</code>{ok ? ', which is right.' : '.'}</>}
                    {!ok && <> The answer was <code>{q.options[q.answer]}</code>.</>}
                  </p>
                </li>
              );
            })}
          </ol>
          <a className="btn btn-main" href={retry}>Try this code yourself</a>
        </section>
      </div>
    </main>
  );
}
