'use client';
import { useRef, useState } from 'react';
import { TrackScene } from '@/components/world/scene';
import { EXAMPLES } from '@/engine/examples';
import { loadRecorded } from '@/engine/recorded';
import { shapeOf } from '@/engine/shape';
import { courseOf } from '@/engine/track';
import { shareImage } from './share';

/** Photographs every example's own run, and the picture for shared links. See the README beside this file. */
export default function Stills() {
  const box = useRef<HTMLDivElement>(null);
  const [log, setLog] = useState('');
  const shoot = async () => {
    for (const [i, e] of EXAMPLES.entries()) {
      const t = await loadRecorded(e.slug);
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'width:960px;height:600px;display:block';
      box.current!.replaceChildren(canvas);
      const scene = new TrackScene(canvas, courseOf(shapeOf(t), false), { broken: false, calls: [], still: true, light: false });
      const n = t.steps.length;
      const step = Math.round(n * (n > 40 ? 0.62 : 0.72));
      scene.snapshot(step, 0, 0.3, 0.5);
      await new Promise(r => setTimeout(r, 60));
      const image = scene.snapshot(step, 0.5 + i * 1.3, 0.26 + (i % 3) * 0.09, n > 40 ? 0.62 : 0.66);
      await fetch('/dev-stills/save', { method: 'POST', body: JSON.stringify({ slug: e.slug, image }) });
      scene.dispose();
      setLog(l => `${l} ${e.slug}`);
    }
    await fetch('/dev-stills/save', { method: 'POST', body: JSON.stringify({ slug: 'share', image: await shareImage(box.current!) }) });
    setLog(l => `${l} done`);
  };
  return <main style={{ padding: 100 }}><button className="btn" onClick={shoot}>Shoot</button><p id="log">{log}</p><div ref={box} /></main>;
}
