'use client';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { explain, plainError } from '@/engine/explain';
import { colorVars, tokenize } from '@/engine/highlight';
import { makeQuestions } from '@/engine/questions';
import { loadProbes } from '@/engine/recorded';
import { score } from '@/engine/report';
import { breakIt, compare, grow } from '@/engine/runner';
import type { Trace } from '@/engine/types';
import { CodeLines } from './CodeLines';
import { Memory } from './Memory';
import { Rich } from './Rich';
import { BreakIt, CompareIt, Story, TimeIt, useProbe, type Rival } from './Tools';
import { World, type Insets, type View } from './world/World';

const ROW = 28;
export type Tool = 'watch' | 'explain' | 'quiz' | 'break' | 'time' | 'compare';
/** Where to come back to after replaying one input. */
export interface Back { tool: Tool; rival?: Rival }
const TOOLS: [Tool, string][] = [['watch', 'Watch'], ['explain', 'Explain'], ['quiz', 'Quiz me'], ['break', 'Break it'], ['time', 'Time it'], ['compare', 'Compare']];
const VIEWS: [View, string][] = [['chase', 'Follow'], ['seat', 'On the track'], ['orbit', 'Whole run']];
const PACE = { slow: 1700, normal: 750, fast: 170 };

const media = (query: string) => {
  const on = (cb: () => void) => { const m = window.matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
  return () => useSyncExternalStore(on, () => window.matchMedia(query).matches, () => false);
};
const useWide = media('(min-width: 1000px)');

interface Props {
  title: string;
  source: string;
  trace: Trace;
  stdin: string;
  /** Set for a built-in example, whose tool results are already recorded. */
  slug?: string;
  /** Another version of the program to offer in Compare. */
  against?: { about: string; code: string };
  back?: Back;
  actions: ReactNode;
  share: (picks: number[]) => ReactNode;
  onReplay: (code: string, title: string, back: Back) => void;
}

/** One run of a program, played back, with six ways to look at it. */
export function Player({ title, source, trace: t, stdin, slug, against, back, actions, share, onReplay }: Props) {
  const all = useMemo(() => makeQuestions(t, source), [t, source]);
  const colors = useMemo(() => colorVars(t), [t]);
  const lines = useMemo(() => tokenize(source, colors), [source, colors]);
  const last = t.steps.length - 1;
  const wide = useWide();

  const [tool, setTool] = useState<Tool>(back?.tool ?? 'watch');
  const [rival, setRival] = useState<Rival>(back?.rival ?? { text: against?.code ?? '', result: null });
  const [view, setView] = useState<View>('chase');
  const [pace, setPace] = useState<keyof typeof PACE>('normal');
  const [picks, setPicks] = useState<number[]>(() => all.map(() => -1));
  const [at, setAt] = useState(0);
  const [answered, setAnswered] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const codeBox = useRef<HTMLDivElement>(null);

  const quiz = tool === 'quiz' && all.length > 0;
  const open = quiz ? picks.indexOf(-1) : -1;
  const gate = open >= 0 ? all[open].at : last;
  const asking = quiz ? answered ?? (open >= 0 && at === gate ? open : null) : null;
  const step = t.steps[at];
  const done = quiz && open < 0 && answered === null && at === last;

  const go = useCallback((i: number) => setAt(Math.min(Math.max(i, 0), gate)), [gate]);
  const seek = useCallback((i: number) => { setPlaying(false); setAnswered(null); go(i); }, [go]);

  // Start shortly after the track appears, unless the visitor prefers less motion.
  useEffect(() => {
    if (!ready || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setTimeout(() => setPlaying(true), 1200);
    return () => clearTimeout(id);
  }, [ready]);

  useEffect(() => {
    if (!playing) return;
    const wait = at >= gate ? 0 : Math.max(Math.min(PACE[pace], (PACE[pace] * 120) / t.steps.length), 60);
    const id = setTimeout(() => (at >= gate ? setPlaying(false) : go(at + 1)), wait);
    return () => clearTimeout(id);
  }, [playing, at, gate, go, pace, t]);

  // Keep the running line in view without moving the page.
  useEffect(() => {
    const box = codeBox.current;
    if (!box) return;
    const top = (step.line - 1) * ROW;
    if (top < box.scrollTop + ROW || top > box.scrollTop + box.clientHeight - ROW * 2) box.scrollTop = top - box.clientHeight / 2;
  }, [step.line]);

  const pick = useCallback((option: number) => {
    if (open < 0 || answered !== null || at !== gate) return;
    setPicks(p => p.map((v, i) => (i === open ? option : v)));
    setAnswered(open);
    setPlaying(false);
  }, [open, answered, at, gate]);
  const resume = useCallback(() => { setAnswered(null); setPlaying(true); }, []);
  const toggle = useCallback(() => {
    if (answered !== null) return resume();
    if (!playing && at === last) setAt(0);
    setPlaying(p => !p);
  }, [answered, resume, playing, at, last]);

  const choose = (next: Tool) => {
    setTool(next); setAnswered(null);
    if (next === 'quiz' && all.length > 0) {
      const to = picks.indexOf(-1);
      if (to >= 0) { setAt(a => (to ? Math.min(a, all[to].at) : 0)); setPlaying(true); }
    }
  };
  const again = () => { setPicks(all.map(() => -1)); setAnswered(null); setAt(0); setPlaying(true); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, select, textarea, button, a, [contenteditable]')) return;
      if (e.key === 'ArrowRight') seek(at + 1);
      else if (e.key === 'ArrowLeft') seek(at - 1);
      else if (e.key === ' ') toggle();
      else if (/^[1-4]$/.test(e.key) && open >= 0 && Number(e.key) <= all[open].options.length) pick(Number(e.key) - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [at, seek, toggle, pick, open, all]);

  // On a phone the question opens below the track, so bring it into view.
  const askBox = useRef<HTMLDivElement>(null);
  const waiting = asking !== null || done;
  useEffect(() => {
    if (waiting && at > 0 && !wide) askBox.current?.scrollIntoView({ block: 'nearest' });
    // Only when a question or an answer appears, not on every step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, asking, answered]);

  const insets = useMemo<Insets>(() => {
    if (!wide) return { left: 0, right: 0, top: 0, bottom: 0 };
    return { left: 430, right: 400, top: 40, bottom: 150 };
  }, [wide]);

  const q = asking === null ? null : all[asking];
  const out = t.output.slice(0, step.out);
  const blocked = open >= 0 && at === gate && answered === null;

  return (
    <div className="run">
      <World trace={t} at={at} colors={colors} view={view} insets={insets} ahead={!quiz} onReady={() => setReady(true)} label={`A steel ball on a track that follows this run. It’s at step ${at + 1} of ${last + 1}, on line ${step.line}.`} />

      <section className="run-code" aria-label="Code">
        <div className="run-title"><h1>{title}</h1>{actions}</div>
        <div className="code-box" ref={codeBox} tabIndex={0} role="group" aria-label="Program">
          <CodeLines lines={lines} now={step.ev === 'end' ? null : step.line} error={step.ev === 'error'} />
        </div>
        {out && <div className="output"><h2>Printed so far</h2><pre>{out}</pre></div>}
      </section>

      <div className="run-views">
        <div className="segments" role="group" aria-label="Camera">
          {VIEWS.map(([v, name]) => <button type="button" key={v} aria-pressed={view === v} onClick={() => setView(v)}>{name}</button>)}
        </div>
      </div>

      <section className="run-bar" aria-label="Playback">
        <p className="caption" aria-live={playing ? 'off' : 'polite'}>{at > 0 && <span className="caption-line">Line {t.steps[at - 1].line}</span>}<Rich text={explain(t, at)} colors={colors} /></p>
        <div className="transport">
          <button type="button" className="btn-icon" onClick={() => seek(at - 1)} disabled={at === 0} aria-label="Back one step"><Icon d="M15 5 8 12l7 7" /></button>
          <button type="button" className="btn-icon btn-play" onClick={toggle} disabled={blocked} aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <Icon d="M8 5v14M16 5v14" /> : <Icon d="M8 5l11 7-11 7z" fill />}
          </button>
          <button type="button" className="btn-icon" onClick={() => seek(at + 1)} disabled={at >= gate} aria-label="Forward one step"><Icon d="M9 5l7 7-7 7" /></button>
          <input type="range" min={0} max={last} value={at} onChange={e => seek(Number(e.target.value))} aria-label="Step" aria-valuetext={`Step ${at + 1} of ${last + 1}, line ${step.line}`} />
          <span className="count">{at + 1} of {last + 1}</span>
          <select value={pace} onChange={e => setPace(e.target.value as keyof typeof PACE)} aria-label="Speed">
            <option value="slow">Slow</option><option value="normal">Normal</option><option value="fast">Fast</option>
          </select>
        </div>
      </section>

      <section className="run-side" aria-label="Tools">
        <div className="tabs" role="group" aria-label="Choose a tool">
          {TOOLS.map(([k, name]) => <button type="button" key={k} aria-pressed={tool === k} onClick={() => choose(k)}>{name}</button>)}
        </div>
        <div className="side-body" data-tool={tool} tabIndex={0} role="group" aria-label={TOOLS.find(([k]) => k === tool)![1]}>
          {step.ev === 'error' && t.error && <p className="crash"><strong>{t.error.type} on line {t.error.line}.</strong> {plainError(t.error.type)}<br /><code>{t.error.message}</code></p>}
          {at === last && t.truncated && <p className="crash"><strong>Stopped after {last + 1} steps.</strong> This may be a loop that never ends. Look at what its condition checks.</p>}

          {tool === 'watch' && <Memory trace={t} at={at} colors={colors} />}
          {tool === 'explain' && <Story trace={t} at={at} colors={colors} onSeek={seek} />}
          {tool === 'break' && <Break {...{ source, stdin, slug }} onReplay={(c, name) => onReplay(c, name, { tool, rival })} />}
          {tool === 'time' && <Time {...{ source, stdin, slug }} />}
          {tool === 'compare' && (
            <CompareIt
              rival={rival} about={rival.text === against?.code ? against.about : undefined} onChange={setRival}
              onCompare={async text => (slug && text === against?.code && (await loadProbes())[slug].compare) || compare(source, text, stdin)}
              onReplay={(c, name) => onReplay(c, name, { tool, rival })}
            />
          )}

          {tool === 'quiz' && !all.length && <p>There’s nothing to ask about this one. Try a program with a loop, a function or an if.</p>}
          {quiz && !q && !done && <p className="working">Keep watching. It stops when there’s a question.</p>}
          {q && asking !== null && (
            <div className="ask" key={asking} ref={askBox}>
              <p className="ask-n">Question {asking + 1} of {all.length}</p>
              <h2><Rich text={q.ask} colors={colors} /></h2>
              <div className="options">
                {q.options.map((o, i) => {
                  const state = answered === null ? undefined : i === q.answer ? 'right' : i === picks[asking] ? 'wrong' : 'rest';
                  return (
                    <button type="button" key={o} data-state={state} disabled={answered !== null} onClick={() => pick(i)} className={q.code ? 'mono' : undefined}>
                      {o}{state === 'right' && <Icon d="M5 12.5l4.5 4.5L19 7.5" label="Correct answer" />}{state === 'wrong' && <Icon d="M6 6l12 12M18 6L6 18" label="Your answer" />}
                    </button>
                  );
                })}
              </div>
              {answered !== null && (
                <div className="why" role="status">
                  <p><strong>{picks[asking] === q.answer ? 'Right.' : 'Not quite.'}</strong> <Rich text={q.why} colors={colors} /></p>
                  <button type="button" className="btn btn-main" onClick={resume} autoFocus>Keep going</button>
                </div>
              )}
            </div>
          )}
          {done && (
            <div className="ask" ref={askBox}>
              <h2>You predicted {score(all, picks)} of {all.length} correctly</h2>
              {share(picks)}
              <button type="button" className="link" onClick={again}>Start again</button>
            </div>
          )}
          {quiz && <Memory trace={t} at={at} colors={colors} />}
        </div>
      </section>
    </div>
  );
}

interface ProbeProps { source: string; stdin: string; slug?: string; onReplay?: (code: string, title: string) => void }
function Break({ source, stdin, slug, onReplay }: ProbeProps) {
  return <BreakIt result={useProbe(() => (slug ? loadProbes().then(p => p[slug].break) : breakIt(source, stdin)))} onReplay={onReplay} />;
}
function Time({ source, stdin, slug }: ProbeProps) {
  return <TimeIt result={useProbe(() => (slug ? loadProbes().then(p => p[slug].grow) : grow(source, stdin)))} />;
}

export function Icon({ d, fill, label }: { d: string; fill?: boolean; label?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d={d} />
    </svg>
  );
}
