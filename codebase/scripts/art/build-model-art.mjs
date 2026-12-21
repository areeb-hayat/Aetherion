// One silhouette per live unit model (config/unitSpecs SPECS), from aetherion-assets (ink set; the paper set for the seven
// models the owner's ink trim left without a drawing). Output:
//   src/features/paper/unitArt/flat-<id>.png    zoomed out: dark die-cut standee, baked (the source SVG has a morphology filter)
//   src/features/paper/unitArt/detail-<id>.png  only for paper-set models (grain filter baked); ink models draw their SVG inline
//   src/features/paper/modelArt.ts              GENERATED: code -> { id, aspect, detail svg body | none }
// Run from codebase/:  node scripts/art/build-model-art.mjs   (BROWSER=<chrome.exe> to pick the browser used to bake)
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MODEL_FILES } from './model-files.mjs';

const root = resolve(import.meta.dirname, '..', '..'), assets = resolve(root, '..', 'aetherion-assets', 'assets');
const out = join(root, 'src/features/paper/unitArt'), tmp = join(tmpdir(), 'aetherion-bake');
mkdirSync(out, { recursive: true }); mkdirSync(tmp, { recursive: true });
const EDGE = process.env.BROWSER ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const INK_BOX = [-6, -8, 132, 82]; // the ink art without its owner tab (the side strip says whose it is)

function bake(html, png, w, h) {
  if (process.env.NO_BAKE) return; // only rewrite the table
  const f = join(tmp, 'p.html'); writeFileSync(f, html);
  rmSync(png, { force: true });
  for (let t = 0; t < 4 && !existsSync(png); t++) { try { execFileSync(EDGE, ['--headless=new', '--no-first-run', `--user-data-dir=${join(tmp, 'profile')}`, '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000', `--window-size=${w},${h}`, `--screenshot=${png}`, pathToFileURL(f).href], { stdio: 'ignore', timeout: 30000 }); } catch {} }
  if (!existsSync(png)) throw new Error('bake failed: ' + png);
}
const page = (img, w, h, css = '') => `<!doctype html><body style="margin:0;background:transparent"><img src="${pathToFileURL(img).href}" style="display:block;width:${w}px;height:${h}px;${css}">`;

const ids = new Set(), models = {};
for (const [code, f] of Object.entries(MODEL_FILES)) {
  const id = f.ink ?? f.paper.split('/').pop().replace('.svg', '');
  if (!ids.has(id)) {
    ids.add(id); models[id] = f;
    if (f.ink) {
      const [x, y, w, h] = INK_BOX, W = 264, H = Math.round((264 * h) / w);
      const prep = (kind, extra = '') => {
        let s = readFileSync(join(assets, kind, id + '.svg'), 'utf8').replace(/viewBox="[^"]*"( width="\d+" height="\d+")?/, `viewBox="${x} ${y} ${w} ${h}" width="${W}" height="${H}"`);
        s = s.replace('</style>', `.own{display:none}${extra}</style>`);
        const p = join(tmp, `${kind}-${id}.svg`); writeFileSync(p, s); return p;
      };
      bake(page(prep('ink-silhouette'), W, H), join(out, `flat-${id}.png`), W, H);
    } else {
      const svg = join(assets, 'paper', f.paper), vb = readFileSync(svg, 'utf8').match(/viewBox="([-\d. ]+)"/)[1].split(/\s+/).map(Number);
      const H = 160, W = Math.round((H * vb[2]) / vb[3]), src = join(tmp, id + '.svg');
      writeFileSync(src, readFileSync(svg, 'utf8').replace(/<svg /, `<svg width="${W}" height="${H}" `));
      bake(page(src, W, H), join(out, `detail-${id}.png`), W, H);
      // zoomed out: the same cut paper as a dark standee with a cream rim, like the ink silhouettes
      bake(page(src, W, H, 'filter:grayscale(1) brightness(.5) contrast(1.5) drop-shadow(0 0 1.6px #f6f0e1) drop-shadow(0 0 1.6px #f6f0e1) drop-shadow(2px 2.5px 0 #2b2620)'), join(out, `flat-${id}.png`), W, H);
    }
  }
}
const rowsDone = 1; // the code -> art table
const rows = [];
const zoneIds = (kind) => id => id;
for (const [code, f] of Object.entries(MODEL_FILES)) {
  const id = f.ink ?? f.paper.split('/').pop().replace('.svg', '');
  let detail = null;
  if (f.ink) {
    let s = readFileSync(join(assets, 'ink', id + '.svg'), 'utf8');
    // keep the inner drawing; give every id a namespace so many drawings can live in one page
    const inner = s.replace(/^[\s\S]*?<style>[\s\S]*?<\/style>/, '').replace(/<\/svg>\s*$/, '').replace(/<rect id="owner-tab"[^>]*\/>/, '').replace(/<title>[\s\S]*?<\/title>/, '');
    const defs = (s.match(/<defs>([\s\S]*?)<\/defs>/) ?? [])[0] ?? '';
    detail = (defs + inner.replace(/<defs>[\s\S]*?<\/defs>/, '')).replace(/id="([^"]+)"/g, `id="${id}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#${id}-$1)`);
  }
  const aspect = f.ink ? INK_BOX[2] / INK_BOX[3] : (() => { const vb = readFileSync(join(assets, 'paper', f.paper), 'utf8').match(/viewBox="([-\d. ]+)"/)[1].split(/\s+/).map(Number); return vb[2] / vb[3]; })();
  rows.push([code, { id, aspect: +aspect.toFixed(3), ...(detail ? { detail } : {}) }]);
}
const bakedDetail = (id) => !models[id].ink && existsSync(join(out, `detail-${id}.png`));
const L = [...ids];
writeFileSync(join(root, 'src/features/paper/modelArt.ts'), [
  '/** GENERATED by scripts/art/build-model-art.mjs from aetherion-assets (own original vector art, no third-party content).',
  ' *  One drawing per live model. `flat`: baked dark standee for the zoomed-out map; `detail`: the colour art, inline (owner colour = --owner),',
  ' *  or a baked image for the paper-set models. */',
  ...L.map((id, i) => `import flat${i} from './unitArt/flat-${id}.png';`),
  ...L.filter(bakedDetail).map((id) => `import detail_${id} from './unitArt/detail-${id}.png';`),
  'export interface ModelArt { id: string; /** width / height */ aspect: number; /** inline colour art (viewBox -6 -8 132 82); absent when only a baked image exists */ detail?: string }',
  `export const MODEL_ART: Record<string, ModelArt> = ${JSON.stringify(Object.fromEntries(rows))};`,
  `const FLAT: Record<string, string> = { ${L.map((id, i) => `${id}: flat${i}`).join(', ')} };`,
  `const DETAIL: Record<string, string> = { ${L.filter(bakedDetail).map((id) => `${id}: detail_${id}`).join(', ')} };`,
  'export const flatUrl = (id: string): string => FLAT[id];',
  'export const detailUrl = (id: string): string | undefined => DETAIL[id];',
  '',
].join('\n'));
rmSync(tmp, { recursive: true, force: true });
console.log(rows.length, 'models,', ids.size, 'drawings');
