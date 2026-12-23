/** The world's books after a quiet campaign, to compare two trees: `node scripts/totals.mjs [tree's codebase folder] [nation] [years]`. Data and packages come from this one. */
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { readFileSync, rmSync } from 'node:fs';
const here = resolve(import.meta.dirname, '..');
const [tree = here, nation = 'CHL', years = '2'] = process.argv.slice(2);
const outfile = join(here, `node_modules/.cache/aetherion/totals-${process.pid}.mjs`);
const src = readFileSync(join(tree, 'scripts/check/run.ts'), 'utf8') + `\nexport { loadWorld, freshCampaign, playCampaign, useDiplomacyStore };\nexport { worldTotals } from './worldTotals';\n`;
await build({ stdin: { contents: src, resolveDir: join(tree, 'scripts/check'), loader: 'ts' }, outfile, bundle: true, platform: 'node', format: 'esm', target: 'node20', nodePaths: [join(here, 'node_modules')], alias: { '@': join(tree, 'src') }, jsx: 'automatic', loader: { '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.mp3': 'empty', '.woff2': 'empty', '.glb': 'empty' }, define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'process.env.NODE_ENV': '"production"' }, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" }, logLevel: 'error' });
process.chdir(here);
try {
  const m = await import(pathToFileURL(outfile).href);
  m.loadWorld(); m.freshCampaign(nation); m.playCampaign(Number(years));
  const d = m.useDiplomacyStore.getState();
  console.log(JSON.stringify({ ...m.worldTotals(), wars: Object.keys(d.wars).length, treaties: Object.values(d.treaties).flat().length }));
} finally { rmSync(outfile, { force: true }); }
process.exit(0);
