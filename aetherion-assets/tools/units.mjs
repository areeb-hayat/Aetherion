// Paper-cut units. EVERY MODEL HAS ITS OWN GEOMETRY (not a recolour): hull, turret, wings, funnels, sails differ by model.
// Seeded pools only vary the finish (palette, camo, antennas, markings). True side profiles facing right; ground/waterline near y=400.
import { paper, rng, pick, hash, mix, R, bar, ng, clipTo, spline } from './paper.mjs';

const base = { ink: '#2b2622', glass: '#6f98a8', rubber: '#2f2b27', metal: '#8b8579', accent: '#c8553d', light: '#d9d3c4', rust: '#7d3f2f', gold: '#d9a23b' };
const pal = (body, camoA, camoB, extra = {}) => ({ ...base, body, dark: mix(body, '#1f1d16', 0.42), camoA, camoB, ...extra });
const LAND = { olive: pal('#6b7a3a', '#4d5a2a', '#8a8a52'), sand: pal('#b59c63', '#8c7a48', '#cdb98a'), grey: pal('#6f786f', '#4b524d', '#939a8f'), dark: pal('#4f5d44', '#38432f', '#6b7550'), ghost: pal('#59626b', '#424a52', '#76808a', { glass: '#58b4c0' }) };
const AIR = { slate: pal('#7f8e9b', '#5f6e7b', '#a3b0ba'), grey: pal('#8b9096', '#666b72', '#b3b7bc'), green: pal('#6b7a3a', '#4d5a2a', '#8a9258'), ghost: pal('#6c7480', '#515963', '#868e99'), sand: pal('#b59c63', '#8c7a48', '#cdb98a') };
const NAV = { haze: pal('#8b979f', '#6c7983', '#aab5bb'), steel: pal('#76828c', '#56626b', '#97a3ab'), dark: pal('#5f6a73', '#444e56', '#7d8991') };
const SUB = { black: pal('#3b434b', '#2b3238', '#505a63', { rust: '#6e3b2f' }), grey: pal('#58626b', '#3f484f', '#75808a', { rust: '#6e3b2f' }), navy: pal('#43556b', '#2f3d4f', '#5d7189', { rust: '#6e3b2f' }) };
const SKIN = ['#e3b894', '#c98f62', '#a06a45', '#7a4b30', '#f0cfae', '#5c3a26'];

const mk = (seed, set, o) => { const r0 = rng(seed), name = o.palette || pick(r0, Object.keys(set)); const p = paper(seed, { ...set[name], skin: SKIN[Math.floor(r0() * SKIN.length)] }); return { p, P: p.piece, M: p.mark, camo: p.camo, r: p.r }; };
const wheels = (P, M, xs, y, r) => xs.forEach((x) => { M(ng(x, y, r, r, 10), 'dark'); P(ng(x, y, r * 0.68, r * 0.68, 10), 'metal', { lift: 0 }); M(ng(x, y, r * 0.24, r * 0.24, 6), 'ink'); });
const links = (M, x0, x1, y) => { for (let x = x0; x < x1; x += 22) M(R(x, y, 10, 6), 'ink'); };
const trackRun = (P, M, x0, x1, top, gnd, rr, n, wy) => {
  P([[x0, gnd - 28], [x0 + 38, top], [x1 - 50, top], [x1, gnd - 34], [x1 - 14, gnd - 4], [x1 - 40, gnd], [x0 + 38, gnd], [x0 + 8, gnd - 6]], 'rubber', { lift: 1 });
  const xs = Array.from({ length: n }, (_, i) => x0 + 82 + i * ((x1 - x0 - 170) / (n - 1))); wheels(P, M, xs, wy, rr);
  P(ng(x0 + 26, wy - 2, rr * 1.15, rr * 1.15, 10), 'metal', { lift: 0 }); M(ng(x0 + 26, wy - 2, rr * 0.4, rr * 0.4, 6), 'ink'); P(ng(x1 - 32, wy, rr, rr, 10), 'metal', { lift: 0 }); M(ng(x1 - 32, wy, rr * 0.35, rr * 0.35, 6), 'ink'); links(M, x0 + 20, x1 - 30, gnd - 6); };

/* =============================================== ARMOUR =============================================== */
export function mbt(seed, o = {}) { // Leopard-style: long flat hull, big wedge turret, long smoothbore
  const { P, M, camo, r, p } = mk(seed, LAND, { palette: 'olive', ...o });
  trackRun(P, M, 100, 890, 330, 400, 34, 7, 364);
  const hull = P([[120, 332], [120, 284], [160, 262], [760, 262], [878, 322], [884, 332]], 'body'); camo(hull, ['camoA', 'camoB'], 6, 64);
  M([[764, 266], [872, 322], [800, 326], [744, 290]], 'dark'); M(R(580, 272, 110, 10), 'ink'); M(R(610, 266, 30, 5), 'metal'); for (let i = 0; i < 4; i++) M(R(190 + i * 50, 272, 34, 12), 'dark');
  for (let i = 0; i < 5; i++) P([[198 + i * 124, 298], [310 + i * 124, 298], [312 + i * 124, 346], [198 + i * 124, 346]], i % 2 ? 'body' : 'dark', { lift: 0.5 });
  P(bar(716, 214, 1012, 210, 18), 'metal', { lift: 0.6 }); P(R(860, 196, 42, 20), 'dark', { lift: 0.5 }); P([[988, 198], [1012, 198], [1012, 224], [988, 224]], 'ink', { lift: 0.3 });
  P([[250, 262], [256, 200], [318, 194], [322, 262]], 'dark', { lift: 0.7 });
  const t = P([[300, 262], [322, 196], [400, 168], [640, 168], [716, 202], [738, 262]], 'body', { lift: 1.2 }); camo(t, ['camoA', 'camoB'], 3, 44);
  M([[640, 176], [712, 206], [736, 258], [650, 258]], 'dark'); P([[700, 196], [738, 204], [740, 250], [708, 252]], 'ink', { lift: 0.3 });
  P([[440, 168], [446, 144], [506, 144], [512, 168]], 'body', { lift: 0.8 }); M(R(450, 148, 56, 8), 'glass'); P([[560, 168], [564, 150], [610, 150], [614, 168]], 'dark', { lift: 0.6 }); P(R(618, 140, 54, 28), 'dark', { lift: 0.8 }); M(R(652, 146, 14, 16), 'glass');
  P(bar(452, 134, 536, 128, 8), 'ink', { lift: 0.4 }); for (let i = 0; i < pick(r, [1, 2]); i++) P(bar(300 + i * 26, 200, 270 + i * 26, 90, 6), 'ink', { lift: 0.3 }); for (let i = 0; i < 4; i++) M(R(590 + i * 24, 206, 14, 12), 'ink'); M(ng(450, 330, 11, 11, 8), 'accent');
  return p.svg(seed);
}
export function castTank(seed, o = {}) { // T-72 style: low long hull, small round dome turret, fuel drums, log, no skirts
  const { P, M, camo, r, p } = mk(seed, LAND, { palette: 'dark', ...o });
  trackRun(P, M, 110, 880, 340, 400, 34, 6, 366); for (let i = 0; i < 3; i++) M(ng(300 + i * 190, 346, 11, 11, 8), 'metal');
  P([[136, 336], [800, 336], [802, 346], [140, 346]], 'dark', { lift: 0.5 }); P([[790, 336], [866, 344], [862, 384], [800, 376]], 'rubber', { lift: 0.6 });
  const hull = P([[116, 340], [116, 306], [150, 286], [690, 286], [880, 334], [884, 342]], 'body'); camo(hull, ['camoA', 'camoB'], 5, 70);
  M([[694, 290], [872, 332], [760, 336], [690, 312]], 'dark'); P(bar(560, 282, 760, 300, 16), 'dark', { lift: 0.6 }); M(R(600, 296, 40, 8), 'ink');
  P(bar(140, 270, 340, 270, 18), 'dark', { lift: 0.7 }); for (let i = 0; i < 3; i++) M(R(170 + i * 60, 262, 8, 16), 'ink');
  P(R(350, 258, 50, 28), 'dark', { lift: 0.7 }); P(R(406, 258, 50, 28), 'dark', { lift: 0.7 }); M(R(358, 262, 34, 4), 'ink'); M(R(414, 262, 34, 4), 'ink');
  P(bar(654, 238, 992, 238, 17), 'metal', { lift: 0.6 }); P(R(800, 222, 34, 18), 'dark', { lift: 0.5 }); P(R(972, 228, 22, 20), 'ink', { lift: 0.3 });
  const t = P([[372, 286], [392, 226], [430, 192], [490, 172], [560, 172], [620, 192], [662, 226], [680, 286]], 'body', { lift: 1.2 }); camo(t, ['camoA', 'camoB'], 3, 40); M([[560, 176], [640, 204], [670, 250], [676, 282], [610, 282], [600, 210]], 'dark');
  for (let i = 0; i < 3; i++) M(R(600 + i * 16, 206 + i * 22, 24, 20), 'camoA');
  P([[420, 190], [424, 164], [472, 160], [476, 184]], 'dark', { lift: 0.7 }); M(R(428, 168, 44, 6), 'glass'); P(bar(440, 158, 520, 150, 7), 'ink', { lift: 0.3 }); P(ng(528, 178, 22, 8, 8), 'dark', { lift: 0.5 });
  P(R(634, 196, 26, 20), 'dark', { lift: 0.7 }); M(R(650, 200, 8, 12), 'glass'); for (let i = 0; i < 3; i++) M(R(420 + i * 18, 212, 10, 22), 'ink'); M(ng(480, 322, 11, 11, 8), 'accent');
  return p.svg(seed);
}
export function futureTank(seed, o = {}) { // unmanned turret: sleek tall wedge hull, low flat turret, sensor mast, APS launchers
  const { P, M, camo, r, p } = mk(seed, LAND, { palette: 'ghost', ...o });
  trackRun(P, M, 110, 900, 344, 400, 21, 9, 378);
  const hull = P([[122, 346], [122, 282], [190, 254], [700, 254], [896, 326], [900, 346]], 'body'); camo(hull, ['camoA', 'camoB'], 3, 60);
  P([[196, 304], [830, 304], [850, 358], [200, 358]], 'dark', { lift: 0.5 }); for (let i = 0; i < 9; i++) M(bar(240 + i * 66, 308, 240 + i * 66, 354, 4), 'ink');
  M([[704, 260], [890, 326], [790, 330], [690, 286]], 'dark'); M(R(560, 264, 100, 9), 'glass');
  P(bar(660, 226, 992, 222, 14), 'metal', { lift: 0.6 }); P(R(940, 214, 40, 16), 'dark', { lift: 0.4 });
  P([[300, 254], [306, 206], [380, 204], [384, 254]], 'dark', { lift: 0.8 }); M(R(312, 216, 60, 8), 'ink');
  const t = P([[372, 254], [388, 214], [440, 200], [640, 200], [676, 216], [696, 254]], 'body', { lift: 1.2 }); camo(t, ['camoA'], 2, 36);
  P(bar(440, 200, 440, 134, 8), 'ink', { lift: 0.4 }); P(ng(440, 124, 17, 17, 8), 'dark', { lift: 0.8 }); M(ng(446, 124, 8, 8, 6), 'glass'); P(R(520, 186, 50, 16), 'dark', { lift: 0.7 }); M(R(556, 190, 10, 8), 'glass');
  for (let i = 0; i < 3; i++) P(bar(580 + i * 26, 200, 598 + i * 26, 176, 12), 'dark', { lift: 0.5 }); M(ng(480, 328, 11, 11, 8), 'accent');
  return p.svg(seed);
}

/* ============================================= MECHANISED ============================================= */
export function tracked(seed, o = {}) { // IFV: boxy tracked hull, centre turret with autocannon + ATGM
  const { P, M, camo, r, p } = mk(seed, LAND, { palette: 'grey', ...o });
  trackRun(P, M, 120, 850, 340, 400, 27, 6, 370);
  const hull = P([[128, 342], [128, 262], [170, 238], [560, 238], [700, 252], [844, 318], [848, 342]], 'body'); camo(hull, ['camoA', 'camoB'], 5, 64);
  P([[130, 270], [168, 244], [168, 336], [130, 336]], 'dark', { lift: 0.3 }); M(R(138, 292, 22, 8), 'ink'); for (let i = 0; i < 3; i++) { M(ng(260 + i * 90, 278, 14, 14, 8), 'dark'); M(ng(260 + i * 90, 278, 6, 6, 6), 'ink'); }
  for (let i = 0; i < 5; i++) P([[196 + i * 122, 302], [308 + i * 122, 302], [310 + i * 122, 352], [196 + i * 122, 352]], i % 2 ? 'body' : 'dark', { lift: 0.5 });
  M(R(700, 262, 100, 10), 'ink'); M([[706, 258], [830, 318], [760, 322], [700, 280]], 'dark');
  P(bar(668, 186, 880, 184, 12), 'metal', { lift: 0.6 }); P(bar(668, 186, 744, 186, 22), 'dark', { lift: 0.7 }); P(bar(668, 210, 760, 210, 6), 'ink', { lift: 0.3 });
  const t = P([[392, 238], [410, 168], [460, 146], [620, 146], [664, 172], [684, 238]], 'body', { lift: 1.2 }); camo(t, ['camoA', 'camoB'], 2, 36); M([[620, 152], [664, 176], [680, 234], [626, 234]], 'dark');
  P(R(430, 160, 70, 56), 'dark', { lift: 0.8 }); M(ng(452, 176, 9, 9, 8), 'ink'); M(ng(452, 200, 9, 9, 8), 'ink'); P([[520, 146], [526, 118], [586, 116], [592, 146]], 'body', { lift: 0.7 }); M(R(530, 122, 54, 8), 'glass'); P(R(580, 124, 40, 22), 'dark', { lift: 0.7 }); M(R(606, 128, 10, 12), 'glass');
  for (let i = 0; i < 4; i++) M(R(660, 186 + i * 11, 12, 7), 'ink'); P(bar(440, 160, 420, 70, 6), 'ink', { lift: 0.3 }); M(ng(500, 330, 12, 12, 8), 'accent');
  return p.svg(seed);
}
export function wheeled(seed, o = {}) { // 8x8 carrier: four big tyres, tall slab hull, roof weapon station
  const { P, M, camo, r, p } = mk(seed, LAND, { palette: 'sand', ...o });
  const hull = P([[120, 346], [120, 196], [162, 170], [560, 170], [640, 184], [800, 262], [860, 296], [866, 346]], 'body'); camo(hull, ['camoA', 'camoB'], 6, 64);
  P([[640, 190], [800, 264], [840, 294], [700, 294], [660, 220]], 'dark'); M(R(664, 214, 90, 40), 'glass'); M(R(444, 196, 60, 44), 'glass'); M(R(520, 196, 60, 44), 'glass'); M(R(130, 214, 24, 100), 'dark'); M(bar(300, 180, 300, 330, 5), 'dark'); M(bar(420, 180, 420, 330, 5), 'dark');
  for (let i = 0; i < 4; i++) M(R(180 + i * 70, 292, 54, 28), 'camoA');
  P([[470, 170], [474, 142], [560, 140], [566, 170]], 'dark', { lift: 0.8 }); P(bar(556, 154, 640, 154, 9), 'metal', { lift: 0.5 }); M(R(486, 148, 24, 10), 'glass'); P(bar(260, 170, 240, 90, 6), 'ink', { lift: 0.3 }); P(R(320, 150, 60, 20), 'dark', { lift: 0.6 });
  [[250, 358], [372, 358], [640, 358], [762, 358]].forEach(([x, y]) => { M(ng(x, y - 8, 62, 62, 10), 'ink'); P(ng(x, y, 46, 46, 12), 'rubber', { lift: 0.8 }); P(ng(x, y, 26, 26, 8), 'metal', { lift: 0 }); M(ng(x, y, 9, 9, 6), 'ink'); for (let a = 0; a < 8; a++) M(ng(x + Math.cos(a * 0.785) * 36, y + Math.sin(a * 0.785) * 36, 4, 4, 4), 'dark'); });
  M(ng(520, 300, 12, 12, 8), 'accent');
  return p.svg(seed);
}
export function mrap(seed, o = {}) { // MRAP: tall V-hull box, small thick windows, high ground clearance, gunner ring, spare wheel
  const { P, M, camo, r, p } = mk(seed, LAND, { palette: 'olive', ...o });
  P([[170, 328], [820, 334], [790, 354], [200, 350]], 'dark', { lift: 0.6 });
  const cab = P([[130, 330], [130, 150], [158, 126], [470, 126], [520, 150], [566, 290], [566, 330]], 'body'); camo(cab, ['camoA', 'camoB'], 5, 56);
  const hood = P([[560, 330], [560, 232], [700, 214], [850, 250], [872, 300], [870, 330]], 'body'); camo(hood, ['camoA', 'camoB'], 2, 40);
  M(R(430, 156, 78, 60), 'glass'); M(R(310, 156, 82, 60), 'glass'); M(bar(406, 140, 406, 320, 5), 'dark'); M(bar(300, 140, 300, 320, 5), 'dark'); M([[560, 236], [680, 220], [700, 246], [566, 262]], 'dark'); M(R(780, 252, 40, 18), 'light'); M(R(836, 276, 28, 12), 'gold');
  P([[220, 126], [226, 84], [330, 84], [336, 126]], 'dark', { lift: 0.8 }); M(R(236, 94, 90, 12), 'ink'); P(bar(330, 100, 430, 96, 9), 'metal', { lift: 0.5 }); P(bar(160, 126, 134, 30, 6), 'ink', { lift: 0.3 }); P(bar(190, 126, 176, 48, 6), 'ink', { lift: 0.3 });
  P(ng(106, 250, 42, 42, 10), 'rubber', { lift: 0.8 }); M(ng(106, 250, 20, 20, 8), 'metal'); P([[130, 330], [124, 340], [872, 346], [870, 330]], 'dark', { lift: 0.3 });
  [[250, 352], [700, 352]].forEach(([x, y]) => { M(ng(x, y - 6, 64, 64, 10), 'ink'); P(ng(x, y, 50, 50, 12), 'rubber', { lift: 0.8 }); P(ng(x, y, 28, 28, 8), 'metal', { lift: 0 }); M(ng(x, y, 10, 10, 6), 'ink'); });
  M(ng(480, 290, 12, 12, 8), 'accent');
  return p.svg(seed);
}

/* ================================================ AIR ================================================ */
export function delta(seed, o = {}) { // multirole: canard-delta, side intake, tall single fin, belly stores
  const { P, M, camo, r, p } = mk(seed, AIR, { palette: 'grey', ...o });
  P([[110, 262], [66, 70], [176, 54], [320, 246]], 'body', { lift: 1 }); M([[92, 126], [124, 122], [132, 250], [100, 256]], 'dark'); M(ng(178, 130, 22, 22, 8), 'accent'); M(R(96, 70, 90, 12), 'accent');
  P([[90, 326], [30, 350], [230, 350], [250, 326]], 'dark', { lift: 0.8 });
  for (let i = 0; i < 2; i++) { P(bar(330 + i * 150, 396, 520 + i * 150, 396, 15), 'light', { lift: 0.6 }); P([[520 + i * 150, 388], [552 + i * 150, 396], [520 + i * 150, 404]], 'ink', { lift: 0.3 }); M(R(330 + i * 150, 384, 8, 24), 'accent'); P(bar(420 + i * 150, 366, 420 + i * 150, 388, 8), 'dark', { lift: 0.3 }); }
  P([[470, 372], [510, 358], [640, 358], [690, 380], [640, 410], [510, 410]], 'light', { lift: 0.7 });
  P([[360, 346], [660, 346], [680, 364], [380, 368]], 'dark', { lift: 0.6 });
  const f = P([[64, 306], [112, 268], [300, 246], [540, 238], [720, 246], [870, 274], [1012, 314], [880, 340], [740, 362], [300, 366], [120, 352]], 'body', { lift: 1.2 }); camo(f, ['camoA', 'camoB'], 5, 80);
  P([[880, 276], [1012, 314], [880, 338]], 'dark', { lift: 0.5 }); M(bar(1000, 314, 1060, 316, 5), 'ink');
  P([[40, 288], [100, 274], [100, 346], [40, 336]], 'metal', { lift: 0.6 }); M([[40, 302], [78, 298], [78, 330], [40, 326]], 'ink');
  P([[560, 246], [668, 226], [720, 252], [610, 262]], 'dark', { lift: 0.8 });
  P([[610, 242], [662, 186], [770, 170], [850, 206], [884, 252]], 'glass', { lift: 0.9 }); M(bar(756, 174, 750, 246, 8), 'dark'); M(bar(660, 192, 656, 246, 8), 'dark');
  P([[620, 318], [820, 300], [800, 360], [650, 372]], 'dark', { lift: 0.8 }); M([[670, 324], [806, 312], [790, 352], [684, 358]], 'ink');
  M(ng(470, 300, 24, 24, 10), 'accent'); M(ng(470, 300, 12, 12, 8), 'light'); M(R(300, 276, 80, 8), 'dark'); M(R(300, 312, 50, 8), 'dark');
  return p.svg(seed);
}
export function sweptWing(seed, o = {}) { // 1950s swept-wing: round nose intake, bubble canopy, tall swept fin, drop tanks
  const { P, M, camo, r, p } = mk(seed, AIR, { palette: 'slate', ...o });
  P([[160, 276], [112, 70], [186, 54], [270, 264]], 'body', { lift: 1 }); M(R(122, 80, 56, 12), 'accent'); M(ng(180, 150, 20, 20, 8), 'accent');
  P([[130, 312], [60, 306], [60, 322], [220, 330]], 'dark', { lift: 0.8 });
  for (let i = 0; i < 2; i++) { P([[400 + i * 220, 388], [440 + i * 220, 372], [560 + i * 220, 372], [590 + i * 220, 396], [560 + i * 220, 420], [440 + i * 220, 420]], 'light', { lift: 0.7 }); M(R(520 + i * 220, 376, 8, 40), 'accent'); }
  P([[380, 346], [700, 346], [720, 364], [400, 368]], 'dark', { lift: 0.6 });
  const f = P([[60, 304], [150, 276], [330, 266], [600, 268], [820, 278], [920, 296], [960, 316], [920, 340], [820, 354], [600, 360], [330, 362], [150, 352]], 'body', { lift: 1.2 }); camo(f, ['camoA', 'camoB'], 4, 80);
  P([[40, 296], [100, 284], [100, 340], [40, 332]], 'metal', { lift: 0.6 }); M([[40, 306], [76, 302], [76, 326], [40, 322]], 'ink');
  M([[948, 292], [968, 316], [948, 342], [924, 336], [932, 296]], 'ink'); M([[940, 306], [958, 316], [940, 330]], 'light');
  P([[500, 270], [534, 214], [600, 200], [680, 224], [704, 272]], 'glass', { lift: 0.9 }); M(bar(594, 204, 590, 268, 7), 'dark');
  M(R(700, 300, 110, 8), 'dark'); M(ng(430, 314, 22, 22, 10), 'accent'); M(ng(430, 314, 11, 11, 8), 'light'); M([[290, 306], [350, 302], [350, 316], [290, 320]], 'dark');
  return p.svg(seed);
}
export function stealth(seed, o = {}) { // faceted, twin canted fins (both seen), flush canopy, chin intakes, no external stores
  const { P, M, camo, r, p } = mk(seed, AIR, { palette: 'ghost', ...o });
  P([[210, 262], [186, 86], [258, 70], [380, 248]], 'dark', { lift: 0.8 }); P([[130, 262], [96, 96], [180, 80], [300, 250]], 'body', { lift: 1 }); M([[110, 150], [150, 142], [168, 250], [122, 256]], 'dark'); M(ng(176, 150, 20, 20, 8), 'accent');
  P([[70, 320], [20, 340], [240, 352], [270, 322]], 'dark', { lift: 0.8 });
  P([[50, 304], [140, 268], [420, 242], [640, 238], [820, 262], [1012, 316], [860, 340], [740, 352], [660, 372], [300, 366], [130, 350]], 'body', { lift: 1.2 });
  for (let i = 0; i < 5; i++) M(bar(240 + i * 120, 252, 260 + i * 120, 356, 5), 'dark'); M([[420, 242], [640, 238], [660, 262], [440, 266]], 'camoB');
  P([[40, 288], [110, 276], [110, 346], [40, 340]], 'metal', { lift: 0.6 }); M([[40, 300], [86, 296], [86, 328], [40, 324]], 'ink');
  P([[560, 242], [616, 196], [740, 184], [830, 226], [850, 252]], 'glass', { lift: 0.9 }); M(bar(738, 188, 734, 244, 7), 'dark');
  P([[580, 318], [780, 304], [800, 346], [640, 370]], 'dark', { lift: 0.8 }); M([[640, 322], [772, 312], [784, 338], [660, 352]], 'ink'); P([[880, 290], [1012, 316], [880, 334]], 'dark', { lift: 0.5 });
  M(ng(470, 304, 22, 22, 10), 'accent'); M(ng(470, 304, 11, 11, 8), 'light');
  return p.svg(seed);
}

/* ============================================ HELICOPTERS ============================================ */
const rotor = (P, M, hx, hy, len) => { P(R(hx - 30, hy - 14, 60, 26), 'metal', { lift: 0.8 }); P(bar(hx - len, hy + 8, hx - 30, hy - 2, 13), 'ink', { lift: 0.6 }); P(bar(hx + 30, hy - 2, hx + len, hy + 12, 13), 'ink', { lift: 0.6 }); M(R(hx - len, hy - 2, 30, 12), 'accent'); M(R(hx + len - 30, hy + 4, 30, 12), 'accent'); };
export function apache(seed, o = {}) { // slim stepped tandem cockpit, nacelles, chin sensor, stub wings, tail wheel
  const { P, M, camo, r, p } = mk(seed, AIR, { palette: 'green', ...o });
  P([[60, 214], [340, 238], [340, 268], [60, 246]], 'body', { lift: 1 }); P([[46, 246], [34, 128], [100, 114], [132, 240]], 'dark', { lift: 0.9 }); M(ng(76, 168, 13, 13, 8), 'accent'); P([[100, 244], [70, 266], [240, 270], [250, 252]], 'dark', { lift: 0.7 });
  M(bar(66, 196, 146, 262, 9), 'ink'); M(bar(66, 262, 146, 196, 9), 'ink'); P(bar(150, 262, 130, 340, 8), 'ink', { lift: 0.3 }); P(ng(128, 352, 16, 16, 8), 'rubber', { lift: 0.8 });
  P([[430, 208], [456, 160], [640, 154], [690, 206]], 'dark', { lift: 0.9 }); M(ng(430, 190, 16, 22, 8), 'ink'); M([[470, 172], [640, 166], [640, 178], [472, 184]], 'metal');
  const b = P([[300, 252], [350, 222], [440, 206], [600, 204], [720, 214], [800, 250], [900, 284], [940, 312], [900, 342], [760, 352], [400, 352], [330, 312]], 'body', { lift: 1.2 }); camo(b, ['camoA', 'camoB'], 4, 64);
  P([[700, 250], [736, 190], [800, 186], [850, 232], [880, 262]], 'glass', { lift: 0.9 }); P([[580, 222], [610, 160], [690, 154], [716, 214]], 'glass', { lift: 0.9 }); M(bar(630, 160, 640, 216, 7), 'dark'); M(bar(772, 192, 790, 250, 7), 'dark');
  P([[900, 290], [998, 316], [976, 346], [900, 340]], 'dark', { lift: 0.8 }); M(ng(978, 326, 14, 14, 8), 'glass'); P(bar(800, 370, 944, 380, 10), 'ink', { lift: 0.5 }); P(R(770, 350, 50, 22), 'dark', { lift: 0.7 });
  P([[430, 324], [640, 320], [654, 340], [440, 346]], 'body', { lift: 0.8 }); P([[400, 342], [470, 338], [520, 358], [470, 384], [400, 380]], 'dark', { lift: 0.8 }); M(ng(486, 360, 12, 12, 8), 'ink');
  for (let i = 0; i < 4; i++) { P(bar(560, 350 + i * 12, 670, 350 + i * 12, 9), 'light', { lift: 0.3 }); P([[670, 346 + i * 12], [694, 350 + i * 12], [670, 354 + i * 12]], 'ink', { lift: 0.2 }); }
  P(bar(520, 206, 520, 108, 20), 'dark', { lift: 0.7 }); rotor(P, M, 520, 100, 400);
  P(bar(600, 346, 600, 400, 9), 'ink', { lift: 0.3 }); P(ng(600, 408, 18, 18, 8), 'rubber', { lift: 0.8 }); P(bar(740, 350, 740, 396, 9), 'ink', { lift: 0.3 }); P(ng(740, 408, 18, 18, 8), 'rubber', { lift: 0.8 });
  return p.svg(seed);
}
export function hind(seed, o = {}) { // deep belly, double bubble canopy, big wing with pods, short boom, wheeled gear
  const { P, M, camo, r, p } = mk(seed, AIR, { palette: 'sand', ...o });
  P([[100, 216], [370, 232], [370, 274], [100, 250]], 'body', { lift: 1 }); P([[80, 250], [70, 140], [140, 128], [170, 244]], 'dark', { lift: 0.9 }); M(ng(112, 184, 14, 14, 8), 'accent'); M(bar(70, 200, 150, 280, 9), 'ink'); M(bar(70, 280, 150, 200, 9), 'ink');
  P([[130, 246], [100, 268], [260, 276], [280, 256]], 'dark', { lift: 0.7 });
  P([[470, 196], [490, 138], [640, 132], [690, 188]], 'dark', { lift: 0.9 }); P(ng(470, 168, 22, 30, 8), 'ink', { lift: 0.4 });
  const b = P([[330, 214], [430, 184], [640, 178], [760, 196], [850, 240], [940, 270], [980, 304], [940, 340], [830, 372], [570, 394], [400, 392], [320, 342]], 'body', { lift: 1.2 }); camo(b, ['camoA', 'camoB'], 5, 70);
  P([[750, 234], [770, 186], [830, 180], [880, 222], [900, 252]], 'glass', { lift: 0.9 }); P([[880, 262], [900, 232], [950, 240], [978, 292], [930, 300]], 'glass', { lift: 0.9 }); M(bar(812, 184, 820, 246, 7), 'dark'); M(bar(910, 240, 924, 296, 6), 'dark');
  for (let i = 0; i < 5; i++) M(R(420 + i * 54, 250, 30, 28), 'glass');
  P([[420, 340], [760, 330], [790, 352], [440, 366]], 'body', { lift: 0.8 }); for (let i = 0; i < 3; i++) { P([[470 + i * 90, 352], [546 + i * 90, 352], [556 + i * 90, 380], [470 + i * 90, 384]], 'dark', { lift: 0.7 }); M(ng(552 + i * 90, 368, 8, 12, 6), 'ink'); }
  P(bar(560, 190, 560, 104, 24), 'dark', { lift: 0.7 }); rotor(P, M, 560, 96, 420);
  P(bar(600, 392, 600, 410, 9), 'ink', { lift: 0.3 }); P(ng(600, 420, 20, 20, 8), 'rubber', { lift: 0.8 }); P(bar(880, 336, 880, 400, 9), 'ink', { lift: 0.3 }); P(ng(880, 414, 14, 14, 8), 'rubber', { lift: 0.8 });
  return p.svg(seed);
}

/* ================================================ NAVAL ================================================ */
const boot = (M, hp, y) => M(clipTo([[40, y - 12], [1030, y - 12], [1030, y + 40], [40, y + 40]], hp), 'rust');
export function ddTower(seed, o = {}) { // flush-deck air-defence destroyer: one tall pyramid mast with a dome, long clean hull, VLS, hangar
  const { P, M, r, p } = mk(seed, NAV, { palette: 'haze', ...o });
  const hp = [[60, 352], [880, 346], [1000, 308], [952, 400], [70, 400]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 392);
  for (let i = 0; i < 26; i++) M(R(140 + i * 28, 362, 12, 7), 'ink'); M(R(300, 374, 50, 14), 'accent'); M(R(90, 350, 800, 4), 'light');
  P([[100, 346], [104, 288], [300, 286], [308, 346]], 'dark', { lift: 0.9 }); M(R(130, 300, 120, 40), 'ink'); M(R(110, 290, 180, 5), 'light');
  P([[330, 346], [338, 282], [540, 270], [640, 300], [660, 346]], 'body', { lift: 1.1 }); M(R(356, 292, 170, 12), 'glass'); M(R(350, 320, 280, 8), 'dark');
  P([[470, 280], [490, 150], [540, 150], [570, 280]], 'dark', { lift: 1 }); P(ng(516, 120, 30, 30, 10), 'light', { lift: 1 }); P(bar(516, 92, 516, 36, 6), 'ink', { lift: 0.3 }); M(R(490, 190, 52, 8), 'ink'); M(R(484, 230, 64, 8), 'ink');
  P([[380, 286], [388, 232], [420, 232], [430, 282]], 'dark', { lift: 0.8 }); P(bar(404, 232, 404, 190, 6), 'ink', { lift: 0.3 }); P(R(376, 186, 56, 10), 'metal', { lift: 0.5 });
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) M(R(690 + i * 22, 322 + j * 11, 16, 8), 'ink');
  P([[870, 346], [878, 306], [926, 298], [948, 346]], 'body', { lift: 1 }); M([[900, 302], [940, 310], [944, 342], [906, 340]], 'dark'); P(bar(936, 320, 1000, 318, 9), 'metal', { lift: 0.5 });
  P(ng(660, 322, 22, 22, 8), 'light', { lift: 0.8 }); P(R(644, 322, 32, 22), 'dark', { lift: 0.6 });
  return p.svg(seed);
}
export function ddGun(seed, o = {}) { // Cold-War gun destroyer: raised forecastle, two raked funnels, lattice mast, radar bedstead, three gun mounts
  const { P, M, r, p } = mk(seed, NAV, { palette: 'steel', ...o });
  const hp = [[60, 372], [500, 368], [520, 340], [880, 336], [1000, 302], [952, 400], [70, 400]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 392);
  for (let i = 0; i < 24; i++) M(R(150 + i * 30, 380, 12, 6), 'ink'); M(R(330, 376, 44, 12), 'accent');
  P([[200, 372], [206, 334], [250, 318], [296, 330], [304, 372]], 'dark', { lift: 1 }); P(bar(290, 336, 400, 324, 14), 'metal', { lift: 0.6 }); P(R(386, 316, 16, 18), 'ink', { lift: 0.3 }); P([[104, 372], [112, 322], [150, 308], [186, 322], [192, 372]], 'dark', { lift: 1 }); P(bar(176, 326, 268, 316, 13), 'metal', { lift: 0.6 }); P(R(256, 308, 14, 18), 'ink', { lift: 0.3 });
  for (let i = 0; i < 2; i++) { const x = 340 + i * 120; P([[x, 368], [x + 8, 262], [x + 84, 262], [x + 96, 368]], 'body', { lift: 0.9 }); M([[x + 6, 266], [x + 86, 266], [x + 88, 284], [x + 6, 284]], 'ink'); M(R(x + 36, 300, 18, 18), 'accent'); }
  P([[600, 338], [610, 270], [694, 248], [776, 270], [790, 338]], 'body', { lift: 1.1 }); M(R(630, 266, 132, 12), 'glass'); M(R(620, 296, 156, 8), 'dark');
  P(bar(690, 248, 700, 110, 11), 'ink', { lift: 0.5 }); P(bar(740, 270, 712, 110, 9), 'ink', { lift: 0.5 }); M(bar(702, 170, 730, 170, 6), 'ink'); P(R(640, 88, 130, 20), 'dark', { lift: 0.9 }); M(R(640, 92, 130, 4), 'light'); P(R(700, 100, 14, 12), 'metal', { lift: 0.4 });
  P([[800, 336], [808, 296], [858, 290], [880, 336]], 'body', { lift: 1 }); P(bar(850, 310, 954, 304, 13), 'metal', { lift: 0.6 }); P([[886, 336], [894, 304], [940, 298], [960, 336]], 'body', { lift: 1 }); P(bar(930, 318, 1030, 312, 13), 'metal', { lift: 0.6 });
  P([[430, 340], [440, 320], [520, 320], [530, 340]], 'light', { lift: 0.6 }); for (let i = 0; i < 3; i++) M(R(540 + i * 14, 322, 8, 14), 'ink');
  return p.svg(seed);
}
export function ddBlock(seed, o = {}) { // flat-sided sloped block superstructure, flat panel arrays, two aft stacks, gun + two VLS blocks, twin hangars
  const { P, M, r, p } = mk(seed, NAV, { palette: 'dark', ...o });
  const hp = [[60, 346], [880, 338], [1004, 298], [956, 400], [70, 400]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 392);
  for (let i = 0; i < 26; i++) M(R(140 + i * 28, 360, 12, 7), 'ink'); M(R(320, 372, 54, 14), 'accent');
  P([[90, 338], [96, 270], [150, 266], [156, 338]], 'dark', { lift: 0.8 }); P([[160, 338], [166, 270], [230, 266], [236, 338]], 'dark', { lift: 0.8 }); M(R(100, 286, 44, 40), 'ink'); M(R(172, 286, 52, 40), 'ink');
  for (let i = 0; i < 2; i++) { const x = 300 + i * 84; P([[x, 338], [x + 10, 236], [x + 62, 236], [x + 76, 338]], 'body', { lift: 0.9 }); M([[x + 8, 240], [x + 64, 240], [x + 66, 254], [x + 8, 254]], 'ink'); }
  P([[450, 338], [468, 258], [500, 228], [700, 228], [750, 262], [770, 338]], 'body', { lift: 1.1 }); for (let i = 0; i < 3; i++) M(R(490 + i * 70, 246, 54, 40), 'glass'); M(R(480, 302, 270, 8), 'dark');
  P([[540, 228], [548, 190], [650, 190], [662, 228]], 'dark', { lift: 0.9 }); M(R(556, 200, 86, 12), 'glass'); P(bar(600, 190, 600, 96, 8), 'ink', { lift: 0.4 }); M(bar(570, 130, 630, 130, 6), 'ink'); P(R(570, 86, 60, 14), 'metal', { lift: 0.5 });
  for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) M(R((k ? 800 : 250) + i * 18, 318 + j * 10, 13, 7), 'ink');
  P([[868, 338], [878, 300], [930, 292], [952, 338]], 'body', { lift: 1 }); M([[900, 298], [940, 304], [946, 334], [906, 332]], 'dark'); P(bar(936, 316, 1004, 314, 9), 'metal', { lift: 0.5 });
  P(ng(196, 262, 18, 18, 8), 'light', { lift: 0.8 });
  return p.svg(seed);
}
const subOf = (seed, o, pal0, f) => { const { P, M, p } = mk(seed, SUB, { palette: pal0, ...o }); f(P, M); return p.svg(seed); };
const hullPts = (x0, x1, cy, hh) => { const top = [], bot = []; for (let i = 0; i <= 24; i++) { const t = i / 24, x = x0 + t * (x1 - x0), h = hh * Math.pow(Math.sin(Math.min(Math.max(t, 0.015), 0.985) * Math.PI), 0.5) * (t > 0.55 ? 1 : 0.94); top.push([x, cy - h]); bot.unshift([x, cy + h * 0.92]); } return [...top, ...bot]; };
export function subAttack(seed, o = {}) { // fast attack boat: slim, small sail forward of centre, bow planes, X-tail
  return subOf(seed, o, 'black', (P, M) => {
    const cy = 340, hp = hullPts(70, 1000, cy, 54);
    P([[130, cy], [66, cy - 100], [130, cy - 100], [210, cy - 34]], 'dark', { lift: 0.8 }); P([[130, cy], [66, cy + 98], [130, cy + 98], [210, cy + 34]], 'dark', { lift: 0.8 }); P([[110, cy - 10], [36, cy - 26], [36, cy + 26], [110, cy + 10]], 'metal', { lift: 0.6 }); M(ng(44, cy, 8, 24, 8), 'ink');
    P(hp, 'body', { lift: 1.1, k: 0.5 }); M(clipTo([[40, cy + 30], [1020, cy + 30], [1020, cy + 120], [40, cy + 120]], hp), 'rust');
    for (let i = 0; i < 18; i++) for (let j = 0; j < 2; j++) M([[230 + i * 26 + j * 13, cy - 6 + j * 20], [243 + i * 26 + j * 13, cy + j * 20], [230 + i * 26 + j * 13, cy + 6 + j * 20], [217 + i * 26 + j * 13, cy + j * 20]], 'dark');
    const sx = 600; P([[sx, cy - 52], [sx + 12, cy - 108], [sx + 28, cy - 124], [sx + 128, cy - 124], [sx + 142, cy - 104], [sx + 160, cy - 50]], 'body', { lift: 1.1 }); M(R(sx + 36, cy - 110, 70, 8), 'glass'); P(bar(sx + 56, cy - 124, sx + 56, cy - 176, 7), 'ink', { lift: 0.4 }); P(bar(sx + 88, cy - 124, sx + 88, cy - 160, 7), 'ink', { lift: 0.4 }); P(R(sx + 44, cy - 184, 24, 10), 'metal', { lift: 0.4 });
    P([[880, cy - 20], [940, cy - 42], [950, cy - 30], [900, cy - 10]], 'dark', { lift: 0.6 }); for (let i = 0; i < 3; i++) M(ng(960, cy - 14 + i * 14, 6, 6, 6), 'ink'); M(ng(sx + 14, cy - 80, 9, 9, 6), 'accent');
  });
}
export function subBoomer(seed, o = {}) { // ballistic: longer and fatter, long missile hump, tall sail well forward with planes mid-sail
  return subOf(seed, o, 'navy', (P, M) => {
    const cy = 340, hp = hullPts(50, 1010, cy, 70);
    P([[120, cy], [52, cy - 90], [120, cy - 90], [200, cy - 40]], 'dark', { lift: 0.8 }); P([[120, cy], [52, cy + 90], [120, cy + 90], [200, cy + 40]], 'dark', { lift: 0.8 }); P([[110, cy - 12], [26, cy - 30], [26, cy + 30], [110, cy + 12]], 'metal', { lift: 0.6 }); M(ng(34, cy, 8, 28, 8), 'ink');
    P(hp, 'body', { lift: 1.1, k: 0.5 }); M(clipTo([[30, cy + 36], [1030, cy + 36], [1030, cy + 130], [30, cy + 130]], hp), 'rust');
    P([[270, cy - 66], [276, cy - 88], [660, cy - 86], [690, cy - 62]], 'dark', { lift: 0.9 }); for (let i = 0; i < 12; i++) M(ng(296 + i * 30, cy - 76, 10, 5, 6), 'ink');
    const sx = 740; P([[sx, cy - 66], [sx + 14, cy - 148], [sx + 30, cy - 168], [sx + 100, cy - 168], [sx + 112, cy - 144], [sx + 128, cy - 62]], 'body', { lift: 1.1 }); M(R(sx + 30, cy - 150, 56, 8), 'glass');
    P([[sx - 30, cy - 106], [sx + 14, cy - 112], [sx + 14, cy - 98], [sx - 30, cy - 94]], 'dark', { lift: 0.6 }); P([[sx + 112, cy - 112], [sx + 150, cy - 106], [sx + 150, cy - 94], [sx + 112, cy - 98]], 'dark', { lift: 0.6 });
    P(bar(sx + 50, cy - 168, sx + 50, cy - 214, 7), 'ink', { lift: 0.4 }); P(bar(sx + 78, cy - 168, sx + 78, cy - 198, 7), 'ink', { lift: 0.4 }); M(ng(sx + 62, cy - 108, 10, 10, 6), 'accent');
  });
}
export function subDrone(seed, o = {}) { // unmanned: thin, no sail, sonar nose, small mast, simple fins
  return subOf(seed, o, 'grey', (P, M) => {
    const cy = 340, hp = hullPts(80, 990, cy, 34);
    P([[130, cy], [86, cy - 62], [134, cy - 62], [188, cy - 20]], 'dark', { lift: 0.7 }); P([[130, cy], [86, cy + 60], [134, cy + 60], [188, cy + 20]], 'dark', { lift: 0.7 }); P([[110, cy - 6], [60, cy - 16], [60, cy + 16], [110, cy + 6]], 'metal', { lift: 0.5 });
    P(hp, 'body', { lift: 1, k: 0.5 }); M(clipTo([[40, cy + 18], [1030, cy + 18], [1030, cy + 90], [40, cy + 90]], hp), 'rust'); M(R(300, cy - 8, 340, 6), 'glass'); for (let i = 0; i < 6; i++) M(bar(160 + i * 110, cy - 30, 168 + i * 110, cy + 24, 4), 'dark');
    P(bar(560, cy - 34, 590, cy - 80, 8), 'ink', { lift: 0.4 }); P(ng(950, cy, 20, 26, 8), 'dark', { lift: 0.6 }); M(ng(956, cy, 10, 12, 6), 'glass'); M(ng(420, cy - 22, 8, 8, 6), 'accent');
  });
}

/* ============================================== INFANTRY =============================================== */
function soldier(seed, kind, o = {}) { // side profile facing right, ground y = 600; skin tone is a seeded pick, like the face library
  const { P, M, r, p } = mk(seed, LAND, { palette: kind === 'riot' ? 'ghost' : kind === 'sf' ? 'grey' : 'olive', ...o });
  const SK = (pts, lift = 0.7) => P(pts, 'skin', { lift });
  P([[266, 330], [326, 330], [320, 470], [330, 560], [286, 566], [292, 470]], 'body', { lift: 0.8 }); P([[250, 560], [336, 556], [352, 600], [240, 600]], 'ink', { lift: 0.7 });
  P([[310, 330], [380, 330], [412, 450], [400, 568], [352, 572], [358, 460]], 'body', { lift: 0.9 }); M([[354, 440], [412, 440], [408, 480], [354, 480]], 'dark'); P([[340, 562], [430, 556], [450, 600], [330, 600]], 'ink', { lift: 0.8 });
  if (kind === 'riot') P([[352, 420], [420, 420], [414, 540], [350, 540]], 'dark', { lift: 0.6 });
  P([[206, 214], [252, 208], [256, 320], [212, 328]], kind === 'riot' ? 'dark' : 'camoA', { lift: 0.7 });
  P([[236, 200], [326, 196], [342, 336], [260, 346]], kind === 'sf' ? 'dark' : 'body', { lift: 1 }); P([[250, 214], [332, 210], [340, 320], [262, 326]], 'dark', { lift: 0.4 });
  for (let i = 0; i < 3; i++) M(R(288, 240 + i * 32, 44, 22), 'camoA');
  if (kind === 'rifle') M(bar(176, 216, 176, 330, 8), 'ink');
  SK([[286, 150], [326, 148], [340, 178], [350, 192], [338, 200], [336, 226], [300, 230], [290, 196]], 0.8); M([[320, 172], [334, 172], [336, 180], [322, 182]], 'ink');
  if (kind === 'sf') M([[290, 190], [340, 190], [338, 228], [296, 230]], 'ink');
  P([[272, 150], [282, 108], [320, 96], [356, 120], [352, 160], [330, 152], [286, 158]], kind === 'sf' ? 'dark' : 'body', { lift: 1 });
  if (kind === 'sf') { P(spline([[214, 198], [256, 190], [280, 224], [282, 300], [256, 326], [222, 316]], true, 4), 'dark', { lift: 0.9 }); M(R(232, 214, 36, 18), 'camoA'); M(R(232, 262, 36, 18), 'camoA'); P(bar(224, 186, 262, 180, 14), 'rust', { lift: 0.8 }); P(R(296, 150, 26, 36), 'dark', { lift: 0.7 }); P(bar(330, 116, 366, 108, 5), 'ink', { lift: 0.4 }); P(R(300, 252, 40, 26), 'ink', { lift: 0.5 }); M(R(306, 258, 28, 6), 'light'); P(R(344, 112, 20, 18), 'dark', { lift: 0.6 }); M(R(352, 116, 12, 8), 'glass'); }
  if (kind === 'riot') P([[300, 150], [352, 152], [356, 200], [336, 204], [320, 170]], 'glass', { lift: 0.7 });
  if (kind === 'rifle') M(bar(300, 156, 316, 204, 5), 'ink');
  if (kind === 'riot') {
    P([[380, 168], [454, 158], [470, 540], [394, 552]], 'glass', { lift: 1 }); M([[394, 180], [430, 176], [440, 520], [404, 528]], 'light'); M(R(380, 330, 70, 10), 'ink');
    P(bar(318, 266, 400, 330, 28), 'body', { lift: 0.8 }); SK(bar(398, 326, 412, 338, 20), 0.9); P(bar(412, 332, 440, 440, 10), 'ink', { lift: 0.6 });
  } else {
    const pose = o.pose || (kind === 'sf' ? 'low' : 'diag');
    if (pose === 'diag') { // rifle carried diagonally across the torso: stock at the hip, barrel up past the chest
      P(bar(318, 250, 362, 334, 30), 'body', { lift: 0.8 }); P(bar(360, 332, 430, 298, 26), 'body', { lift: 0.8 }); SK(ng(438, 294, 12, 12, 6), 0.9);
      if (!o.noRifle) { P([[286, 366], [332, 322], [372, 322], [376, 346], [330, 372]], 'dark', { lift: 0.7 }); P(bar(356, 322, 440, 292, 22), 'ink', { lift: 0.8 }); P(bar(420, 296, 486, 274, 18), 'dark', { lift: 0.6 }); P(bar(480, 276, 560, 250, 9), 'ink', { lift: 0.6 }); P([[388, 332], [414, 322], [424, 366], [398, 372]], 'ink', { lift: 0.5 }); P(bar(396, 296, 414, 284, 8), 'metal', { lift: 0.3 }); M(R(556, 242, 6, 14), 'ink'); }
    } else if (pose === 'low') { // carbine low-ready, muzzle down and forward, supported by a sling
      P(bar(318, 250, 350, 334, 30), 'body', { lift: 0.8 }); P(bar(350, 332, 424, 352, 26), 'body', { lift: 0.8 }); SK(ng(432, 354, 12, 12, 6), 0.9);
      if (!o.noRifle) { P(bar(312, 270, 376, 322, 22), 'dark', { lift: 0.7 }); P(bar(372, 322, 436, 348, 22), 'ink', { lift: 0.8 }); P(bar(432, 348, 500, 382, 10), 'ink', { lift: 0.6 }); P(bar(488, 378, 548, 408, 17), 'dark', { lift: 0.6 }); P([[394, 336], [414, 344], [412, 392], [392, 386]], 'ink', { lift: 0.5 }); M(R(380, 312, 28, 6), 'glass'); M(bar(320, 224, 380, 326, 3), 'light'); }
    } else { // order arms: rifle grounded at the side (militia)
      P(bar(318, 250, 392, 332, 30), 'body', { lift: 0.8 }); P(bar(392, 330, 456, 404, 26), 'body', { lift: 0.8 }); SK(ng(462, 410, 12, 12, 6), 0.9);
      if (!o.noRifle) { P(bar(470, 596, 467, 230, 16), 'ink', { lift: 0.7 }); P(bar(470, 596, 469, 490, 30), 'dark', { lift: 0.6 }); P([[452, 330], [482, 330], [486, 372], [456, 378]], 'ink', { lift: 0.5 }); }
    }
    SK(ng(330, 250, 12, 12, 6), 0.8);
  }
  if (kind !== 'riot' && !o.civ) {
    M(R(262, 318, 82, 12), 'ink'); P(R(334, 322, 22, 26), 'dark', { lift: 0.6 }); // belt + holster
    for (let i = 0; i < 3; i++) P(R(328, 240 + i * 28, 16, 22), 'camoA', { lift: 0.7 }); // protruding magazine pouches on the vest
    M(bar(318, 152, 326, 214, 3), 'ink'); // chin strap
    P(R(358, 410 - 0, 0, 0), 'ink', { lift: 0 });
    P([[262, 436], [322, 436], [322, 470], [262, 470]], 'dark', { lift: 0.5 }); P([[352, 448], [414, 448], [414, 478], [352, 478]], 'dark', { lift: 0.5 }); // knee pads
  }
  if (kind === 'rifle' && !o.civ) { P(bar(196, 196, 270, 196, 20), 'rust', { lift: 0.8 }); M(bar(206, 190, 206, 202, 3), 'ink'); P(ng(220, 330, 18, 18, 8), 'metal', { lift: 0.6 }); } // bedroll on the pack, canteen
  if (!o.civ) P([[262, 160], [350, 156], [358, 170], [270, 176]], 'dark', { lift: 0.5 }); // helmet rim
  M(ng(300, 280, 9, 9, 6), 'accent');
  if (o.extra) o.extra(P, M, p);
  return p.svg(seed);
}
export const rifleman = (s, o) => soldier(s, 'rifle', o), specOps = (s, o) => soldier(s, 'sf', o), riotCop = (s, o) => soldier(s, 'riot', o);

const E = (id, file, fn, o, unit, model, notes) => ({ id, file, fn, seed: hash(id), o, unit, model, notes });
export const ROSTER = [
  E('mbt', 'land/main_battle_tank.svg', mbt, {}, 'ARMOURED', 'Main battle tank', 'Long hull, big wedge turret, smoothbore, side skirts.'),
  E('cast', 'land/cast_turret_tank.svg', castTank, {}, 'ARMOURED', 'Cast-turret tank', 'Low hull, small dome turret, fuel drums, log, no skirts.'),
  E('ftank', 'land/unmanned_turret_tank.svg', futureTank, {}, 'ARMOURED', 'Unmanned-turret tank (FUTURE)', 'Tall wedge hull, low flat turret, sensor mast, APS launchers.'),
  E('ifv', 'land/infantry_fighting_vehicle.svg', tracked, {}, 'MECHANISED', 'Infantry fighting vehicle', 'Tracked, centre turret, autocannon, ATGM box, rear ramp.'),
  E('apc', 'land/wheeled_carrier.svg', wheeled, {}, 'MECHANISED', 'Wheeled carrier', 'Four big tyres, slab hull, roof weapon station.'),
  E('mrap', 'land/mine_protected_truck.svg', mrap, {}, 'MECHANISED', 'Mine-protected truck', 'Tall V-hull cab, small thick windows, gunner ring, spare wheel.'),
  E('fdelta', 'air/multirole_fighter.svg', delta, {}, 'FIGHTER', 'Multirole fighter', 'Canard, side intake, tall fin, belly stores.'),
  E('fswept', 'air/swept_wing_fighter.svg', sweptWing, {}, 'FIGHTER', 'Swept-wing fighter', 'Round nose intake, bubble canopy, drop tanks.'),
  E('fstealth', 'air/stealth_fighter.svg', stealth, {}, 'FIGHTER', 'Stealth fighter', 'Faceted, twin canted fins, flush canopy, no stores.'),
  E('apache', 'air/attack_helicopter.svg', apache, {}, 'HELICOPTER', 'Attack helicopter', 'Slim stepped tandem cockpit, nacelles, chain gun, stub wings.'),
  E('hind', 'air/attack_helicopter_heavy.svg', hind, {}, 'HELICOPTER', 'Attack helicopter (heavy, troop-carrying)', 'Deep belly, double bubble canopy, big wing with pods.'),
  E('dd1', 'naval/missile_destroyer.svg', ddTower, {}, 'DESTROYER', 'Missile destroyer', 'Flush deck, pyramid mast with radar dome, VLS, hangar.'),
  E('dd2', 'naval/gun_destroyer.svg', ddGun, {}, 'DESTROYER', 'Gun destroyer', 'Raised forecastle, two funnels, lattice mast, three gun mounts.'),
  E('dd3', 'naval/destroyer_block.svg', ddBlock, {}, 'DESTROYER', 'Missile destroyer (block superstructure)', 'Sloped block with panel arrays, two stacks, twin hangars.'),
  E('ssn', 'naval/attack_submarine.svg', subAttack, {}, 'SUBMARINE', 'Attack submarine', 'Slim, small sail, X-tail.'),
  E('ssbn', 'naval/ballistic_missile_submarine.svg', subBoomer, {}, 'SUBMARINE', 'Ballistic missile submarine', 'Long fat hull, missile hump, tall forward sail.'),
  E('uuv', 'naval/unmanned_submarine.svg', subDrone, {}, 'SUBMARINE', 'Unmanned submarine (FUTURE)', 'Thin, no sail, sonar nose.'),
  E('rifle', 'infantry/rifleman.svg', rifleman, {}, 'INFANTRY', 'Rifle brigade', 'Helmet, pack, rifle at the ready.'),
  E('sf', 'infantry/special_forces.svg', specOps, {}, 'SPECIAL_FORCES', 'Special forces', 'Balaclava, night-vision mount, plate carrier, suppressed carbine.'),
  E('riot', 'infantry/riot_police.svg', riotCop, {}, 'INFANTRY', 'Riot police', 'Visor helmet, full shield, baton, leg guards.'),
];

export { mk, AIR, LAND, SUB, NAV, E };

export { trackRun, wheels, links, soldier, rotor, mix, rng, pick, boot };
