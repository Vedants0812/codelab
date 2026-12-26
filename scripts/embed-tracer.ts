// Turns the Python files into a TS string so the browser gets them without extra requests.
import { readFileSync, writeFileSync } from 'node:fs';
const src = ['tracer', 'probe'].map(f => readFileSync(`engine/${f}.py`, 'utf8')).join('\n\n');
writeFileSync('engine/tracer.generated.ts', `// Generated from tracer.py and probe.py by \`npm run gen\`. Don't edit.\nexport const TRACER = ${JSON.stringify(src)};\n`);
