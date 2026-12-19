// Map art from game-icons.net (CC BY 3.0; authors Lorc, Delapouite, Skoll and others: https://game-icons.net,
// repo https://github.com/game-icons/icons), by way of the @iconify-json/game-icons package (already a dependency).
// Every unit type and every development / settlement on the map is one of these icons, drawn in 2D in its own colour
// (features/paper/paper.tsx). The pick for each name is recorded here and in docs/ASSET_MANIFEST.md.
//
// One view for all of them: buildings straight from the front, vehicles, ships and aircraft from the side, facing
// right. Clutter is cut away (waves under ships, steam and smoke, sun, runway lines): `below: y` drops every part that
// lies wholly under y, `above: y` every part wholly over it (512 x 512 units), `drop` the parts at those indexes, `clip: y` cuts
// the whole drawing off straight at y (a ship drawn standing in the waves keeps its hull down to the waterline). `rot` turns it (degrees), `flip` mirrors
// it. Then each icon is scaled to fill the box and stood on its bottom edge, so all of them share one ground line.
//
// Run: node scripts/art/build-map-icons.mjs        (GAME_ICONS_JSON=<path to icons.json> to read another copy)
//   -> src/features/paper/mapIcons.ts
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';

const d = process.env.GAME_ICONS_JSON ? JSON.parse(readFileSync(process.env.GAME_ICONS_JSON, 'utf8')) : createRequire(import.meta.url)('@iconify-json/game-icons/icons.json');

const WAVES = { below: 430 };

// The fleet: every surface ship on game-icons' side-on cargo-ship hull (cut at the waterline, its container well filled),
// bow to the right, under its own flat deck blocks, with game-icons' turret as the guns and radar dish on the mast.
const HULL = (x0 = 6, x1 = 506) => [
  { icon: 'cargo-ship', o: { drop: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14], clip: 372 }, box: [x0, 455, x1, 512], stretch: true },
  { fill: [x0 + (x1 - x0) * 0.08, 459, (x1 - x0) * 0.82, 51] },
];
const GUN = (box, flip = false) => ({ icon: 'turret', o: { flip }, box });
const DISH = (box) => ({ icon: 'radar-dish', o: {}, box });
const BOMB = { drop: [0, 1, 5, 7, 8, 9] };
const FLEET = {
  CV: { icons: 'cargo-ship + radar-dish (adapted)', ship: [...HULL(), { rect: [0, 436, 512, 20] }, { rect: [340, 384, 50, 53] }, { rect: [362, 344, 7, 42] }, DISH([343, 314, 387, 348])] },
  DD: { icons: 'cargo-ship + turret + radar-dish (adapted)', ship: [...HULL(), { rect: [170, 412, 170, 44] }, { rect: [280, 378, 60, 35] }, { rect: [250, 334, 8, 80] }, DISH([226, 300, 282, 342]), GUN([382, 412, 448, 457]), GUN([90, 418, 146, 457], true)] },
  FF: { icons: 'cargo-ship + turret + radar-dish (adapted)', ship: [...HULL(40, 480), { rect: [180, 418, 140, 38] }, { rect: [270, 388, 50, 31] }, { rect: [232, 346, 7, 74] }, DISH([210, 318, 262, 352]), GUN([362, 420, 414, 457])] },
  LH: { icons: 'cargo-ship + radar-dish (adapted)', ship: [...HULL(), { rect: [40, 395, 400, 62] }, { rect: [330, 356, 50, 40] }, { rect: [352, 322, 6, 36] }, DISH([334, 296, 376, 326])] },
  AO: { icons: 'cargo-ship (adapted)', ship: [...HULL(), { icon: 'cargo-ship', o: { drop: [11, 12, 13, 14] }, box: [20, 300, 470, 457] }] },
};
/** Unit type glyph (config/units) -> icon, or [icon, how to clean it]. */
export const UNITS = {
  '⊠': 'brodie-helmet', '⊠̸': 'apc', '⬭': 'tank', '●': 'field-gun', '⊠ᵛ': 'parachute', SF: 'jeep', '⊞': 'truck',
  // (BOMB: the falling bomb without its speed lines)
  // fighter: game-icons' swept-wing jet fighter, nose to the right; strike: the level jet with its bombs falling under it
  '✈F': ['jet-fighter', { rot: 45 }],
  '✈A': { icons: 'airplane-departure + falling-bomb (adapted)', ship: [
    { icon: 'airplane-departure', o: { below: 430, rot: 28 }, box: [0, 150, 512, 420] },
    { icon: 'falling-bomb', o: BOMB, box: [180, 418, 256, 512] }, { icon: 'falling-bomb', o: BOMB, box: [290, 418, 366, 512] },
  ] },
  '✈B': 'stealth-bomber',
  '✈E': 'radar-dish', '✈T': 'fuel-tank', '✈H': 'helicopter', '✈C': 'airplane', '✈S': 'aerial-signal',
  ...FLEET, SS: 'submarine',
  '△L': 'missile-launcher', '△S': 'anti-aircraft-gun', '▲B': ['rocket', { rot: 45 }], '▲C': ['rocket', { rot: 135 }], '▲S': ['submarine-missile', { drop: [4, 5, 6, 7, 8, 9] }],
  '◇R': 'delivery-drone', '◇S': 'delivery-drone', '◉': ['satellite', { rot: -45 }], SR: 'spy', '◎': 'beam-satellite', '⊗': 'defense-satellite',
};

/** Development / place name (features/units3d catalogue names) -> icon, or [icon, how to clean it]. */
export const PLACES = {
  'Oil field': 'oil-pump', 'Gas works': 'chemical-tank', 'Coal mine': 'mine-wagon', 'Wheat farm': 'barn', 'Rice paddies': 'grain-bundle', Ranch: 'cow',
  'Fishing harbour': ['fishing-boat', WAVES], Plantation: 'palm-tree', Sawmill: 'wood-pile', 'Iron mine': 'mine-truck', 'Gold mine': 'gold-mine', 'Uranium mine': 'nuclear-waste',
  Industry: 'factory', 'Rail hub': ['steam-locomotive', { above: 205, flip: true }], Fortification: 'military-fort', Port: ['harbor-dock', { drop: [12] }], Airfield: 'control-tower', 'City district': 'modern-city',
  Road: 'direction-sign', Highway: 'traffic-lights-green', Bridge: 'stone-bridge', Tunnel: 'mountain-cave', 'River port': 'cargo-crane', 'Supply depot': 'warehouse',
  'Freight train': 'coal-wagon', 'River barge': ['cargo-ship', { clip: 372 }],
  'Coal power station': 'power-generator', 'Nuclear power station': ['nuclear-plant', { above: 205 }], 'Solar farm': ['solar-power', { drop: [1] }], 'Wind farm': 'wind-turbine',
  Dam: 'dam', Refinery: 'refinery', 'Offshore rig': ['oil-rig', { above: 130 }], 'Offshore wind farm': 'wind-turbine',
  Barracks: 'barracks-tent', 'Naval yard': 'anchor', 'Missile silo': 'round-silo', 'Air defence site': 'anti-aircraft-gun', 'Radar station': 'radar-dish',
  Hospital: 'hospital', University: 'greek-temple', 'Refugee camp': 'camping-tent',
  Village: 'village', Suburb: 'family-house', 'Informal settlement': 'huts-village', 'City skyline': 'modern-city',
  Parliament: 'capitol', 'Presidential palace': 'indian-palace', 'Police station': 'police-badge', Prison: 'locked-fortress', 'Central bank': 'bank', 'Cyber command': 'server-rack',
  School: 'school-bag', Market: 'shop', Stadium: 'arena', 'Place of worship': 'church', 'Civil airport': ['airplane-departure', { below: 430, rot: 28 }],
  'Fusion power station': 'atom', Arcology: 'tower-flag', 'Maglev line': 'subway-train', 'Vertical farm': 'greenhouse', Spaceport: ['space-shuttle', { drop: [10] }], 'Data centre': 'database',
  'Drone port': 'delivery-drone', 'Hydrogen plant': 'molecule', 'Carbon capture': 'ecology', 'Satellite ground station': 'radio-tower',
  // settlement parts: a town is built from several of these, more and taller with the province's population
  house: 'house', 'family-house': 'family-house', hut: 'hut', city: 'modern-city', 'clock-tower': 'clock-tower', church: 'church',
  // stage marks
  crane: 'crane', damaged: 'damaged-house',
};

// -- path surgery ---------------------------------------------------------------------------------------------------------

const ARGS = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
/** Split a path's d into subpaths, each with its absolute start, its commands and the points it touches. */
function subpaths(dstr) {
  const out = [];
  let i = 0, x = 0, y = 0, sx = 0, sy = 0, cur = null, cmd = '';
  const num = () => {
    const m = /^[\s,]*(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/i.exec(dstr.slice(i));
    if (!m) return null;
    i += m[0].length; return parseFloat(m[1]);
  };
  const flag = () => { const m = /^[\s,]*([01])/.exec(dstr.slice(i)); i += m[0].length; return +m[1]; };
  while (i < dstr.length) {
    const ws = /^[\s,]*/.exec(dstr.slice(i))[0].length; i += ws;
    if (i >= dstr.length) break;
    let c = dstr[i];
    if (/[a-z]/i.test(c)) { cmd = c; i++; } else if (cmd === 'M') cmd = 'L'; else if (cmd === 'm') cmd = 'l';
    c = cmd;
    const lc = c.toLowerCase(), rel = c !== c.toUpperCase();
    const a = [];
    for (let k = 0; k < ARGS[lc]; k++) a.push(lc === 'a' && (k === 3 || k === 4) ? flag() : num());
    if (lc === 'm') {
      const nx = rel ? x + a[0] : a[0], ny = rel ? y + a[1] : a[1];
      cur = { start: [nx, ny], cmds: [], pts: [[nx, ny]] }; out.push(cur);
      x = sx = nx; y = sy = ny;
      continue;
    }
    if (lc === 'z') { cur.cmds.push('z'); x = sx; y = sy; continue; }
    const P = (px, py) => (rel ? [x + px, y + py] : [px, py]);
    let end;
    if (lc === 'h') { end = [rel ? x + a[0] : a[0], y]; }
    else if (lc === 'v') { end = [x, rel ? y + a[0] : a[0]]; }
    else if (lc === 'a') { end = P(a[5], a[6]); }
    else {
      for (let k = 0; k + 1 < a.length - 2; k += 2) cur.pts.push(P(a[k], a[k + 1]));
      end = P(a[a.length - 2], a[a.length - 1]);
    }
    cur.pts.push(end);
    cur.cmds.push(c + a.map((v) => +v.toFixed(3)).join(' '));
    x = end[0]; y = end[1];
  }
  return out;
}

/** One icon, cleaned, fitted into box [x0, y0, x1, y1] (512 space): stood on its bottom edge, centred, as large as fits;
 *  `stretch` fills the box exactly instead. */
function clean(name, o = {}, box = [6, 12, 506, 512], stretch = false) {
  const icon = d.icons[name];
  if (!icon) throw new Error('no game-icon ' + name);
  const rad = ((o.rot ?? 0) * Math.PI) / 180, cs = Math.cos(rad), sn = Math.sin(rad);
  const tf = ([px, py]) => {
    if (o.flip) px = 512 - px;
    const dx = px - 256, dy = py - 256;
    return [256 + dx * cs - dy * sn, 256 + dx * sn + dy * cs];
  };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, dropped = 0;
  const paths = [...icon.body.matchAll(/<path([^>]*?)\sd="([^"]+)"([^>]*)\/>/g)].map(([, pre, dd, post]) => {
    const kept = subpaths(dd).filter((s, idx) => {
      if (o.drop?.includes(idx)) { dropped++; return false; }
      const ys = s.pts.map((p) => p[1]);
      const gone = (o.below !== undefined && Math.min(...ys) >= o.below) || (o.above !== undefined && Math.max(...ys) <= o.above);
      if (gone) dropped++;
      return !gone;
    });
    for (const s of kept) for (const p of s.pts) { const [tx, ty] = tf(o.clip !== undefined ? [p[0], Math.min(p[1], o.clip)] : p); x0 = Math.min(x0, tx); y0 = Math.min(y0, ty); x1 = Math.max(x1, tx); y1 = Math.max(y1, ty); }
    const dd2 = kept.map((s) => `M${+s.start[0].toFixed(3)} ${+s.start[1].toFixed(3)}` + s.cmds.join('')).join('');
    if (o.clip !== undefined && kept.every((s) => Math.min(...s.pts.map((q) => q[1])) >= o.clip)) return '';
    return `<path${pre} d="${dd2}"${post} vector-effect="non-scaling-stroke"/>`;
  });
  const [bx0, by0, bx1, by1] = box;
  const k = Math.min((bx1 - bx0) / (x1 - x0), (by1 - by0) / (y1 - y0));
  const kx = stretch ? (bx1 - bx0) / (x1 - x0) : k, ky = stretch ? (by1 - by0) / (y1 - y0) : k;
  const tx = (bx0 + bx1) / 2 - ((x0 + x1) / 2) * kx, ty = by1 - y1 * ky;
  const inner = (o.flip ? 'translate(512 0) scale(-1 1) ' : '');
  const at = `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${kx.toFixed(4)} ${ky.toFixed(4)})${o.rot ? ` rotate(${o.rot} 256 256)` : ''}${inner ? ' ' + inner.trim() : ''}`;
  const cid = `gi-${name}-${o.clip}`;
  const drawn = o.clip === undefined ? paths.join('') : `<clipPath id="${cid}"><rect width="512" height="${o.clip}"/></clipPath><g clip-path="url(#${cid})">${paths.join('')}</g>`;
  return { body: `<g transform="${at}">${drawn}</g>`, dropped };
}

const rect = ([x, y, w, h]) => `<path fill="currentColor" d="M${x} ${y}h${w}v${h}h${-w}z" vector-effect="non-scaling-stroke"/>`;
/** A ship from parts: one shared side-on hull, its own decks (rects) and superstructure, each part fitted into its box. */
const compose = (parts) => parts.map((p) => (p.rect ? rect(p.rect) : p.fill ? rect(p.fill).replace('<path ', '<path stroke="none" ') : clean(p.icon, p.o, p.box, p.stretch).body)).join('');
const pick = (map) => Object.fromEntries(Object.entries(map).map(([key, v]) => {
  if (v.ship) return [key, { icon: v.icons, body: compose(v.ship) }];
  const [icon, o] = Array.isArray(v) ? v : [v, {}];
  const { body } = clean(icon, o);
  return [key, { icon, body }];
}));
if (process.env.DUMP) { for (const n of process.env.DUMP.split(',')) for (const [, , dd] of d.icons[n].body.matchAll(/<path([^>]*?)\sd="([^"]+)"/g)) console.log(n, subpaths(dd).map((s) => { const xs = s.pts.map((p) => p[0]), ys = s.pts.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round).join(','); }).join(' | ')); process.exit(0); }
const units = pick(UNITS), places = pick(PLACES);
writeFileSync('src/features/paper/mapIcons.ts',
  '/** GENERATED by scripts/art/build-map-icons.mjs from game-icons.net (CC BY 3.0, by Lorc, Delapouite and other authors:\n' +
  ' *  https://game-icons.net, https://github.com/game-icons/icons), adapted: clutter cut away, turned to one view, stood\n' +
  ' *  on the bottom edge of the 512 x 512 box. Drawn in currentColor. */\n' +
  'export interface MapIcon { icon: string; body: string }\n' +
  `export const UNIT_ART: Record<string, MapIcon> = ${JSON.stringify(units)};\n` +
  `export const PLACE_ART: Record<string, MapIcon> = ${JSON.stringify(places)};\n`);
// the asset manifest: every unit type and place, what it is drawn with, where that comes from, its licence
const note = (v) => {
  if (v.ship) return v.icons.startsWith('cargo-ship') ? 'composed: shared hull, own deck blocks and superstructure' : `composed from game-icons parts: ${v.icons}`;
  const o = Array.isArray(v) ? v[1] : {};
  const did = [o.below !== undefined || o.above !== undefined || o.drop ? 'clutter cut away' : '', o.clip !== undefined ? 'cut at the waterline' : '', o.rot ? `turned ${o.rot} deg` : '', o.flip ? 'mirrored to face right' : ''].filter(Boolean);
  return ['recoloured, outlined, stood on the ground line', ...did].join('; ');
};
const types = [...readFileSync('src/config/units.ts', 'utf8').matchAll(/^\s+([A-Z_]+): \{ domain: '(\w+)', label: '([^']+)', icon: '([^']+)'/gm)];
const SRC = 'game-icons.net (github.com/game-icons/icons)', LIC = 'CC BY 3.0', BY = 'Lorc, Delapouite and other game-icons.net authors';
const rows = [
  ...types.map(([, code, dom, label, g]) => `| ${code} | ${label} (${dom}) | ${units[g] ? units[g].icon : 'MISSING'} | ${SRC} | ${LIC} | ${BY} | adapted: ${UNITS[g] ? note(UNITS[g]) : '-'} |`),
  ...Object.entries(PLACES).map(([n, v]) => `| ${n} | development / place | ${places[n].icon} | ${SRC} | ${LIC} | ${BY} | adapted: ${note(v)} |`),
];
const missing = types.filter(([, , , , g]) => !units[g]).length;
writeFileSync('../docs/ASSET_MANIFEST.md', `# Map art asset manifest

GENERATED by \`codebase/scripts/art/build-map-icons.mjs\`; do not edit by hand. Every unit type and every development /
place drawn on the map, the icon it is drawn with, where that comes from and under what licence. All of them are
game-icons.net icons (CC BY 3.0: credit in docs/CREDITS_ICONS.md); the only original drawing is the plain deck rectangles of the ships, and nothing
comes from any other source. Each icon is *adapted*: recoloured (config/tokens \`mapArt\`), given the map's outline and
hard shadow, stood on one ground line, and where noted cut, turned or mirrored so all share one view (buildings from the
front, vehicles, ships and aircraft from the side, facing right). Stages (S1 cleared, S2 building, X pillaged, R repair)
are drawn from the same base icon in features/paper/paper.tsx, with game-icons' crane as the works mark.

Towns are not one icon: a city zone is several houses (house, family-house, hut, modern-city, church, clock-tower), more
and taller the more people the province has (CITY_TIERS), laid out differently for every town.

## Completeness

| | count |
|---|---|
| unit types | ${types.length} (${types.length - missing} drawn, ${missing} missing) |
| places and parts | ${Object.keys(PLACES).length} |
| original art | 0 |
| adapted open-source icons | ${types.length - missing + Object.keys(PLACES).length} |
| state variants per development | 5 (normal, S1, S2, X, R), all from the base icon |
| needs review | both drone squadrons use the same drone; game-icons has no side-on fighter, so the fighter (like the stealth bomber) is seen from above |

## Assets

| code / name | kind | icon | source | licence | attribution | original / adapted |
|---|---|---|---|---|---|---|
${rows.join('\n')}
`);
console.log(Object.keys(units).length, 'unit icons,', Object.keys(places).length, 'place icons; manifest', rows.length, 'rows,', missing, 'missing');
