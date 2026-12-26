'use client';
import { indentWithTab } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { minimalSetup } from 'codemirror';
import { lineNumbers } from '@codemirror/view';
import { useEffect, useRef } from 'react';

const look = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.controlKeyword, tags.definitionKeyword, tags.bool, tags.null], class: 'tok-key' },
  { tag: [tags.string, tags.number], class: 'tok-lit' },
  { tag: tags.comment, class: 'tok-com' },
]);

interface Props { value: string; onChange: (v: string) => void; onRun: () => void; label?: string; hint?: string }

export default function Editor({ value, onChange, onRun, label = 'Your Python code', hint = 'Paste your Python here' }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const cb = useRef({ onChange, onRun });
  useEffect(() => { cb.current = { onChange, onRun }; });

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          keymap.of([{ key: 'Mod-Enter', run: () => { cb.current.onRun(); return true; } }, indentWithTab]),
          minimalSetup, lineNumbers(), python(), indentUnit.of('    '), syntaxHighlighting(look),
          placeholder(hint),
          EditorView.contentAttributes.of({ 'aria-label': `${label}. Press Escape, then Tab, to leave the editor.` }),
          EditorView.updateListener.of(u => { if (u.docChanged) cb.current.onChange(u.state.doc.toString()); }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
    // The editor owns its text after this; outside changes come through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  return <div className="editor" ref={host}><span className="editor-out" aria-hidden="true">Esc then Tab to leave</span></div>;
}
