'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { shapeOf } from '@/engine/shape';
import { courseOf } from '@/engine/track';
import type { Trace } from '@/engine/types';
import { show, tableSize, topFrame, varsOf } from '@/engine/values';
import type { Insets, Tag, TrackScene, View } from './scene';

export type { View, Insets } from './scene';

interface Props { trace: Trace; at: number; colors: Map<string, string>; view: View; insets?: Insets; label: string; /** Label calls that are still to come. */ ahead?: boolean; /** Called once the track is on screen, or can't be drawn. */ onReady?: () => void }

/** The variable that changed most recently in the running call. */
function latest(t: Trace, at: number, colors: Map<string, string>): Tag | null {
  const id = topFrame(t.steps[at]).id;
  for (let i = at; i >= Math.max(at - 40, 0); i--) {
    if (topFrame(t.steps[i]).id !== id) continue;
    const old = i && topFrame(t.steps[i - 1]).id === id ? varsOf(t, t.steps[i - 1]) : null;
    if (!old && i !== 0 && topFrame(t.steps[i]).vars.length === 0) return null;
    for (const [k, v] of [...varsOf(t, t.steps[i])].reverse())
      if (k !== 'self' && (!old || old.get(k) !== v)) return { name: k, value: tableSize(t, t.steps[at], topFrame(t.steps[at]).vars.find(x => x[0] === k)?.[1])?.split(' and ')[0] ?? varsOf(t, t.steps[at]).get(k) ?? v, color: colors.get(k) ?? '#eef1f5' };
  }
  return null;
}

/** The 3D track. Everything it shows is also on the page as text. */
export function World({ trace: t, at, colors, view, insets, label, ahead = true, onReady }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<TrackScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(false);
  const course = useMemo(() => courseOf(shapeOf(t), !!t.error), [t]);
  const now = useRef({ at, view, insets, ahead, onReady });
  useEffect(() => { now.current = { at, view, insets, ahead, onReady }; });

  useEffect(() => {
    let live = true;
    let made: TrackScene | null = null;
    const calls = t.steps.flatMap((s, i) => {
      const p = t.steps[i - 1];
      if (!p || s.frames.length <= p.frames.length) return [];
      const f = topFrame(s);
      return [{ step: i, text: `${f.fn}(${f.vars.filter(([k]) => k !== 'self').map(([, v]) => show(t, s, v)).join(', ')})` }];
    });
    Promise.all([import('./scene'), document.fonts?.ready]).then(([m]) => {
      if (!live || !canvas.current) return;
      made = new m.TrackScene(canvas.current, course, {
        broken: !!t.error, calls,
        still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        light: window.matchMedia('(max-width: 800px)').matches,
        drawn: () => { if (live) { setShown(true); now.current.onReady?.(); } },
      });
      made.goTo(now.current.at, true);
      made.setView(now.current.view);
      made.setAhead(now.current.ahead);
      if (now.current.insets) made.setInsets(now.current.insets);
      setScene(made);
    }).catch(() => { if (live) { setFailed(true); now.current.onReady?.(); } });
    return () => { live = false; made?.dispose(); setScene(null); setShown(false); };
  }, [t, course]);

  useEffect(() => { scene?.goTo(at); }, [scene, at]);
  useEffect(() => { scene?.setView(view); }, [scene, view]);
  useEffect(() => { scene?.setAhead(ahead); }, [scene, ahead]);
  useEffect(() => { if (insets) scene?.setInsets(insets); }, [scene, insets]);
  useEffect(() => { scene?.setTag(latest(t, at, colors)); }, [scene, t, at, colors]);

  if (failed) return <p className="world-off">The 3D view needs WebGL, which this browser has turned off. Everything else still works.</p>;
  return (
    <canvas
      ref={canvas} className="world" role="img" aria-label={label} data-ready={shown}
      onPointerDown={e => { if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={e => { if (e.buttons) scene?.drag(e.movementX, e.pointerType === 'mouse' ? e.movementY : 0); }}
    />
  );
}
