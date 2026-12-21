// Final pass: aircraft, helicopters and the MRAP redrawn with smooth outlines (spline) and real proportions.
import { R, bar, ng, spline, hash } from './paper.mjs';
import { mk, AIR, LAND, ROSTER as BASE } from './units.mjs';

const glassFrame = (M, pts) => pts.forEach(([a, b, c, d]) => M(bar(a, b, c, d, 6), 'dark'));

/* ---------- multirole fighter: canard-delta, twin-engine look, big fin, side intakes, wing stores ---------- */
export function delta(seed, o = {}) {
  const { p, P, M, r } = mk(seed, AIR, { palette: 'grey', ...o }), camo = p.camoClip;
  P([[116, 274], [60, 90], [178, 64], [310, 258]], 'body', { lift: 1 }); P([[100, 150], [150, 134], [170, 262], [112, 272]], 'dark', { lift: 0 }); M(ng(176, 140, 22, 22, 10), 'accent'); M(ng(176, 140, 11, 11, 8), 'light'); M(R(96, 76, 70, 10), 'accent');
  P([[120, 262], [86, 246], [170, 244], [200, 262]], 'dark', { lift: 0.5 }); // chute fairing
  P([[330, 358], [650, 350], [680, 368], [350, 376]], 'dark', { lift: 0.6 }); // wing, edge on
  P([[70, 340], [20, 364], [250, 374], [270, 350]], 'dark', { lift: 0.8 }); // tailplane
  for (let i = 0; i < 2; i++) { const x = 360 + i * 170; P(bar(x, 398, x + 190, 398, 15), 'light', { lift: 0.6 }); P([[x + 190, 390], [x + 224, 398], [x + 190, 406]], 'ink', { lift: 0.3 }); M(R(x + 20, 388, 8, 22), 'accent'); P(bar(x + 80, 372, x + 80, 392, 9), 'dark', { lift: 0.3 }); }
  P(spline([[480, 372], [520, 384], [610, 386], [680, 378], [610, 410], [520, 412]], true, 5), 'light', { lift: 0.8 }); M(R(560, 380, 8, 28), 'accent');
  const body = spline([[56, 300], [100, 278], [200, 264], [330, 254], [470, 248], [600, 250], [720, 256], [830, 268], [920, 286], [985, 303], [1012, 309], [1012, 309], [986, 318], [920, 330], [840, 342], [760, 354], [620, 364], [420, 368], [250, 364], [130, 350], [70, 334], [56, 318]], true, 5);
  P(body, 'body', { lift: 1.3, k: 0.6 }); camo(body, ['camoA', 'camoB'], 6, 90);
  P(spline([[880, 280], [1012, 309], [1012, 309], [880, 330]], true, 4), 'dark', { lift: 0.4 }); M(bar(1010, 309, 1064, 311, 5), 'ink');
  P([[30, 292], [96, 280], [96, 340], [30, 330]], 'metal', { lift: 0.6 }); M([[30, 304], [74, 300], [74, 326], [30, 322]], 'ink'); M(bar(30, 313, 96, 313, 3), 'metal');
  P([[640, 262], [724, 232], [792, 236], [750, 270]], 'dark', { lift: 0.8 }); // canard
  P(spline([[598, 256], [640, 214], [700, 192], [768, 194], [828, 226], [866, 258]], true, 5), 'glass', { lift: 0.9 }); glassFrame(M, [[760, 196, 752, 252], [690, 200, 684, 254]]); M(R(620, 232, 20, 8), 'light');
  P([[600, 304], [800, 292], [814, 340], [660, 362]], 'dark', { lift: 0.9 }); M([[664, 312], [800, 302], [806, 332], [684, 348]], 'ink'); M(bar(660, 300, 700, 360, 5), 'metal');
  M(ng(450, 306, 24, 24, 10), 'accent'); M(ng(450, 306, 12, 12, 8), 'light'); for (let i = 0; i < 4; i++) M(bar(240 + i * 62, 270, 252 + i * 62, 346, 4), 'dark'); M(R(300, 296, 90, 7), 'dark');
  return p.svg(seed);
}

/* ---------- swept-wing fighter: short fat cylinder, round nose intake, bubble canopy, drop tanks ---------- */
export function sweptWing(seed, o = {}) {
  const { p, P, M, r } = mk(seed, AIR, { palette: 'slate', ...o }), camo = p.camoClip;
  P([[170, 278], [132, 92], [186, 78], [276, 266]], 'body', { lift: 1 }); M(R(136, 98, 44, 10), 'accent'); M(ng(186, 162, 19, 19, 8), 'accent'); M([[140, 170], [176, 164], [186, 268], [152, 274]], 'dark');
  P([[130, 326], [64, 322], [64, 340], [236, 344]], 'dark', { lift: 0.8 });
  for (let i = 0; i < 2; i++) { const x = 400 + i * 210; P(spline([[x, 396], [x + 40, 380], [x + 150, 378], [x + 190, 398], [x + 150, 420], [x + 40, 418]], true, 5), 'light', { lift: 0.7 }); M(R(x + 90, 382, 8, 36), 'accent'); P(bar(x + 80, 366, x + 80, 382, 8), 'dark', { lift: 0.3 }); }
  P([[380, 352], [700, 348], [720, 366], [400, 372]], 'dark', { lift: 0.6 }); M(bar(560, 350, 560, 368, 5), 'ink');
  const body = spline([[60, 312], [110, 292], [180, 272], [320, 262], [520, 258], [700, 260], [820, 268], [900, 282], [944, 304], [944, 304], [944, 330], [900, 346], [820, 358], [680, 366], [480, 368], [300, 366], [180, 352], [110, 334]], true, 5);
  P(body, 'body', { lift: 1.3, k: 0.58 }); camo(body, ['camoA', 'camoB'], 5, 80);
  P([[36, 302], [104, 292], [104, 336], [36, 328]], 'metal', { lift: 0.6 }); M([[36, 310], [80, 306], [80, 326], [36, 322]], 'ink');
  P(spline([[944, 292], [972, 306], [972, 330], [944, 346]], false, 4), 'ink', { lift: 0.3 }); P([[930, 296], [946, 304], [946, 338], [930, 344]], 'ink', { lift: 0.3 }); M(ng(954, 318, 10, 18, 8), 'light');
  P(spline([[500, 264], [534, 218], [596, 204], [664, 224], [706, 266]], true, 5), 'glass', { lift: 0.9 }); glassFrame(M, [[594, 206, 590, 264]]);
  P([[470, 342], [520, 336], [640, 332], [650, 350], [480, 356]], 'dark', { lift: 0.6 }); M(R(722, 296, 100, 7), 'dark'); M(R(240, 316, 70, 8), 'dark');
  M(ng(420, 320, 22, 22, 10), 'accent'); M(ng(420, 320, 11, 11, 8), 'light'); M(bar(820, 322, 880, 322, 4), 'ink'); M(bar(820, 332, 880, 332, 4), 'ink');
  return p.svg(seed);
}

/* ---------- stealth fighter: sharp chines, twin canted fins, flush canopy, chin intakes, no stores ---------- */
export function stealth(seed, o = {}) {
  const { p, P, M, r } = mk(seed, AIR, { palette: 'ghost', ...o });
  P([[214, 266], [186, 84], [258, 66], [388, 250]], 'dark', { lift: 0.8 }); P([[124, 268], [88, 100], [170, 80], [292, 256]], 'body', { lift: 1 }); M([[104, 160], [146, 150], [162, 258], [116, 264]], 'dark'); M(ng(168, 152, 20, 20, 8), 'accent');
  P([[60, 326], [14, 346], [226, 360], [256, 334]], 'dark', { lift: 0.8 });
  P([[300, 364], [680, 352], [700, 370], [330, 382]], 'dark', { lift: 0.6 });
  const body = [[56, 304], [150, 274], [300, 260], [500, 252], [650, 250], [780, 264], [900, 286], [1012, 318], [900, 330], [790, 348], [690, 368], [520, 376], [300, 372], [160, 354], [70, 334]];
  P(body, 'body', { lift: 1.3, k: 0.6 });
  M([[150, 274], [300, 260], [500, 252], [650, 250], [650, 262], [500, 266], [300, 276], [170, 288]], 'camoB'); for (let i = 0; i < 5; i++) M(bar(250 + i * 110, 266, 262 + i * 110, 364, 4), 'dark'); M([[330, 330], [560, 322], [566, 334], [336, 344]], 'dark');
  P([[28, 292], [108, 278], [108, 352], [28, 340]], 'metal', { lift: 0.6 }); M([[28, 304], [84, 298], [84, 330], [28, 324]], 'ink'); M(bar(28, 316, 108, 316, 3), 'metal');
  P([[580, 254], [650, 204], [770, 190], [868, 232], [910, 262]], 'glass', { lift: 0.9 }); glassFrame(M, [[764, 192, 760, 252]]); M(bar(650, 206, 662, 254, 4), 'dark');
  P([[590, 326], [800, 308], [826, 354], [660, 380]], 'dark', { lift: 0.9 }); M([[650, 332], [790, 318], [806, 344], [676, 362]], 'ink'); P([[900, 290], [1012, 318], [900, 328]], 'dark', { lift: 0.4 });
  M(ng(450, 312, 22, 22, 10), 'accent'); M(ng(450, 312, 11, 11, 8), 'light');
  return p.svg(seed);
}

/* ---------- helicopters ---------- */
const blade = (P, M, hx, hy, len, side, droop) => { P(bar(hx, hy, hx + side * len * 0.55, hy + droop * 0.3, 10), 'ink', { lift: 0.6 }); P(bar(hx + side * len * 0.55, hy + droop * 0.3, hx + side * len, hy + droop, 9), 'ink', { lift: 0.6 }); M(bar(hx + side * (len - 36), hy + droop * 0.94, hx + side * len, hy + droop, 10), 'accent'); };
export function apache(seed, o = {}) { // AH-64 layout: long tapering boom, tall fin, tandem stepped cockpit, nacelles, chin sensor, stub wings, tail wheel
  const { p, P, M, r } = mk(seed, AIR, { palette: 'green', ...o }), camo = p.camoClip;
  P([[44, 188], [420, 212], [420, 304], [44, 222]], 'body', { lift: 1 }); for (let i = 0; i < 5; i++) M(bar(110 + i * 60, 190 + i * 7, 110 + i * 60, 226 + i * 10, 3), 'dark');
  P([[52, 216], [26, 92], [92, 76], [152, 206]], 'dark', { lift: 0.9 }); M(ng(88, 140, 12, 12, 8), 'accent'); M([[40, 100], [84, 92], [100, 120], [48, 130]], 'camoA');
  M(bar(52, 104, 128, 180, 7), 'ink'); M(bar(52, 180, 128, 104, 7), 'ink'); M(ng(90, 142, 8, 8, 6), 'metal');
  P([[150, 240], [108, 270], [300, 278], [334, 254]], 'dark', { lift: 0.7 });
  P(bar(262, 280, 240, 378, 7), 'ink', { lift: 0.3 }); P(ng(238, 388, 14, 14, 8), 'rubber', { lift: 0.8 });
  P(bar(520, 172, 520, 104, 18), 'dark', { lift: 0.7 }); P(R(488, 84, 64, 24), 'metal', { lift: 0.9 }); blade(P, M, 500, 96, 460, -1, 18); blade(P, M, 540, 96, 460, 1, 22);
  const body = spline([[352, 236], [420, 210], [540, 200], [650, 206], [738, 216], [800, 234], [868, 258], [930, 284], [968, 302], [978, 318], [944, 340], [880, 352], [760, 360], [580, 364], [440, 360], [370, 340], [352, 290]], true, 5);
  P(spline([[404, 214], [436, 168], [520, 152], [620, 160], [676, 196], [696, 218]], true, 5), 'dark', { lift: 0.9 }); P([[388, 186], [414, 172], [430, 216], [396, 232]], 'ink', { lift: 0.4 }); M([[560, 176], [650, 182], [660, 196], [572, 190]], 'metal'); for (let i = 0; i < 4; i++) M(bar(440 + i * 34, 172, 446 + i * 34, 196, 4), 'ink');
  P(body, 'body', { lift: 1.3, k: 0.55 }); camo(body, ['camoA', 'camoB'], 4, 70);
  P([[630, 212], [662, 164], [722, 158], [756, 214]], 'glass', { lift: 0.9 }); M(bar(694, 162, 708, 212, 6), 'dark'); // pilot (rear, high)
  P([[776, 236], [806, 196], [856, 192], [898, 240], [906, 262]], 'glass', { lift: 0.9 }); M(bar(836, 194, 848, 246, 6), 'dark'); M([[744, 214], [776, 218], [780, 244], [748, 242]], 'dark'); // gunner (front, low)
  P(spline([[930, 276], [1004, 292], [1012, 316], [972, 338], [932, 330]], true, 4), 'dark', { lift: 0.8 }); M(ng(992, 304, 11, 11, 8), 'glass'); M(ng(982, 324, 9, 9, 8), 'glass');
  P(R(826, 344, 64, 22), 'dark', { lift: 0.7 }); P(bar(880, 358, 982, 372, 9), 'ink', { lift: 0.5 });
  P([[470, 326], [672, 320], [686, 338], [480, 346]], 'body', { lift: 0.8 });
  P(bar(540, 344, 540, 358, 9), 'dark', { lift: 0.3 }); P(spline([[470, 358], [500, 352], [640, 352], [668, 366], [640, 384], [500, 384]], true, 5), 'light', { lift: 0.8 }); M(R(560, 352, 8, 32), 'accent'); P([[668, 358], [690, 366], [668, 376]], 'ink', { lift: 0.3 });
  for (let i = 0; i < 2; i++) { P(bar(690, 344 + i * 14, 800, 344 + i * 14, 9), 'light', { lift: 0.4 }); P([[800, 339 + i * 14], [826, 344 + i * 14], [800, 349 + i * 14]], 'ink', { lift: 0.2 }); }
  P(bar(600, 360, 598, 384, 9), 'ink', { lift: 0.3 }); P(ng(598, 398, 21, 21, 8), 'rubber', { lift: 0.8 }); M(ng(598, 398, 8, 8, 6), 'metal');
  return p.svg(seed);
}
export function hind(seed, o = {}) { // Mi-24 layout: deep fish body, stepped double bubble canopy, humped engines, mid wing with big pods, three-blade tail rotor, sprung gear
  const { p, P, M, r } = mk(seed, AIR, { palette: 'sand', ...o }), camo = p.camoClip;
  P([[64, 202], [410, 240], [410, 292], [64, 238]], 'body', { lift: 1 }); M(bar(150, 210, 150, 250, 4), 'dark'); M(bar(240, 218, 240, 264, 4), 'dark'); M(bar(330, 228, 330, 276, 4), 'dark');
  P([[70, 238], [30, 100], [98, 84], [168, 232]], 'dark', { lift: 0.9 }); M(ng(96, 156, 13, 13, 8), 'accent'); P([[64, 100], [100, 90], [102, 132], [66, 138]], 'camoA', { lift: 0 });
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; M(bar(40 + 4, 140, 44 + Math.cos(a) * 60, 140 + Math.sin(a) * 60, 8), 'ink'); } M(ng(44, 140, 8, 8, 6), 'metal');
  P([[110, 246], [66, 270], [260, 278], [290, 254]], 'dark', { lift: 0.7 });
  P(bar(560, 176, 560, 104, 26), 'dark', { lift: 0.7 }); P(R(520, 80, 80, 28), 'metal', { lift: 0.9 }); blade(P, M, 520, 94, 460, -1, 16); blade(P, M, 600, 94, 460, 1, 20); P(bar(560, 94, 584, 76, 10), 'ink', { lift: 0.4 });
  const body = spline([[360, 236], [430, 204], [540, 188], [690, 190], [776, 208], [842, 240], [912, 268], [966, 292], [990, 316], [960, 338], [890, 356], [770, 376], [600, 388], [450, 380], [380, 330]], true, 5);
  P(spline([[424, 198], [460, 138], [550, 126], [640, 142], [680, 188], [690, 200]], true, 5), 'dark', { lift: 0.9 }); P([[414, 168], [440, 160], [452, 210], [420, 220]], 'ink', { lift: 0.4 }); for (let i = 0; i < 3; i++) M(bar(470 + i * 56, 140, 476 + i * 56, 182, 4), 'ink');
  P(body, 'body', { lift: 1.3, k: 0.55 }); camo(body, ['camoA', 'camoB'], 6, 70);
  for (let i = 0; i < 4; i++) M(R(430 + i * 62, 252, 38, 34), 'glass');
  P(spline([[746, 212], [772, 168], [826, 152], [872, 166], [890, 216]], true, 5), 'glass', { lift: 0.9 }); M(bar(822, 156, 828, 212, 6), 'dark');
  P(spline([[880, 252], [906, 218], [948, 212], [980, 248], [986, 288], [940, 294]], true, 5), 'glass', { lift: 0.9 }); M(bar(938, 214, 950, 288, 5), 'dark');
  P([[520, 340], [740, 330], [756, 350], [530, 362]], 'body', { lift: 0.8 }); for (let i = 0; i < 2; i++) { const x = 560 + i * 120; P(spline([[x, 362], [x + 20, 356], [x + 100, 356], [x + 116, 376], [x + 100, 396], [x + 20, 396]], true, 5), 'dark', { lift: 0.8 }); M(ng(x + 108, 376, 7, 14, 6), 'ink'); M(R(x + 50, 358, 8, 36), 'accent'); }
  P(bar(660, 388, 650, 410, 12), 'ink', { lift: 0.3 }); P(ng(650, 420, 22, 22, 8), 'rubber', { lift: 0.8 }); M(ng(650, 420, 9, 9, 6), 'metal'); P(bar(930, 336, 930, 404, 9), 'ink', { lift: 0.3 }); P(ng(930, 416, 15, 15, 8), 'rubber', { lift: 0.8 });
  P(bar(940, 334, 1010, 348, 9), 'ink', { lift: 0.5 });
  return p.svg(seed);
}

/* ---------- mine-protected truck (MaxxPro/Cougar layout): tall slab cab, short hood, big tyres, angled V-hull sill ---------- */
export function mrap(seed, o = {}) {
  const { p, P, M, r } = mk(seed, LAND, { palette: 'olive', ...o }), camo = p.camoClip;
  const WY = 372, WR = 74; // wheel centre y and radius (ground = 446)
  P([[120, 362], [960, 368], [930, 396], [150, 392]], 'dark', { lift: 0.7 }); // V-hull sill
  const cab = [[100, 362], [100, 100], [132, 64], [560, 64], [610, 92], [690, 190], [700, 362]];
  P(cab, 'body', { lift: 1.2, k: 0.62 }); camo(cab, ['camoA', 'camoB'], 6, 70);
  const hood = [[690, 362], [690, 196], [760, 188], [900, 200], [962, 240], [996, 290], [1000, 362]];
  P(hood, 'body', { lift: 1.1 }); camo(hood, ['camoA', 'camoB'], 3, 50);
  M([[700, 204], [756, 196], [898, 208], [950, 244], [700, 244]], 'dark'); M(R(930, 262, 50, 70), 'ink'); M(R(936, 270, 40, 10), 'light'); M(R(936, 296, 40, 10), 'light'); M(R(940, 322, 36, 16), 'gold');
  P([[230, 90], [396, 90], [396, 196], [230, 196]], 'dark', { lift: 0.6 }); M(R(246, 104, 134, 78), 'glass'); M(bar(313, 100, 313, 182, 7), 'dark'); // side window pair
  P([[430, 90], [556, 90], [590, 112], [590, 196], [430, 196]], 'dark', { lift: 0.6 }); M(R(446, 104, 110, 78), 'glass');
  M([[620, 96], [684, 190], [640, 190], [612, 112]], 'glass');
  M(bar(412, 70, 412, 356, 6), 'dark'); M(bar(205, 70, 205, 356, 6), 'dark'); M(R(214, 250, 56, 8), 'ink'); M(R(428, 250, 56, 8), 'ink');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) M(ng(130 + i * 70, 300 + j * 30, 5, 5, 6), 'dark');
  M(R(740, 262, 150, 8), 'dark'); M(R(690, 340, 310, 10), 'ink');
  P([[260, 64], [270, 16], [410, 16], [424, 64]], 'dark', { lift: 0.8 }); M(R(280, 28, 118, 14), 'ink'); P(bar(398, 32, 520, 30, 11), 'metal', { lift: 0.5 }); P(R(480, 26, 22, 14), 'dark', { lift: 0.5 }); // gunner shield
  P(bar(140, 64, 112, -30, 6), 'ink', { lift: 0.3 }); P(bar(190, 64, 180, -4, 6), 'ink', { lift: 0.3 }); P(R(520, 40, 36, 24), 'dark', { lift: 0.6 });
  P(bar(704, 190, 704, 40, 12), 'metal', { lift: 0.5 }); P(R(694, 30, 22, 14), 'ink', { lift: 0.3 });
  P(ng(70, 250, 46, 46, 10), 'rubber', { lift: 0.8 }); M(ng(70, 250, 22, 22, 8), 'metal');
  [[300, WY], [800, WY]].forEach(([x, y]) => { M(ng(x, y - 4, WR + 18, WR + 18, 12), 'ink'); P(ng(x, y, WR, WR, 14), 'rubber', { lift: 0.9 }); M(ng(x, y, WR * 0.62, WR * 0.62, 12), 'dark'); P(ng(x, y, WR * 0.4, WR * 0.4, 10), 'metal', { lift: 0 }); M(ng(x, y, WR * 0.14, WR * 0.14, 6), 'ink'); for (let a = 0; a < 10; a++) M(ng(x + Math.cos(a * 0.628) * WR * 0.52, y + Math.sin(a * 0.628) * WR * 0.52, 4, 4, 4), 'ink'); });
  M(ng(520, 300, 12, 12, 8), 'accent');
  return p.svg(seed);
}

const swap = { fdelta: delta, fswept: sweptWing, fstealth: stealth, apache, hind, mrap };
export const ROSTER = BASE.map((e) => (swap[e.id] ? { ...e, fn: swap[e.id] } : e));
