'use client';
import { useState } from 'react';
import type { Question } from '@/engine/questions';
import { Icon } from './Player';
import { Rich } from './Rich';

/** One real question, answerable on the homepage. */
export function MiniQuiz({ q, colors }: { q: Question; colors: [string, string][] }) {
  const [pick, setPick] = useState<number | null>(null);
  const map = new Map(colors);
  return (
    <div className="ask">
      <h3><Rich text={q.ask} colors={map} /></h3>
      <div className="options">
        {q.options.map((o, i) => {
          const state = pick === null ? undefined : i === q.answer ? 'right' : i === pick ? 'wrong' : 'rest';
          return <button type="button" key={o} data-state={state} disabled={pick !== null} onClick={() => setPick(i)} className={q.code ? 'mono' : undefined}>{o}{state === 'right' && <Icon d="M5 12.5l4.5 4.5L19 7.5" label="Correct answer" />}{state === 'wrong' && <Icon d="M6 6l12 12M18 6L6 18" label="Your answer" />}</button>;
        })}
      </div>
      {pick !== null && <div className="why" role="status"><p><strong>{pick === q.answer ? 'Right.' : 'Not quite.'}</strong> <Rich text={q.why} colors={map} /></p></div>}
    </div>
  );
}
