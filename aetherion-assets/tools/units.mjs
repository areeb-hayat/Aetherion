// Six prototype units, each a seeded pick from pools (like faces/library.ts), drawn as true side profiles facing right on a 1024x512 sheet.
import { paper, rng, pick, hash, mix, R, bar, ng, clipTo } from './paper.mjs';

const base = { ink: '#2b2622', glass: '#6f98a8', rubber: '#2f2b27', metal: '#8b8579', accent: '#c8553d', light: '#d9d3c4', rust: '#7d3f2f', gold: '#d9a23b' };
const pal = (body, camoA, camoB) => ({ ...base, body, dark: mix(body, '#1f1d16', 0.42), camoA, camoB });
const LAND = { olive: pal('#6b7a3a', '#4d5a2a', '#8a8a52'), sand: pal('#b59c63', '#8c7a48', '#cdb98a'), grey: pal('#6f786f', '#4b524d', '#939a8f'), dark: pal('#4f5d44', '#38432f', '#6b7550') };
const AIR = { slate: pal('#7f8e9b', '#5f6e7b', '#a3b0ba'), grey: pal('#8b9096', '#666b72', '#b3b7bc'), green: pal('#6b7a3a', '#4d5a2a', '#8a9258'), ghost: pal('#6c7480', '#515963', '#868e99') };
const NAV = { haze: pal('#8b979f', '#6c7983', '#aab5bb'), steel: pal('#76828c', '#56626b', '#97a3ab'), dark: pal('#5f6a73', '#444e56', '#7d8991') };
const SUB = { black: { ...pal('#3b434b', '#2b3238', '#505a63'), rust: '#6e3b2f' }, grey: { ...pal('#58626b', '#3f484f', '#75808a'), rust: '#6e3b2f' }, navy: { ...pal('#43556b', '#2f3d4f', '#5d7189'), rust: '#6e3b2f' } };

/* ---- main battle tank ---------------------------------------------------------------------------------------------- */
export function tank(seed, o = {}) {
  const r0 = rng(seed), p0 = paper(seed, LAND[o.palette || pick(r0, Object.keys(LAND))]), { piece: P, mark: M, camo, r } = p0;
  const turret = o.turret || pick(r, ['wedge', 'dome', 'box']), muzzle = pick(r, ['brake', 'bore', 'plain']), skirts = o.skirts ?? pick(r, ['plates', 'none', 'cage']);
  const cam = o.camo ?? pick(r, ['blotch', 'none', 'stripe']), stow = pick(r, ['bins', 'tarp', 'none']), erak = turret === 'dome' ? pick(r, ['era', 'none']) : 'none';
  P([[96, 352], [150, 322], [810, 322], [912, 368], [896, 428], [850, 452], [150, 452], [104, 430]], 'rubber', { lift: 1 });
  for (let i = 0; i < 4; i++) M(ng(250 + i * 150, 338, 13, 13, 8), 'metal');
  for (let i = 0; i < 7; i++) { const x = 190 + i * 100; M(ng(x, 404, 38, 38, 10), 'dark'); P(ng(x, 404, 27, 27, 10), 'metal', { lift: 0 }); M(ng(x, 404, 9, 9, 6), 'ink'); }
  P(ng(132, 392, 40, 40, 10), 'metal', { lift: 0 }); M(ng(132, 392, 14, 14, 6), 'ink'); P(ng(872, 396, 34, 34, 10), 'metal', { lift: 0 }); M(ng(872, 396, 11, 11, 6), 'ink');
  for (let i = 0; i < 34; i++) M(R(122 + i * 23, 444, 11, 8), 'ink');
  const hull = P([[100, 336], [100, 262], [152, 232], [756, 232], [910, 306], [916, 336]], 'body', { lift: 1 });
  if (cam !== 'none') camo(hull, ['camoA', 'camoB'], cam === 'stripe' ? 5 : 7, cam === 'stripe' ? 50 : 66);
  M([[104, 270], [156, 240], [158, 330], [104, 332]], 'dark');
  M([[760, 238], [900, 308], [820, 310], [750, 270]], 'dark');
  M(R(560, 246, 120, 12), 'ink'); M(R(600, 240, 34, 5), 'metal');
  for (let i = 0; i < 4; i++) M(R(188 + i * 52, 246, 36, 14), 'dark');
  if (skirts === 'plates') for (let i = 0; i < 5; i++) P([[196 + i * 122, 300], [304 + i * 122, 300], [306 + i * 122, 350], [196 + i * 122, 350]], i % 2 ? 'body' : 'dark', { lift: 0.6 });
  if (skirts === 'cage') { for (let i = 0; i < 30; i++) M(bar(172 + i * 26, 296, 172 + i * 26, 346, 5), 'ink'); M(R(172, 292, 790, 8), 'metal'); }
  const T = { wedge: [[300, 232], [330, 160], [420, 130], [630, 130], [716, 168], [740, 232]], dome: [[330, 232], [350, 166], [430, 132], [560, 118], [660, 150], [730, 196], [736, 232]], box: [[280, 232], [284, 150], [336, 132], [660, 132], [708, 170], [724, 232]] }[turret];
  if (stow === 'bins') P([[236, 232], [240, 176], [300, 172], [304, 232]], 'dark', { lift: 0.7 });
  if (stow === 'tarp') P([[226, 232], [234, 170], [320, 162], [330, 232]], 'camoB', { lift: 0.7 });
  const gy = turret === 'dome' ? 184 : 180;
  P(bar(700, gy, 1012, gy - 4, 20), 'metal', { lift: 0.6 }); P(bar(700, gy, 850, gy - 2, 38), 'dark', { lift: 0.7 });
  if (muzzle === 'brake') P([[948, gy - 18], [980, gy - 20], [982, gy + 8], [948, gy + 12]], 'ink', { lift: 0.4 });
  if (muzzle === 'bore') P([[890, gy - 22], [930, gy - 24], [930, gy - 8], [890, gy - 6]], 'dark', { lift: 0.5 });
  const tur = P(T, 'body', { lift: 1.2 });
  if (cam !== 'none') camo(tur, ['camoA', 'camoB'], 4, 50);
  if (turret === 'wedge') M([[626, 140], [712, 172], [736, 230], [640, 230]], 'dark');
  if (turret === 'box') M([[640, 140], [700, 172], [716, 230], [650, 230]], 'dark');
  if (erak === 'era') for (let i = 0; i < 5; i++) M(R(520 + i * 36, 150 + i * 6, 30, 28), 'camoA');
  if (turret === 'dome') M([[560, 124], [650, 152], [726, 196], [734, 230], [660, 230], [660, 156]], 'dark');
  P([[690, 160], [730, 168], [736, 214], [700, 216]], 'ink', { lift: 0.3 });
  P([[440, 134], [446, 108], [510, 108], [516, 134]], 'body', { lift: 0.8 }); M(R(450, 112, 60, 8), 'glass');
  P([[556, 132], [560, 114], [606, 114], [610, 132]], 'dark', { lift: 0.6 });
  P(R(612, 102, 50, 28), 'dark', { lift: 0.8 }); M(R(646, 108, 14, 16), 'glass');
  P(bar(450, 98, 540, 92, 8), 'ink', { lift: 0.4 });
  const ant = pick(r, [0, 1, 2]); for (let i = 0; i < ant; i++) P(bar(300 + i * 24, 160, 270 + i * 24, 40, 6), 'ink', { lift: 0.3 });
  for (let i = 0; i < 4; i++) M(R(600 + i * 26, 164, 16, 12), 'ink');
  M(ng(450, 296, 11, 11, 8), 'accent');
  return p0.svg(seed);
}

/* ---- infantry fighting vehicle ------------------------------------------------------------------------------------ */
export function ifv(seed, o = {}) {
  const r0 = rng(seed), p0 = paper(seed, LAND[o.palette || pick(r0, Object.keys(LAND))]), { piece: P, mark: M, camo, r } = p0;
  const style = o.style || pick(r, ['tall', 'angular', 'sloped']), cam = o.camo ?? pick(r, ['blotch', 'none']), armour = pick(r, ['slat', 'era', 'none']);
  P([[120, 368], [168, 340], [800, 340], [884, 380], [872, 436], [830, 458], [168, 458], [124, 440]], 'rubber', { lift: 1 });
  for (let i = 0; i < 6; i++) { const x = 206 + i * 120; M(ng(x, 410, 34, 34, 10), 'dark'); P(ng(x, 410, 24, 24, 10), 'metal', { lift: 0 }); M(ng(x, 410, 8, 8, 6), 'ink'); }
  P(ng(150, 400, 36, 36, 10), 'metal', { lift: 0 }); M(ng(150, 400, 12, 12, 6), 'ink'); P(ng(848, 404, 30, 30, 10), 'metal', { lift: 0 }); M(ng(848, 404, 10, 10, 6), 'ink');
  for (let i = 0; i < 30; i++) M(R(140 + i * 24, 452, 11, 7), 'ink');
  const H = { tall: [[110, 350], [110, 190], [150, 170], [640, 170], [700, 176], [884, 320], [890, 350]], angular: [[110, 350], [110, 220], [170, 186], [690, 186], [900, 322], [904, 350]], sloped: [[110, 350], [110, 206], [150, 184], [600, 184], [900, 336], [904, 350]] }[style];
  const hull = P(H, 'body', { lift: 1 }); if (cam !== 'none') camo(hull, ['camoA', 'camoB'], 7, 64);
  P([[112, 230], [156, 200], [156, 340], [112, 340]], 'dark', { lift: 0.4 }); M(R(122, 276, 22, 8), 'ink');
  for (let i = 0; i < 3; i++) { M(ng(300 + i * 100, 262, 17, 17, 8), 'dark'); M(ng(300 + i * 100, 262, 8, 8, 6), 'ink'); }
  P([[196, 300], [820, 300], [832, 350], [200, 350]], 'dark', { lift: 0.6 });
  for (let i = 0; i < 12; i++) M(bar(222 + i * 50, 302, 222 + i * 50, 348, 4), 'ink');
  M(R(690, 196, 130, 12), 'ink'); M(R(748, 188, 30, 6), 'metal');
  if (armour === 'era') for (let i = 0; i < 8; i++) M(R(240 + i * 52, 306, 40, 34), 'camoA');
  if (armour === 'slat') for (let i = 0; i < 26; i++) M(bar(180 + i * 25, 190, 184 + i * 25, 296, 5), 'camoA');
  const tx = style === 'sloped' ? 400 : 380, tb = style === 'sloped' ? 200 : style === 'angular' ? 190 : 176;
  P(bar(tx + 270, 112, tx + 470, 108, 16), 'metal', { lift: 0.6 }); P(bar(tx + 270, 112, tx + 350, 111, 28), 'dark', { lift: 0.7 }); P(bar(tx + 270, 138, tx + 380, 138, 7), 'ink', { lift: 0.3 });
  const tur = P(style === 'angular' ? [[tx, tb], [tx + 30, 96], [tx + 180, 70], [tx + 270, 88], [tx + 290, tb]] : [[tx, tb], [tx + 14, 90], [tx + 270, 84], [tx + 294, tb]], 'body', { lift: 1.2 });
  if (cam !== 'none') camo(tur, ['camoA', 'camoB'], 3, 40);
  M([[tx + 210, 100], [tx + 276, 96], [tx + 292, 172], [tx + 220, 172]], 'dark');
  P(R(tx + 40, 100, 60, 58), 'dark', { lift: 0.9 }); M(ng(tx + 70, 118, 10, 10, 8), 'ink'); M(ng(tx + 70, 144, 10, 10, 8), 'ink');
  P(R(tx + 150, 52, 50, 26), 'dark', { lift: 0.8 }); M(R(tx + 184, 58, 12, 14), 'glass');
  P([[tx + 110, 98], [tx + 112, 76], [tx + 148, 76], [tx + 150, 98]], 'body', { lift: 0.7 }); M(R(tx + 114, 80, 32, 6), 'glass');
  for (let i = 0; i < 4; i++) M(R(tx + 240, 120 + i * 11, 10, 7), 'ink');
  P(bar(tx + 20, 98, tx - 10, 20, 6), 'ink', { lift: 0.3 }); M(ng(500, 330, 12, 12, 8), 'accent');
  return p0.svg(seed);
}

/* ---- fighter ------------------------------------------------------------------------------------------------------ */
export function fighter(seed, o = {}) {
  const r0 = rng(seed), p0 = paper(seed, AIR[o.palette || pick(r0, Object.keys(AIR))]), { piece: P, mark: M, camo, r } = p0;
  const kind = o.kind || pick(r, ['multirole', 'swept', 'stealth']), stores = kind === 'stealth' ? 'none' : pick(r, ['missiles', 'tank', 'both']);
  const fus = { multirole: [[70, 284], [150, 246], [330, 232], [560, 226], [740, 238], [880, 262], [1010, 296], [880, 316], [700, 322], [330, 326], [120, 320]], swept: [[70, 286], [140, 258], [300, 246], [620, 238], [820, 246], [950, 270], [1010, 292], [950, 312], [820, 322], [620, 326], [300, 328], [110, 318]], stealth: [[70, 288], [150, 258], [400, 236], [640, 232], [860, 262], [1012, 298], [860, 320], [640, 326], [300, 326], [120, 318]] }[kind];
  if (kind === 'stealth') P([[170, 250], [132, 74], [206, 66], [340, 236]], 'dark', { lift: 0.8 });
  P(kind === 'stealth' ? [[100, 250], [70, 96], [150, 88], [270, 236]] : kind === 'swept' ? [[120, 244], [96, 40], [180, 30], [290, 230]] : [[110, 244], [60, 70], [176, 56], [300, 230]], 'body', { lift: 1 }); M([[96, 120], [116, 116], [124, 250], [100, 252]], 'dark'); M(ng(176, 120, 22, 22, 8), 'accent');
  P([[84, 292], [28, 312], [210, 322], [230, 296]], 'dark', { lift: 0.8 });
  if (kind === 'multirole') P([[560, 244], [640, 196], [676, 244]], 'dark', { lift: 0.8 });
  if (stores !== 'none') {
    if (stores !== 'tank') for (let i = 0; i < 2; i++) { P(bar(330 + i * 150, 344, 530 + i * 150, 344, 14), 'light', { lift: 0.6 }); P([[530 + i * 150, 337], [560 + i * 150, 344], [530 + i * 150, 351]], 'ink', { lift: 0.3 }); M(R(330 + i * 150, 333, 8, 22), 'accent'); }
    if (stores !== 'missiles') P([[430, 352], [470, 342], [600, 342], [650, 358], [600, 380], [470, 380]], 'light', { lift: 0.7 });
  }
  P([[340, 326], [620, 326], [640, 342], [360, 346]], 'dark', { lift: 0.6 });
  const Y = (y) => (y < 285 ? 285 - (285 - y) * 1.5 : 285 + (y - 285) * 1.35), YY = (a) => a.map(([x, y]) => [x, Y(y)]);
  const f = P(YY(fus), 'body', { lift: 1.2 }); if (kind !== 'stealth') camo(f, ['camoA', 'camoB'], 5, 80); else for (let i = 0; i < 4; i++) M(bar(250 + i * 130, 240, 270 + i * 130, 320, 6), 'dark');
  const nx = kind === 'swept' ? 880 : 860; P(YY([[nx, 264], [1012, kind === 'swept' ? 292 : 298], [nx, 320]]), 'dark', { lift: 0.5 }); M(bar(nx + 40, Y(262), 1004, Y(292), 6), 'ink');
  P(YY([[40, 262], [96, 250], [96, 316], [40, 306]]), 'metal', { lift: 0.6 }); M(YY([[40, 274], [76, 270], [76, 300], [40, 296]]), 'ink');
  const cx0 = kind === 'swept' ? 540 : 560; P(YY([[cx0, 232], [cx0 + 50, 168], [cx0 + 150, 154], [cx0 + 240, 196], [cx0 + 270, 236]]), 'glass', { lift: 0.9 }); M(bar(cx0 + 120, Y(160), cx0 + 118, Y(232), 7), 'dark'); M(bar(cx0 + 40, Y(180), cx0 + 36, Y(232), 7), 'dark');
  if (kind === 'swept') P(ng(1004, 296, 36, 36, 10), 'ink', { lift: 0.3 });
  else { P(YY([[600, 316], [800, 304], [772, 348], [630, 352]]), 'dark', { lift: 0.8 }); M(YY([[650, 322], [790, 312], [768, 340], [660, 342]]), 'ink'); }
  M(ng(470, 292, 24, 24, 10), 'accent'); M(ng(470, 292, 12, 12, 8), 'light'); M(R(300, 262, 80, 8), 'dark'); M(R(300, 300, 50, 8), 'dark');
  return p0.svg(seed);
}

/* ---- attack helicopter -------------------------------------------------------------------------------------------- */
export function helicopter(seed, o = {}) {
  const r0 = rng(seed), p0 = paper(seed, AIR[o.palette || pick(r0, Object.keys(AIR))]), { piece: P, mark: M, camo, r } = p0;
  const gear = o.gear || pick(r, ['wheels', 'skids']), tail = pick(r, ['high', 'low']), pods = pick(r, ['rockets', 'missiles', 'both']);
  P([[40, 160], [190, 214], [200, 258], [40, 200]], 'body', { lift: 1 });
  P(tail === 'high' ? [[18, 188], [6, 86], [70, 70], [116, 200]] : [[24, 190], [20, 104], [90, 90], [120, 206]], 'dark', { lift: 0.9 }); M(ng(66, 130, 14, 14, 8), 'accent');
  P([[40, 248], [30, 268], [150, 262], [170, 246]], 'dark', { lift: 0.7 });
  M(bar(50, 146, 120, 226, 9), 'ink'); M(bar(50, 226, 120, 146, 9), 'ink'); M(ng(84, 186, 8, 8, 6), 'metal');
  P([[330, 214], [350, 170], [560, 158], [610, 214]], 'dark', { lift: 0.9 }); M(ng(612, 190, 18, 24, 8), 'ink'); M([[350, 180], [520, 172], [520, 184], [352, 192]], 'metal');
  const body = P([[170, 244], [236, 216], [330, 206], [420, 192], [560, 196], [700, 206], [840, 250], [904, 296], [884, 340], [760, 368], [300, 354], [190, 300]], 'body', { lift: 1.2 }); camo(body, ['camoA', 'camoB'], 5, 70);
  P([[690, 232], [730, 176], [800, 176], [840, 232]], 'glass', { lift: 0.9 }); P([[560, 224], [600, 156], [676, 150], [704, 218]], 'glass', { lift: 0.9 });
  M(bar(630, 156, 640, 216, 7), 'dark'); M(bar(742, 178, 758, 232, 7), 'dark');
  P([[880, 296], [1004, 330], [980, 352], [880, 336]], 'dark', { lift: 0.8 }); M(ng(986, 336, 14, 14, 8), 'glass');
  P(bar(800, 372, 958, 382, 11), 'ink', { lift: 0.5 }); P(R(760, 356, 50, 22), 'dark', { lift: 0.7 });
  P([[420, 330], [620, 326], [636, 346], [430, 352]], 'body', { lift: 0.8 });
  if (pods !== 'missiles') { P([[400, 352], [470, 348], [520, 372], [470, 396], [400, 392]], 'dark', { lift: 0.8 }); M(ng(488, 372, 12, 12, 8), 'ink'); }
  if (pods !== 'rockets') for (let i = 0; i < 4; i++) { P(bar(540, 360 + i * 14, 660, 360 + i * 14, 10), 'light', { lift: 0.4 }); P([[660, 355 + i * 14], [684, 360 + i * 14], [660, 365 + i * 14]], 'ink', { lift: 0.2 }); }
  P([[480, 196], [486, 114], [534, 114], [540, 196]], 'dark', { lift: 0.7 }); P(R(460, 98, 100, 22), 'metal', { lift: 0.8 });
  P(bar(130, 108, 480, 94, 14), 'ink', { lift: 0.6 }); P(bar(540, 92, 920, 112, 14), 'ink', { lift: 0.6 }); M(R(130, 98, 30, 14), 'accent'); M(R(890, 98, 30, 14), 'accent');
  if (gear === 'skids') { P(bar(300, 428, 760, 428, 12), 'ink', { lift: 0.6 }); P([[740, 428], [800, 410], [800, 420], [760, 436]], 'ink', { lift: 0.3 }); P(bar(370, 346, 360, 428, 12), 'ink', { lift: 0.4 }); P(bar(660, 354, 674, 428, 12), 'ink', { lift: 0.4 }); }
  else { P(bar(300, 316, 300, 398, 10), 'ink', { lift: 0.4 }); P(ng(300, 412, 22, 22, 8), 'rubber', { lift: 0.8 }); P(bar(720, 352, 720, 398, 10), 'ink', { lift: 0.4 }); P(ng(720, 412, 22, 22, 8), 'rubber', { lift: 0.8 }); P(bar(180, 296, 150, 396, 8), 'ink', { lift: 0.3 }); P(ng(148, 410, 16, 16, 8), 'rubber', { lift: 0.8 }); }
  return p0.svg(seed);
}

/* ---- destroyer ---------------------------------------------------------------------------------------------------- */
export function destroyer(seed, o = {}) {
  const r0 = rng(seed), p0 = paper(seed, NAV[o.palette || pick(r0, Object.keys(NAV))]), { piece: P, mark: M, r } = p0;
  const kind = o.kind || pick(r, ['missile', 'gun', 'panel']), W = 424;
  P([[40, 326], [60, 322], [880, 318], [1008, 252], [970, 336], [930, 424], [96, W], [46, 396]], 'body', { lift: 1 });
  M([[44, 408], [930, 418], [938, 408], [48, 396]], 'rust'); M([[96, 424], [930, 424], [934, 410], [60, 404]], 'rust');
  for (let i = 0; i < 24; i++) M(R(150 + i * 28, 346, 12, 8), 'ink');
  M(R(300, 366, 54, 20), 'accent'); M(R(120, 332, 780, 5), 'light');
  M(ng(900, 342, 10, 10, 6), 'ink');
  P([[84, 322], [88, 250], [232, 246], [250, 322]], 'dark', { lift: 0.9 }); M(R(112, 262, 100, 54), 'ink'); M(R(100, 252, 140, 6), 'light');
  if (kind !== 'gun') { P([[266, 322], [274, 246], [376, 246], [388, 322]], 'body', { lift: 0.9 }); M(R(282, 258, 86, 10), 'glass'); }
  if (kind === 'gun') for (let i = 0; i < 2; i++) { const x = 300 + i * 120; P([[x, 322], [x + 8, 210], [x + 82, 210], [x + 90, 322]], 'body', { lift: 0.9 }); M([[x + 6, 214], [x + 84, 214], [x + 86, 232], [x + 6, 232]], 'ink'); M(R(x + 34, 246, 18, 18), 'accent'); }
  const sx = kind === 'gun' ? 520 : 400;
  P(kind === 'panel' ? [[sx, 322], [sx + 6, 218], [sx + 70, 188], [sx + 250, 188], [sx + 300, 234], [sx + 310, 322]] : [[sx, 322], [sx + 10, 232], [sx + 40, 206], [sx + 230, 206], [sx + 270, 240], [sx + 290, 322]], 'body', { lift: 1.1 });
  M(R(sx + 40, 222, 190, 12), 'glass'); M([[sx + 20, 262], [sx + 280, 262], [sx + 284, 272], [sx + 18, 272]], 'dark');
  for (let i = 0; i < 6; i++) M(R(sx + 36 + i * 36, 290, 20, 14), 'dark');
  if (kind === 'missile') {
    P([[sx + 96, 206], [sx + 116, 108], [sx + 160, 108], [sx + 184, 206]], 'dark', { lift: 0.9 }); P(ng(sx + 138, 84, 32, 32, 10), 'light', { lift: 1 }); P(bar(sx + 138, 52, sx + 138, 8, 6), 'ink', { lift: 0.3 }); M(R(sx + 100, 150, 76, 8), 'ink');
  } else if (kind === 'panel') {
    P([[sx + 80, 188], [sx + 90, 110], [sx + 230, 110], [sx + 244, 188]], 'dark', { lift: 0.9 }); M(R(sx + 100, 124, 54, 40), 'glass'); M(R(sx + 168, 124, 54, 40), 'glass'); P(bar(sx + 160, 110, sx + 160, 40, 7), 'ink', { lift: 0.3 }); P(R(sx + 136, 80, 52, 14), 'metal', { lift: 0.6 });
  } else {
    P(bar(sx + 116, 206, sx + 140, 90, 12), 'ink', { lift: 0.5 }); P(bar(sx + 176, 206, sx + 152, 90, 12), 'ink', { lift: 0.5 }); M(bar(sx + 124, 160, sx + 168, 160, 6), 'ink'); P(R(sx + 94, 70, 120, 16), 'dark', { lift: 0.9 }); M(R(sx + 94, 74, 120, 4), 'light');
  }
  if (kind !== 'gun') { for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) M(R(716 + i * 22, 300 + j * 10, 16, 7), 'ink'); }
  else { P([[700, 318], [708, 282], [770, 280], [782, 318]], 'dark', { lift: 0.9 }); P(bar(760, 294, 850, 290, 10), 'metal', { lift: 0.6 }); }
  P(bar(870, 280, 962, 276, 9), 'metal', { lift: 0.6 }); P([[820, 318], [830, 268], [886, 262], [908, 296], [912, 318]], 'body', { lift: 1 }); M([[860, 266], [900, 270], [906, 296], [868, 298]], 'dark');
  P(ng(660, 300, 22, 22, 8), 'light', { lift: 0.8 }); P(R(644, 300, 32, 20), 'dark', { lift: 0.6 });
  return p0.svg(seed);
}

/* ---- submarine ---------------------------------------------------------------------------------------------------- */
export function submarine(seed, o = {}) {
  const r0 = rng(seed), p0 = paper(seed, SUB[o.palette || pick(r0, Object.keys(SUB))]), { piece: P, mark: M, r } = p0;
  const kind = o.kind || pick(r, ['attack', 'boomer', 'drone']), cy = 300, big = kind === 'drone' ? 0.72 : 1;
  const prof = (x) => { const t = (x - 60) / 940; return (kind === 'drone' ? 58 : 82) * Math.pow(Math.sin(Math.min(Math.max(t, 0.02), 0.98) * Math.PI), 0.55) * (t > 0.5 ? 1 : 0.92); };
  const top = [], bot = []; for (let i = 0; i <= 22; i++) { const x = 60 + (i / 22) * 940, h = prof(x); top.push([x, cy - h]); bot.unshift([x, cy + h * 0.9]); }
  P([[120, cy], [60, cy - 128 * big], [132, cy - 128 * big], [206, cy - 40]], 'dark', { lift: 0.8 }); P([[120, cy], [60, cy + 120 * big], [132, cy + 120 * big], [206, cy + 40]], 'dark', { lift: 0.8 });
  const hullPts = [...top, ...bot]; P(hullPts, 'body', { lift: 1.1, k: 0.5 });
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) M([[240 + i * 28 + j * 14, cy + 6 + j * 24], [254 + i * 28 + j * 14, cy + 14 + j * 24], [240 + i * 28 + j * 14, cy + 22 + j * 24], [226 + i * 28 + j * 14, cy + 14 + j * 24]], 'dark');
  M(clipTo([[40, cy + 34], [1020, cy + 40], [1020, cy + 120], [40, cy + 120]], hullPts), 'rust');
  P([[90, cy - 10], [28, cy - 30], [28, cy + 30], [90, cy + 10]], 'metal', { lift: 0.6 }); M(ng(36, cy, 8, 26, 8), 'ink');
  for (let i = 0; i < 3; i++) M(ng(930, cy - 18 + i * 18, 9, 9, 6), 'ink');
  if (kind === 'boomer') { P([[330, cy - 76], [330, cy - 108], [560, cy - 104], [590, cy - 74]], 'dark', { lift: 0.9 }); for (let i = 0; i < 6; i++) M(ng(354 + i * 34, cy - 90, 11, 6, 6), 'ink'); }
  if (kind !== 'drone') {
    const sx = kind === 'boomer' ? 640 : 560; P([[sx, cy - 70], [sx + 18, cy - 150], [sx + 40, cy - 168], [sx + 160, cy - 168], [sx + 180, cy - 144], [sx + 210, cy - 66]], 'body', { lift: 1.1 });
    M(R(sx + 50, cy - 152, 90, 10), 'glass'); P(bar(sx + 70, cy - 168, sx + 70, cy - 236, 8), 'ink', { lift: 0.5 }); P(bar(sx + 108, cy - 168, sx + 108, cy - 214, 8), 'ink', { lift: 0.5 }); P(R(sx + 58, cy - 244, 24, 12), 'metal', { lift: 0.5 });
    P([[sx + 150, cy - 112], [sx + 230, cy - 108], [sx + 234, cy - 92], [sx + 150, cy - 96]], 'dark', { lift: 0.7 }); M(ng(sx + 120, cy - 120, 12, 12, 6), 'accent');
  } else { P(bar(500, cy - 56, 560, cy - 120, 10), 'ink', { lift: 0.5 }); M(R(520, cy - 20, 140, 8), 'glass'); }
  return p0.svg(seed);
}

const E = (id, file, fn, o, unit, model, notes) => ({ id, file, fn, seed: hash(id), o, unit, model, notes });
export const ROSTER = [
  E('mbt-a', 'land/main_battle_tank.svg', tank, { turret: 'wedge', palette: 'olive' }, 'ARMOURED', 'Main battle tank', 'Wedge turret, thermal-sleeve gun, bore evacuator, 7 road wheels.'),
  E('mbt-b', 'land/cast_turret_tank.svg', tank, { turret: 'dome', palette: 'dark' }, 'ARMOURED', 'Cast-turret tank', 'Rounded cast dome turret.'),
  E('mbt-c', 'land/main_battle_tank_desert.svg', tank, { turret: 'box', palette: 'sand' }, 'ARMOURED', 'Main battle tank (box turret, desert)', 'Slab box turret in sand.'),
  E('ifv-a', 'land/infantry_fighting_vehicle.svg', ifv, { style: 'tall', palette: 'olive' }, 'MECHANISED', 'Infantry fighting vehicle', 'Tall hull, rear ramp, firing ports, ATGM box, autocannon.'),
  E('ifv-b', 'land/infantry_fighting_vehicle_angular.svg', ifv, { style: 'angular', palette: 'grey' }, 'MECHANISED', 'Infantry fighting vehicle (angular)', 'Low angular turret.'),
  E('ifv-c', 'land/infantry_fighting_vehicle_sloped.svg', ifv, { style: 'sloped', palette: 'sand' }, 'MECHANISED', 'Infantry fighting vehicle (sloped)', 'Sloped hull.'),
  E('fig-a', 'air/multirole_fighter.svg', fighter, { kind: 'multirole', palette: 'grey' }, 'FIGHTER', 'Multirole fighter', 'Canard, chin intake, wing stores.'),
  E('fig-b', 'air/swept_wing_fighter.svg', fighter, { kind: 'swept', palette: 'slate' }, 'FIGHTER', 'Swept-wing fighter', 'Nose intake, long thin nose, tall fin.'),
  E('fig-c', 'air/stealth_fighter.svg', fighter, { kind: 'stealth', palette: 'ghost' }, 'FIGHTER', 'Stealth fighter', 'Twin fins, faceted, no external stores.'),
  E('hel-a', 'air/attack_helicopter.svg', helicopter, { gear: 'wheels', palette: 'green' }, 'HELICOPTER', 'Attack helicopter', 'Tandem cockpit, nose sensor, chain gun, stub wings, tail-wheel gear.'),
  E('hel-b', 'air/attack_helicopter_skids.svg', helicopter, { gear: 'skids', palette: 'slate' }, 'HELICOPTER', 'Attack helicopter (skids)', 'Skid gear.'),
  E('dd-a', 'naval/missile_destroyer.svg', destroyer, { kind: 'missile', palette: 'haze' }, 'DESTROYER', 'Missile destroyer', 'Tower mast with radar dome, VLS block, hangar, CIWS.'),
  E('dd-b', 'naval/gun_destroyer.svg', destroyer, { kind: 'gun', palette: 'steel' }, 'DESTROYER', 'Gun destroyer', 'Two funnels, lattice mast, two gun turrets.'),
  E('dd-c', 'naval/panel_destroyer.svg', destroyer, { kind: 'panel', palette: 'dark' }, 'DESTROYER', 'Missile destroyer (flat-panel radar)', 'Enclosed mast with panel arrays.'),
  E('sub-a', 'naval/attack_submarine.svg', submarine, { kind: 'attack', palette: 'black' }, 'SUBMARINE', 'Attack submarine', 'Sail with periscopes and planes, tile pattern, cruciform tail.'),
  E('sub-b', 'naval/ballistic_missile_submarine.svg', submarine, { kind: 'boomer', palette: 'navy' }, 'SUBMARINE', 'Ballistic missile submarine', 'Missile deck behind the sail.'),
  E('sub-c', 'naval/unmanned_submarine.svg', submarine, { kind: 'drone', palette: 'grey' }, 'SUBMARINE', 'Unmanned submarine (FUTURE)', 'Small, no sail, mast only.'),
];
