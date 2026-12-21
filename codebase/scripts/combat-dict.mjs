/** `node scripts/combat-dict.mjs` — rewrite docs/COMBAT_DICTIONARY.md from config/developments (and the tables it joins). The check fails if the file has drifted. */
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { mkdirSync, rmSync } from 'node:fs';

const root = resolve(import.meta.dirname, '..');
const outdir = join(root, 'node_modules/.cache/aetherion');
const outfile = join(outdir, `combatdict-${Date.now()}.mjs`);
mkdirSync(outdir, { recursive: true });
await build({ entryPoints: [join(root, 'scripts/check/combatDocMain.ts')], outfile, bundle: true, platform: 'node', format: 'esm', target: 'node20', alias: { '@': join(root, 'src') }, define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true' }, logLevel: 'warning' });
process.chdir(root);
try { await import(pathToFileURL(outfile).href); } finally { rmSync(outfile, { force: true }); }
