/**
 * `node scripts/probe.mjs <file.ts>` — run a throwaway TypeScript file against
 * the game's real modules, headlessly.
 *
 * The investigation tool behind every calibration decision in the economy: it
 * bundles with the same `@/` alias vite uses, so a probe imports `@/sim/market`
 * and prints what the shipped code actually computes. Import
 * `scripts/check/env` first if the probe touches a store.
 */
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const src = process.argv[2];
if (!src) {
  console.error('usage: node scripts/probe.mjs <file.ts>');
  process.exit(1);
}
const out = src.replace(/\.tsx?$/, '') + '.gen.mjs';

await build({
  entryPoints: [src],
  outfile: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  alias: { '@': path.resolve(import.meta.dirname, '../src') },
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true' },
  logLevel: 'warning',
});
await import(pathToFileURL(out).href);
