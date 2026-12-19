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

// Our own drawings. Every unit is seen from the side, facing right, standing on the ground line, with nothing around it
// (no waves, bombs or beams). Where game-icons has a clean side view it is used; the rest are these flat, straight-edged
// polygons on the same 512 box. d() is a part in the unit's material colour (outlined on its own, so parts stay readable
// small), ink() a dark detail.
const d_ = (d) => ({ d });
const ink = (d) => ({ ink: d });
const box = (x, y, w, h) => d_(`M${x} ${y}h${w}v${h}h${-w}z`);
const slot = (x, y, w, h) => ink(`M${x} ${y}h${w}v${h}h${-w}z`);
const ring = (x, y, r) => `M${x - r * 0.42} ${y - r}H${x + r * 0.42}L${x + r} ${y - r * 0.42}V${y + r * 0.42}L${x + r * 0.42} ${y + r}H${x - r * 0.42}L${x - r} ${y + r * 0.42}V${y - r * 0.42}Z`;
const wheel = (x) => [d_(ring(x, 462, 50)), ink(ring(x, 462, 18))];
/** A flatbed launcher lorry, cab to the right. */
const LORRY = [d_('M14 372H360V300H450L500 364V440H14Z'), ink('M386 322H440L472 364H386Z'), ...wheel(86), ...wheel(198), ...wheel(424)];
/** An airliner from the side: fin, body, cockpit. */
const PLANE = [d_('M20 334L40 188H104L176 312Z'), d_('M20 334L150 300H420L478 326L506 366L468 398H130L40 368Z'), ink('M420 320H456L476 342H420Z')];
const pod = (x, y) => [box(x + 30, y - 26, 26, 30), d_(`M${x} ${y}H${x + 92}L${x + 108} ${y + 22}L${x + 92} ${y + 44}H${x}Z`), slot(x + 82, y + 10, 10, 24)];
const SAT = [box(8, 270, 148, 96), box(356, 270, 148, 96), slot(54, 270, 10, 96), slot(102, 270, 10, 96), slot(400, 270, 10, 96), slot(448, 270, 10, 96), box(156, 308, 30, 20), box(326, 308, 30, 20), box(186, 248, 140, 144)];
const DRAWN = {
  INFANTRY: [d_('M62 420V300L112 200L208 152H312L396 202L440 300L504 366V420H330L298 392H150L120 420Z'), slot(62, 352, 260, 24), ink('M168 420H206L262 508H330V486H278L232 420Z')],
  SR: [d_('M150 148L196 100H276L312 148L318 196H146Z'), d_('M168 196H290L300 260L262 296H190Z'), box(278, 204, 118, 56), slot(372, 204, 14, 56), d_('M150 290H268L352 250L380 288L282 352L262 420L372 430V512H318V470L172 462L122 512H44V474L132 400Z'), d_('M84 300H152L140 410H92Z')],
  FIGHTER: [d_('M46 364L62 196H128L236 358Z'), d_('M22 366L96 346H262L306 306H366L408 348L508 386L404 410H74L22 400Z'), ink('M312 324H360L390 352H290Z'), d_('M168 394H318L204 450H158Z'), d_('M36 398H150L96 444H18Z'), slot(22, 368, 22, 30)],
  STRIKE: [d_('M20 236H104L126 400H52Z'), d_('M40 372L132 358H300L338 322H398L436 358L496 374L506 408L444 432H128L40 400Z'), box(148, 332, 62, 34), d_('M110 262H236L262 298L236 336H110L94 318V280Z'), ink('M236 266L258 298L236 332Z'), ink('M344 338H394L420 362H326Z'), d_('M216 412H340L316 452H236Z'), box(494, 390, 18, 16)],
  BOMBER: [d_('M36 344L16 148H78L190 340Z'), d_('M10 350L96 336H428L482 356L510 386L476 410H136L28 374Z'), ink('M430 352H468L486 372H430Z'), d_('M8 356H132L86 384H4Z'), d_('M236 356H356L228 444H190Z'), ...pod(262, 424), ...pod(150, 454)],
  AEW: [...PLANE, box(212, 222, 22, 82), box(306, 222, 22, 82), d_('M118 224L176 186H364L422 224L364 250H176Z'), slot(176, 214, 188, 14), d_('M186 380H330L300 404H214Z')],
  TANKER: [...PLANE, slot(140, 352, 300, 18), ...pod(150, 436), ...pod(304, 436)],
  SIGINT: [...PLANE, d_('M176 302L188 234H212L214 302Z'), d_('M262 302L278 244H302L298 302Z'), d_('M130 396H360L328 446H170Z'), d_('M444 372L510 366L486 414H436Z')],
  TRANSPORT: [d_('M14 244L34 120H96L188 296Z'), box(8, 108, 148, 30), d_('M14 244L62 236L176 288H432L486 320L510 366L478 424H196L30 286Z'), ink('M436 312H464L490 346H436Z'), box(212, 262, 148, 30), box(302, 296, 82, 44), box(392, 272, 14, 96), d_('M216 424H346L326 456H236Z')],
  ISR: [d_('M54 360L14 230H80L164 354Z'), d_('M112 362V308H224L250 362Z'), ink('M224 318L240 350H224Z'), d_('M36 372L96 354H312L352 306H446L496 338L508 372L478 406H96L36 390Z'), d_('M204 396H348L312 428H236Z')],
  UCAV: [d_('M84 360L40 250H98L172 356Z'), d_('M96 392L52 472H98L170 394Z'), box(30, 300, 16, 150), d_('M54 362H380L438 338L494 356L510 382L470 402H120L54 388Z'), d_('M206 392H330L292 426H228Z'), d_(ring(424, 430, 34)), ink(ring(432, 432, 12))],
  BALLISTIC: [...LORRY, d_('M112 372V118L152 26L192 118V372Z'), slot(112, 130, 80, 16), slot(112, 300, 80, 16), d_('M112 290L70 372H112Z'), d_('M192 290L234 372H192Z')],
  CRUISE: [...LORRY, d_('M36 236H300V292H36Z'), d_('M300 236L372 264L300 292Z'), d_('M60 308H324V364H60Z'), d_('M324 308L396 336L324 364Z'), slot(96, 236, 16, 56), slot(120, 308, 16, 56)],
  COASTAL: [...LORRY, box(92, 318, 40, 60), d_('M46 300L300 168L334 232L80 364Z'), ink('M300 168L334 232L318 240L284 176Z'), slot(160, 262, 16, 66), box(240, 250, 40, 128)],
  RECON_SAT: [...SAT, d_('M216 392H296L312 486H200Z'), slot(212, 452, 90, 16), box(236, 176, 40, 72)],
  COMSAT: [...SAT, box(244, 190, 24, 58), d_('M178 108L220 174H292L334 108L296 132H216Z'), box(248, 66, 16, 66)],
  ASAT: [...SAT, box(226, 196, 60, 52), box(272, 204, 190, 36), slot(440, 204, 14, 36), d_('M216 392H296L276 440H236Z')],
  DD: [d_('M140 372V296H190V240H292V296H336V372Z'), d_('M98 372L112 278H156L164 372Z'), box(232, 96, 22, 150), box(184, 150, 116, 18), d_('M206 96L280 70V112L206 130Z'), slot(208, 262, 66, 18), d_('M356 372V322H418L440 372Z'), box(424, 330, 82, 18), d_('M46 372V326H104L114 372Z'), box(6, 334, 52, 18), d_('M4 368H508L444 512H52Z'), slot(46, 458, 424, 16)],
  FF: [d_('M186 388V292H326L350 388Z'), d_('M220 292L250 128H274L304 292Z'), box(236, 108, 52, 30), slot(212, 312, 100, 18), d_('M366 388V340H420L440 388Z'), box(428, 348, 62, 18), d_('M40 386H492L430 512H84Z'), box(40, 366, 130, 24), slot(84, 370, 40, 12), slot(84, 458, 368, 16)],
  CV: [d_('M308 338V238H326V180H406V238H428V338Z'), box(358, 96, 18, 90), box(330, 120, 76, 16), slot(336, 204, 58, 18), d_('M40 320L28 250L76 312H150L204 326L150 338H52Z'), d_('M170 318L158 262L200 310H250L294 326L250 336H180Z'), d_('M2 336H510L486 380H26Z'), d_('M44 380H472L430 512H92Z'), slot(92, 456, 356, 16)],
  LH: [d_('M326 300V196H412V300Z'), box(360, 128, 16, 70), slot(340, 218, 56, 20), d_('M78 300V258Q78 240 100 240H176L216 268L176 290H100Z'), d_('M78 262L20 250V232L84 246Z'), box(128, 208, 14, 34), box(56, 196, 160, 16), d_('M10 298H472L508 326L446 512H24Z'), slot(36, 392, 96, 100), slot(150, 456, 300, 16)],
  AO: [d_('M34 400V250H76V206H132V400Z'), slot(48, 272, 70, 20), box(96, 150, 16, 62), box(196, 176, 22, 224), box(160, 196, 96, 20), box(320, 176, 22, 224), box(284, 196, 96, 20), ink('M168 214Q207 300 246 214H230Q207 270 184 214Z'), d_('M172 400V362Q224 318 272 362V400Z'), d_('M296 400V362Q348 318 396 362V400Z'), d_('M12 398H498L450 512H46Z'), slot(46, 458, 420, 16)],
};
const drawn = (k) => ({ icons: 'original', ship: DRAWN[k] });
const FLEET = { CV: drawn('CV'), DD: drawn('DD'), FF: drawn('FF'), LH: drawn('LH'), AO: drawn('AO') };

/** Unit type glyph (config/units) -> icon, or [icon, how to clean it]. */
export const UNITS = {
  '⊠': drawn('INFANTRY'), '⊠̸': 'apc', '⬭': 'tank', '●': 'field-gun', '⊠ᵛ': 'parachute', SF: 'jeep', '⊞': 'truck',
  '✈F': drawn('FIGHTER'), '✈A': drawn('STRIKE'), '✈B': drawn('BOMBER'), '✈E': drawn('AEW'), '✈T': drawn('TANKER'), '✈H': 'helicopter', '✈C': drawn('TRANSPORT'), '✈S': drawn('SIGINT'),
  ...FLEET, SS: 'submarine',
  '△L': 'missile-launcher', '△S': 'anti-aircraft-gun', '▲B': drawn('BALLISTIC'), '▲C': drawn('CRUISE'), '▲S': drawn('COASTAL'),
  '◇R': drawn('ISR'), '◇S': drawn('UCAV'), '◉': drawn('RECON_SAT'), SR: drawn('SR'), '◎': drawn('COMSAT'), '⊗': drawn('ASAT'),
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

const INK = readFileSync('src/config/tokens.ts', 'utf8').match(/mapArt[\s\S]*?\bink: '(#[0-9a-fA-F]{6})'/)[1];
/** A drawing from parts: our own polygons, or game-icons parts each fitted into its box. */
const compose = (parts) => parts.map((p) => (p.d ? `<path fill="currentColor" d="${p.d}" vector-effect="non-scaling-stroke"/>` : p.ink ? `<path fill="${INK}" stroke="none" d="${p.ink}"/>` : clean(p.icon, p.o, p.box).body)).join('');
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
  if (v.ship) return v.icons === 'original' ? 'drawn for this game' : `composed from game-icons parts: ${v.icons}`;
  const o = Array.isArray(v) ? v[1] : {};
  const did = [o.below !== undefined || o.above !== undefined || o.drop ? 'clutter cut away' : '', o.clip !== undefined ? 'cut at the waterline' : '', o.rot ? `turned ${o.rot} deg` : '', o.flip ? 'mirrored to face right' : ''].filter(Boolean);
  return ['recoloured, outlined, stood on the ground line', ...did].join('; ');
};
const types = [...readFileSync('src/config/units.ts', 'utf8').matchAll(/^\s+([A-Z_]+): \{ domain: '(\w+)', label: '([^']+)', icon: '([^']+)'/gm)];
const own = types.filter(([, , , , g]) => UNITS[g]?.icons === 'original').length;
const SRC = 'game-icons.net (github.com/game-icons/icons)', LIC = 'CC BY 3.0', BY = 'Lorc, Delapouite and other game-icons.net authors';
const rows = [
  ...types.map(([, code, dom, label, g]) => UNITS[g]?.icons === 'original' ? `| ${code} | ${label} (${dom}) | own drawing | this project | project | - | original |` : `| ${code} | ${label} (${dom}) | ${units[g] ? units[g].icon : 'MISSING'} | ${SRC} | ${LIC} | ${BY} | adapted: ${UNITS[g] ? note(UNITS[g]) : '-'} |`),
  ...Object.entries(PLACES).map(([n, v]) => `| ${n} | development / place | ${places[n].icon} | ${SRC} | ${LIC} | ${BY} | adapted: ${note(v)} |`),
];
const missing = types.filter(([, , , , g]) => !units[g]).length;
writeFileSync('../docs/ASSET_MANIFEST.md', `# Map art asset manifest

GENERATED by \`codebase/scripts/art/build-map-icons.mjs\`; do not edit by hand. Every unit is seen from the side, facing
right, with nothing around it. Unit icons marked "own drawing" were drawn for this game; all others are game-icons.net
icons (CC BY 3.0: credit in docs/CREDITS_ICONS.md), adapted: recoloured (config/tokens \`mapArt\`), given the map's
outline and hard shadow and stood on one ground line. Stages (S1 cleared, S2 building, X pillaged, R repair) are drawn
from the same base icon in features/paper/paper.tsx, with game-icons' crane as the works mark.

Towns are not one icon: a city zone is several houses (house, family-house, hut, modern-city, church, clock-tower), more
and taller the more people the province has (CITY_TIERS), laid out differently for every town.

## Completeness

| | count |
|---|---|
| unit types | ${types.length} (${types.length - missing} drawn, ${missing} missing) |
| places and parts | ${Object.keys(PLACES).length} |
| original art | ${own} |
| adapted open-source icons | ${types.length - missing - own + Object.keys(PLACES).length} |
| state variants per development | 5 (normal, S1, S2, X, R), all from the base icon |

## Assets

| code / name | kind | icon | source | licence | attribution | original / adapted |
|---|---|---|---|---|---|---|
${rows.join('\n')}
`);
console.log(Object.keys(units).length, 'unit icons,', Object.keys(places).length, 'place icons; manifest', rows.length, 'rows,', missing, 'missing');
