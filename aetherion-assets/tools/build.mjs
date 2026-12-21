import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { ROSTER } from './units4.mjs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const u of ROSTER) { const f = path.join(root, 'assets/paper', u.file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, u.fn(u.seed, u.o)); }
fs.writeFileSync(path.join(root, 'manifests/paper-roster.json'), JSON.stringify(ROSTER.map(({ fn, ...x }) => x), null, 2));
console.log(ROSTER.length, 'written');
