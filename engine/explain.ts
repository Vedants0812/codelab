import { show, tableSize, topFrame, varsOf } from './values';
import type { PyError, Step, Trace, Val } from './types';

/**
 * Says in plain English what just happened to reach step `i`. It only describes the past,
 * so it's safe to show beside a question. `backticks` mark code.
 */
export function explain(t: Trace, i: number): string {
  const s = t.steps[i];
  const p = t.steps[i - 1];
  if (!p) return s.ev === 'error' ? crash(t.error!) : 'The program starts.';
  if (s.ev === 'error') return crash(t.error!);
  const now = topFrame(s), was = topFrame(p);
  const info = t.lines[p.line];

  if (s.frames.length > p.frames.length) {
    const given = now.vars.filter(([k]) => k !== 'self').map(([k, v]) => { const size = tableSize(t, s, v); return size ? `a table \`${k}\` of ${size}` : `\`${k} = ${short(show(t, s, v))}\``; });
    const again = p.frames.some(f => f.fn === now.fn) ? ' calls itself, now' : ' is called';
    return `\`${now.fn}\`${again}${given.length ? ` with ${list(given)}` : ''}.`;
  }
  if (p.ev === 'return') {
    const value = p.ret ? short(show(t, p, p.ret)) : 'None';
    const said = p.ret ? say(t, p, p.ret) : '`None`';
    const caller = lastInFrame(t, i - 1, now.id);
    const effect = caller >= 0 && s.ev !== 'return' ? changes(t, t.steps[caller], s) : [];
    const gave = value === 'None' ? `\`${was.fn}\` finishes without giving anything back` : `\`${was.fn}\` gives back ${said}`;
    const shown = s.out > p.out ? printed(t, p, s) : '';
    return `${gave}${effect.length ? `, so ${list(effect)}` : ''}.${shown ? ` ${shown}` : ''}${s.ev === 'end' ? ' The program is finished.' : ''}`;
  }

  const parts: string[] = [];
  if (info?.kind === 'if' || info?.kind === 'while') {
    const inside = info.body && s.line >= info.body[0] && s.line <= info.body[1] && s.ev === 'line';
    if (info.body?.[0] === p.line) parts.push(`Python checks \`${info.test}\`.`);
    else if (inside) parts.push(`\`${info.test}\` is true, so it goes ${info.kind === 'while' ? 'round the loop' : 'inside'}.`);
    else parts.push(`\`${info.test}\` is false, so it ${info.kind === 'while' ? 'leaves the loop' : info.else === s.line ? 'tries the other way' : 'skips that part'}.`);
  } else if (info?.kind === 'for') {
    const inside = info.body && s.line >= info.body[0] && s.line <= info.body[1] && s.ev === 'line';
    if (inside) {
      const vars = varsOf(t, s);
      const got = (info.targets ?? []).filter(k => vars.has(k)).map(k => `\`${k}\` is \`${short(vars.get(k)!)}\``);
      parts.push(`The loop takes the next one: ${list(got) || 'round it goes'}.`);
    } else parts.push('There’s nothing left to loop over, so it moves on.');
  } else if (info?.kind === 'def') parts.push('Python remembers this for later. Nothing inside it runs yet.');
  else if (info?.kind === 'import') parts.push('Python loads some extra tools.');
  else if (info?.kind === 'break') parts.push('`break` jumps straight out of the loop.');
  else if (info?.kind === 'continue') parts.push('`continue` skips to the next turn of the loop.');
  else if (now.id === was.id) {
    const c = changes(t, p, s);
    if (c.length) parts.push(sentence(list(c)));
  }
  if (s.out > p.out) parts.push(printed(t, p, s));
  if (s.ev === 'return') {
    const v = s.ret ? short(show(t, s, s.ret)) : 'None';
    parts.push(v === 'None' && t.lines[s.line]?.kind !== 'return' ? `\`${now.fn}\` reaches its end.` : `\`${now.fn}\` is done. Its answer is ${say(t, s, s.ret!)}.`);
  }
  if (s.ev === 'end') parts.push('The program is finished.');
  return parts.join(' ') || 'That line ran, and no variable changed.';
}

const short = (v: string) => (v.length > 42 ? `${v.slice(0, 40)}…` : v);
/** A value ready to go in a sentence. */
const say = (t: Trace, s: Step, v: Val) => { const size = tableSize(t, s, v); return size ? `a table with ${size}` : `\`${short(show(t, s, v))}\``; };
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const sentence = (x: string) => `${x}.`;

function printed(t: Trace, p: Step, s: Step): string {
  const text = t.output.slice(p.out, s.out).replace(/\n$/, '');
  return text ? `It prints \`${short(text.replace(/\n/g, ' / '))}\`.` : 'It prints a blank line.';
}

function lastInFrame(t: Trace, before: number, id: number): number {
  for (let j = before; j >= 0; j--) if (topFrame(t.steps[j]).id === id) return j;
  return -1;
}

/** What differs between two steps of the same call. */
function changes(t: Trace, p: Step, s: Step): string[] {
  const old = varsOf(t, p);
  const names = t.lines[p.line]?.names ?? [];
  const out: string[] = [];
  for (const [k, v] of varsOf(t, s)) {
    const before = old.get(k);
    if (before === v || k === 'self') continue;
    const held = topFrame(s).vars.find(x => x[0] === k)![1];
    if (before === undefined) out.push(`\`${k}\` starts as ${say(t, s, held)}`);
    else if (!names.includes(k)) out.push(`\`${k}\` changes too, because it shares the same data`);
    else if (tableSize(t, s, held)) out.push(`\`${k}\` is now ${say(t, s, held)}`);
    else out.push(`\`${k}\` goes from \`${short(before)}\` to \`${short(v)}\``);
  }
  return out.slice(0, 3);
}

const PLAIN: Record<string, string> = {
  ZeroDivisionError: 'It tried to divide by zero.',
  IndexError: 'It asked for a position that isn’t there.',
  KeyError: 'It looked up a key the dictionary doesn’t have.',
  TypeError: 'It mixed up kinds of value that don’t work together.',
  ValueError: 'The value is the right kind, but Python can’t use it here.',
  NameError: 'It used a name that was never created.',
  UnboundLocalError: 'It used a variable before giving it a value.',
  AttributeError: 'It asked a value for something it doesn’t have.',
  RecursionError: 'The function was still calling itself 300 calls deep. Either it never stops, or the input is too big.',
  EOFError: 'It asked for more input than there was.',
  ModuleNotFoundError: 'It needs a library that CodeLab can’t load. Python’s own library, numpy and pandas all work.',
  AssertionError: 'A check in the code failed.',
  StopIteration: 'It asked for another item after the last one.',
};
export const plainError = (type: string) => PLAIN[type] ?? 'Python couldn’t carry on.';
const crash = (e: PyError) => `It crashes here. ${plainError(e.type)}`;
