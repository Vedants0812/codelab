/** A result lives entirely in its link: the code, the input and the options picked. */
export interface Shared { code: string; stdin: string; picks: number[] }

const MAX_CODE = 6000;

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream as ReadableWritablePair<Uint8Array, Uint8Array>).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel(); throw new Error('too large'); }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}

export async function encode(s: Shared): Promise<string> {
  const json = JSON.stringify([1, s.code, s.stdin, s.picks]);
  const packed = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'));
  let bin = '';
  for (const b of packed) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Returns null for anything that isn't a link this app made. */
export async function decode(text: string): Promise<Shared | null> {
  try {
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    const packed = Uint8Array.from(bin, c => c.charCodeAt(0));
    const raw = await pipe(packed, new DecompressionStream('deflate-raw'), 100_000);
    const v: unknown = JSON.parse(new TextDecoder().decode(raw));
    if (!Array.isArray(v) || v[0] !== 1) return null;
    const [, code, stdin, picks] = v as unknown[];
    if (typeof code !== 'string' || typeof stdin !== 'string' || !Array.isArray(picks)) return null;
    if (code.length > MAX_CODE || picks.length > 20 || !picks.every(p => Number.isInteger(p) && p >= -1 && p < 8)) return null;
    return { code, stdin, picks: picks as number[] };
  } catch {
    return null;
  }
}

export const canShare = (code: string) => code.length <= MAX_CODE;
