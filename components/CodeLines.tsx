import type { Token } from '@/engine/highlight';

interface Props<M extends string> { lines: Token[][]; now?: number | null; error?: boolean; marks?: M[]; titles?: Record<M, string> }

/** Coloured, numbered code. `now` is the line being run; `marks` tint whole lines. */
export function CodeLines<M extends string>({ lines, now, error, marks, titles }: Props<M>) {
  return (
    <pre className="code">
      {lines.map((toks, i) => (
        <div key={i} className="code-line" data-now={i + 1 === now && !error} data-error={i + 1 === now && error} data-mark={marks?.[i]} title={(marks && titles?.[marks[i]]) || undefined}>
          <span className="ln">{i + 1}</span>
          <span>{toks.map((k, j) => <span key={j} className={k.cls} style={k.color ? { color: k.color } : undefined}>{k.text}</span>)}</span>
        </div>
      ))}
    </pre>
  );
}
