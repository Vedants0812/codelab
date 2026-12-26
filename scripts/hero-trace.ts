// Records every example once, so they open instantly without waiting for Python to load.
// Run `npm run gen:hero` after changing an example or the tracer; a test checks it's current.
import { mkdirSync, writeFileSync } from 'node:fs';
import { EXAMPLES } from '../engine/examples';
import { breakIt, compare, grow, run } from '../tests/py';

async function main() {
  mkdirSync('engine/recorded', { recursive: true });
  const probes: Record<string, unknown> = {};
  for (const e of EXAMPLES) {
    const t = await run(e.code);
    writeFileSync(`engine/recorded/${e.slug}.json`, JSON.stringify(t));
    probes[e.slug] = { break: await breakIt(e.code), grow: await grow(e.code), compare: e.against && (await compare(e.code, e.against.code)) };
  }
  writeFileSync('engine/recorded/probes.json', JSON.stringify(probes));
  process.exit(0);
}
main();
