import type { Question } from './questions';
import type { Trace } from './types';

export type Mark = 'right' | 'wrong' | 'ran' | 'never' | 'none';

/** One mark per source line: what you got right, wrong, weren't asked, or what never ran. */
export function markLines(t: Trace, source: string, questions: Question[], picks: number[]): Mark[] {
  const ran = new Set(t.steps.map(s => s.line));
  return source.replace(/\n$/, '').split('\n').map((_, i) => {
    const line = i + 1;
    const asked = questions.map((q, k) => ({ q, pick: picks[k] ?? -1 })).filter(x => x.q.line === line && x.pick >= 0);
    if (asked.some(x => x.pick !== x.q.answer)) return 'wrong';
    if (asked.length) return 'right';
    const info = t.lines[line];
    if (ran.has(line)) return 'ran';
    return !info || info.setup || info.kind === 'def' ? 'none' : 'never';
  });
}

export const score = (questions: Question[], picks: number[]) =>
  questions.filter((q, i) => picks[i] === q.answer).length;
