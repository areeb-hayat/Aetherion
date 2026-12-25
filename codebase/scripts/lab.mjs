/** Run a small measuring file against the real game with its world loaded: `node scripts/lab.mjs file.ts [args]`. The file's text is added to scripts/check/run.ts, so it can use
 *  loadWorld, freshCampaign, playCampaign and every store run.ts imports; what it needs besides, it asks for with `await import('@/...')`-style static imports at its top. */
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
const here = resolve(import.meta.dirname, '..');
const file = process.argv[2], tree = resolve(process.env.TREE ?? here);
const outfile = join(here, `node_modules/.cache/aetherion/lab-${process.pid}.mjs`);
const lab = readFileSync(file, 'utf8'), at = lab.indexOf('//---');
const src = readFileSync(join(tree, 'scripts/check/run.ts'), 'utf8') + '\n' + (at > 0 ? lab.slice(0, at) : '') + `\nexport async function lab(args: string[]) {\n${at > 0 ? lab.slice(at) : lab}\n}\n`;
// the list of photographs is made by the game's own build tool; here it is written out, as scripts/check.mjs does
const shots = { name: 'shots', setup: (b) => b.onLoad({ filter: /[\\/]living[\\/]Shot\.tsx$/ }, ({ path }) => ({ loader: 'tsx', contents: readFileSync(path, 'utf8').replace(/import\.meta\.glob\('\.\/pictures\/\*\.webp',[^)]*\)/, () => JSON.stringify(Object.fromEntries(readdirSync(join(dirname(path), 'pictures')).filter((x) => x.endsWith('.webp')).map((x) => [`./pictures/${x}`, `/pictures/${x}`])))) })) };
await build({ plugins: [shots], stdin: { contents: src, resolveDir: join(tree, 'scripts/check'), loader: 'ts' }, outfile, bundle: true, platform: 'node', format: 'esm', target: 'node20', nodePaths: [join(here, 'node_modules')], alias: { '@': join(tree, 'src') }, jsx: 'automatic', loader: { '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.mp3': 'empty', '.woff2': 'empty', '.glb': 'empty' }, define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'process.env.NODE_ENV': '"production"' }, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" }, logLevel: 'error' });
process.chdir(resolve(process.env.ROOT ?? here));
try { await (await import(pathToFileURL(outfile).href)).lab(process.argv.slice(3)); } finally { rmSync(outfile, { force: true }); }
process.exit(0);
