/**
 * `pnpm check` — run the whole simulation headlessly and assert its invariants.
 *
 * The game's logic is pure TypeScript with no DOM in it; only the stores reach
 * for `localStorage`. So the suite bundles the REAL modules (no mocks of game
 * code), stubs the two browser globals, loads the REAL world.json, and drives
 * the same tick path the engine drives. What passes here is what ships.
 *
 * Bundling with esbuild rather than a test runner keeps this to one dependency
 * we already had, and it resolves the `@/` alias exactly as vite does.
 */
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { mkdirSync, rmSync } from 'node:fs';

const root = resolve(import.meta.dirname, '..');
const outdir = join(root, 'node_modules/.cache/aetherion');
const outfile = join(outdir, `check-${process.pid}-${Date.now()}.mjs`);
mkdirSync(outdir, { recursive: true });

await build({
  entryPoints: [join(root, 'scripts/check/run.ts')],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  alias: { '@': join(root, 'src') },
  jsx: 'automatic', // the interface checks draw the real cards
  loader: { '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.mp3': 'empty', '.woff2': 'empty', '.glb': 'empty' }, // art is only a URL in the browser
  // The app's DEV-only console handles are not part of what we're testing, and
  // leaving them out is what a shipped build does.
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'process.env.NODE_ENV': '"production"' },
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'warning',
});

process.chdir(root); // world.json is read relative to the package root
try {
  const { runChecks } = await import(pathToFileURL(outfile).href);
  process.exitCode = (await runChecks()) ? 0 : 1;
} finally {
  rmSync(outfile, { force: true });
}
