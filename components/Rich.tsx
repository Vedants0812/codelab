import { Fragment } from 'react';

/** Text where `backticks` mark code, with variables in their own colour. */
export function Rich({ text, colors }: { text: string; colors?: Map<string, string> }) {
  return text.split('`').map((part, i) =>
    i % 2 ? <code key={i} style={{ color: colors?.get(part) }}>{part}</code> : <Fragment key={i}>{part}</Fragment>);
}
