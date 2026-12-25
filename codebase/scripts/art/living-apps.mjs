// The small apps: the 3D pieces, strikes and the battle of the living map as pages that open by a double click: no server, nothing to install, no internet.
//   node scripts/art/living-apps.mjs [folder]   writes them to docs/living-map/apps, and a copy to the folder if one is named
// All of them share files/living.js; each page only says which part it shows. Pictures on Start.html: docs/living-map/img/apps.
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
const OUT = path.resolve('../docs/living-map/apps'), IMG = path.resolve('../docs/living-map/img/apps'), copy = process.argv[2];
const APPS = [
  { file: 'Units', name: 'Units', say: 'Every tank, gun, soldier, aircraft, ship and drone, moving, with the marker it has when zoomed out.', ask: 'scene=board', groups: ['Army', 'Air force', 'Navy', 'Drones and space'] },
  { file: 'Buildings', name: 'Buildings and bases', say: 'Bases, naval yards, forts, silos, power stations, works, ports, public buildings and those of the future.', ask: 'scene=board', groups: ['Bases', 'Defence', 'Power', 'Industry', 'Transport', 'State', 'Public life', 'Future'] },
  { file: 'Resources', name: 'Resources', say: 'What lies in the ground and grows on it, before and after it is developed.', ask: 'scene=board', groups: ['Resources'] },
  { file: 'Cities', name: 'Cities and towns', say: 'Cities by region, by the number of their people and by their wealth.', ask: 'scene=board', groups: ['Cities', 'Towns'] },
  { file: 'Strikes', name: 'Strikes', say: 'Twenty strikes from launch to hit: silos, shelling, rockets, air strikes, ships, the nuclear strike.', ask: 'scene=attacks', groups: ['Attacks'] },
  { file: 'Battle', name: 'Battle', say: 'Forty seconds of fighting at a border.', ask: 'scene=fight' },
  { file: 'Map', name: 'Map', say: 'A real corner of the map, from Kabul to Islamabad, with everything standing on it.', ask: 'scene=hills&x=20&z=-10&far=90' },
];
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT + '/files', { recursive: true });
await build({ configFile: false, logLevel: 'warn', publicDir: false, resolve: { alias: { '@': path.resolve('src') } }, esbuild: { jsx: 'automatic' }, define: { 'process.env.NODE_ENV': '"production"' },
  build: { target: 'esnext', outDir: OUT + '/files', emptyOutDir: false, assetsInlineLimit: 1e8, lib: { entry: 'src/features/living/app.ts', formats: ['iife'], name: 'Living', fileName: () => 'living.js' }, rollupOptions: { output: { inlineDynamicImports: true } } } });
// the flags of the nations in look.ts, and the letters
const flags = Object.fromEntries([...fs.readFileSync('src/features/living/look.ts', 'utf8').matchAll(/flag: '([a-z]{2})'/g)].map((m) => [m[1], `data:image/png;base64,${fs.readFileSync(`public/data/flags/${m[1]}.png`).toString('base64')}`]));
if (!Object.keys(flags).length) throw new Error('no flags found in look.ts');
fs.writeFileSync(OUT + '/files/flags.js', `window.__flags=${JSON.stringify(flags)};`);
const face = (w) => `@font-face{font-family:Inter;font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(`node_modules/@fontsource/inter/files/inter-latin-${w}-normal.woff2`).toString('base64')}) format('woff2')}`;
fs.writeFileSync(OUT + '/files/letters.css', [500, 600, 700].map(face).join('\n'));
const head = (title) => `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="stylesheet" href="files/letters.css">`;
for (const a of APPS) {
  fs.writeFileSync(`${OUT}/${a.file}.html`, `${head(`Daisy Doctrine: ${a.name}`)}<style>html,body{margin:0;height:100%;background:#ece4d2}</style></head><body><div id="root"></div><script>window.__app=${JSON.stringify({ ask: a.ask, name: a.name, groups: a.groups })}</script><script src="files/flags.js"></script><script src="files/living.js"></script></body></html>\n`);
  fs.copyFileSync(`${IMG}/${a.file}.jpg`, `${OUT}/files/${a.file}.jpg`);
}
fs.copyFileSync(path.resolve('../docs/living-map/attacks.mp4'), OUT + '/files/strikes.mp4');
fs.writeFileSync(OUT + '/Start.html', `${head('Daisy Doctrine: pieces and animations')}<style>
body{margin:0;background:#ece4d2;color:#2b2622;font:500 16px/1.5 Inter,system-ui,sans-serif}main{max-width:1160px;margin:0 auto;padding:40px 24px 64px}h1{margin:0 0 4px;font-size:32px;line-height:1.2}main>p{margin:0 0 32px;max-width:62ch}
ul{list-style:none;margin:0;padding:0;display:grid;gap:24px;grid-template-columns:repeat(auto-fill,minmax(320px,1fr))}a{display:flex;flex-direction:column;height:100%;color:inherit;text-decoration:none;background:#f6f0e1;border:2px solid #2b2622;box-shadow:4px 4px 0 #2b2622}a:hover{background:#fffaf0}a:focus-visible{outline:3px solid #d9a23b;outline-offset:3px}
img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-bottom:2px solid #2b2622}h2{margin:12px 16px 4px;font-size:20px;line-height:1.3}a p{margin:0 16px 16px;text-wrap:pretty}</style></head><body><main><h1>Pieces and animations</h1><p>Everything made for the living map of Daisy Doctrine. Drag to move, wheel to come nearer, arrow keys for the next one.</p><ul>
${[...APPS.map((a) => [`${a.file}.html`, a.file, a.name, a.say]), ['files/strikes.mp4', 'Strikes', 'Film of the strikes', 'Eight strikes in 77 seconds.']].map(([to, pic, name, say]) => `<li><a href="${to}"><img src="files/${pic}.jpg" alt=""><h2>${name}</h2><p>${say}</p></a></li>`).join('\n')}
</ul></main></body></html>\n`);
if (copy) { fs.mkdirSync(copy, { recursive: true }); fs.cpSync(OUT, copy, { recursive: true }); }
console.log(fs.readdirSync(OUT).join(', '), Math.round(fs.statSync(OUT + '/files/living.js').size / 1024) + ' KB');
