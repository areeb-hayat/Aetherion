// Cuts the silhouettes of the markers from the 3D models: src/features/living/signs.png and signs.json. The dev server must run (see living.mjs).
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const ask = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'signs-')), 'ask.js'); fs.writeFileSync(ask, '__living.bake()');
const out = execFileSync('node', ['scripts/play/living.mjs', 'eval', ask], { encoding: 'utf8', maxBuffer: 1e8 }), { ids, png } = JSON.parse(out.slice(out.indexOf('{'), out.indexOf('}') + 1));
fs.writeFileSync('src/features/living/signs.png', Buffer.from(png.split(',')[1], 'base64')); fs.writeFileSync('src/features/living/signs.json', JSON.stringify(ids) + '\n'); console.log(ids.length, 'silhouettes');
