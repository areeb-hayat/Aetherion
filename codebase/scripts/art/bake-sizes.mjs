// How large every model of the living map is, worked out once and stored with the game: node scripts/art/bake-sizes.mjs
// Where things stand asks for these numbers of hundreds of models that are not on the screen; making a landmark only to measure it held up a picture for 20 ms.
import { build } from 'esbuild';
import { writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const here = resolve(import.meta.dirname, '../..'), out = join(here, `node_modules/.cache/aetherion/sizes-${process.pid}.mjs`), file = join(here, 'src/features/living/sizes.json');
writeFileSync(file, '{}');
await build({ stdin: { contents: `export { measured } from '@/features/living/pieces';`, resolveDir: here, loader: 'ts' }, outfile: out, bundle: true, platform: 'node', format: 'esm', alias: { '@': join(here, 'src') }, loader: { '.png': 'empty', '.jpg': 'empty', '.svg': 'empty' }, define: { 'import.meta.env.DEV': 'false' }, logLevel: 'error' });
const { measured } = await import(pathToFileURL(out).href), all = measured(); rmSync(out, { force: true });
writeFileSync(file, `{\n${Object.entries(all).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}\n`); console.log(Object.keys(all).length, 'models measured');
