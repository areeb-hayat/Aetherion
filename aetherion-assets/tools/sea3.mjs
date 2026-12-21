// Stage 4c: remaining ships, air-defence and missile batteries, satellites. Same paper style. Facing right; waterline y=400, ground y=446.
import { R, bar, ng, spline, hash } from './paper.mjs';
import { mk, LAND, NAV, boot } from './units.mjs';
import { lorry, tyre } from './land3.mjs';

const wake = (M) => { M([[20, 402], [1030, 402], [1010, 414], [40, 414]], 'light'); };
const portholes = (M, x, y, n, s = 28) => { for (let i = 0; i < n; i++) M(R(x + i * s, y, 10, 8), 'glass'); };

export function carrier(seed, o = {}) {
  const { p, P, M } = mk(seed, NAV, { palette: 'steel', ...o });
  const hp = [[30, 372], [50, 346], [940, 340], [1010, 318], [960, 400], [60, 400]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 392); portholes(M, 120, 366, 28, 28);
  P([[16, 330], [1034, 318], [1034, 338], [16, 346]], 'dark', { lift: 0.9 }); M(R(30, 322, 990, 5), 'light'); for (let i = 0; i < 9; i++) M(R(80 + i * 100, 324, 40, 4), 'ink'); // deck + markings
  P([[760, 342], [900, 336], [920, 376], [790, 380]], 'dark', { lift: 0.6 }); P(R(230, 340, 90, 8), 'dark', { lift: 0.5 });
  P([[560, 322], [566, 240], [610, 218], [704, 218], [736, 244], [744, 322]], 'body', { lift: 1.2 }); P([[560, 240], [744, 240], [744, 256], [560, 256]], 'dark', { lift: 0.5 }); M(R(590, 262, 130, 14), 'glass'); M(R(590, 286, 130, 8), 'dark');
  P(bar(630, 220, 634, 124, 12), 'ink', { lift: 0.5 }); P(R(600, 110, 80, 14), 'dark', { lift: 0.8 }); P(bar(690, 218, 692, 170, 8), 'ink', { lift: 0.4 }); P(ng(690, 160, 20, 12, 8), 'light', { lift: 0.8 }); M(bar(610, 118, 670, 118, 3), 'light');
  [[160, 0], [300, 1], [440, 0], [850, 1]].forEach(([x, f]) => { P([[x, 322], [x + 16, 306], [x + 62, 306], [x + 90, 322]], f ? 'light' : 'dark', { lift: 0.7 }); P(bar(x + 40, 308, x + 20, 296, 5), 'ink', { lift: 0.2 }); }); // parked aircraft
  P([[200, 346], [250, 340], [262, 330], [200, 330]], 'metal', { lift: 0.4 }); wake(M); return p.svg(seed);
}
export function corvette(seed, o = {}) {
  const { p, P, M } = mk(seed, NAV, { palette: 'haze', ...o });
  const hp = [[200, 366], [520, 362], [550, 340], [780, 338], [900, 312], [860, 400], [210, 400]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 392); portholes(M, 280, 370, 14, 26);
  P([[580, 338], [590, 282], [660, 264], [730, 286], [740, 338]], 'body', { lift: 1.1 }); M(R(606, 282, 110, 10), 'glass'); P(bar(660, 266, 664, 178, 8), 'ink', { lift: 0.5 }); P(R(636, 158, 56, 12), 'dark', { lift: 0.8 }); P(bar(700, 270, 712, 200, 6), 'ink', { lift: 0.4 });
  P([[780, 338], [790, 310], [836, 304], [850, 338]], 'dark', { lift: 0.9 }); P(bar(830, 320, 900, 314, 8), 'metal', { lift: 0.5 }); P([[380, 362], [386, 340], [500, 336], [510, 362]], 'dark', { lift: 0.7 });
  P(R(222, 346, 130, 20), 'dark', { lift: 0.5 }); M(R(380, 368, 40, 10), 'accent'); M(R(250, 348, 70, 4), 'light'); P(bar(520, 340, 520, 300, 6), 'ink', { lift: 0.3 }); wake(M); return p.svg(seed);
}
export function frigate(seed, o = {}) {
  const { p, P, M } = mk(seed, NAV, { palette: 'dark', ...o });
  const hp = [[90, 372], [500, 368], [520, 342], [860, 338], [980, 308], [930, 400], [100, 400]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 392); portholes(M, 170, 376, 25, 28);
  P([[150, 372], [156, 312], [340, 308], [360, 372]], 'body', { lift: 1 }); M(R(180, 326, 140, 8), 'dark'); M(R(170, 346, 120, 20), 'light'); P(R(380, 346, 100, 26), 'dark', { lift: 0.5 }); for (let i = 0; i < 6; i++) M(R(390 + i * 15, 352, 9, 14), 'ink');
  P([[500, 342], [508, 270], [570, 240], [680, 250], [696, 342]], 'body', { lift: 1.1 }); M(R(524, 262, 140, 10), 'glass'); M(R(520, 296, 160, 8), 'dark'); P(bar(630, 250, 636, 110, 10), 'ink', { lift: 0.5 }); P(R(600, 92, 70, 14), 'dark', { lift: 0.8 }); P(bar(560, 244, 560, 170, 7), 'ink', { lift: 0.4 }); P(ng(560, 164, 18, 14, 8), 'light', { lift: 0.7 });
  P([[700, 342], [706, 300], [770, 296], [790, 342]], 'dark', { lift: 0.9 }); P(bar(776, 312, 860, 306, 8), 'metal', { lift: 0.5 }); P([[800, 338], [850, 332], [880, 318], [880, 338]], 'dark', { lift: 0.7 }); M(R(450, 330, 40, 12), 'accent'); wake(M); return p.svg(seed);
}
export function droneShip(seed, o = {}) { // FUTURE: low faceted unmanned hull, no mast, sensor blisters, deck-flush VLS
  const { p, P, M } = mk(seed, NAV, { palette: 'steel', ...o });
  const hp = [[70, 374], [300, 346], [840, 344], [1000, 316], [950, 400], [80, 400]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 394);
  P([[280, 346], [330, 306], [700, 300], [790, 346]], 'dark', { lift: 1.1 }); M([[330, 308], [700, 302], [718, 316], [340, 322]], 'camoB'); for (let i = 0; i < 12; i++) M(R(360 + i * 30, 326, 18, 12), 'glass');
  P([[560, 302], [580, 272], [650, 270], [670, 302]], 'body', { lift: 0.9 }); M(ng(612, 284, 18, 8, 6), 'glass'); P(bar(650, 272, 660, 232, 5), 'ink', { lift: 0.3 }); P(ng(660, 228, 8, 8, 6), 'glass', { lift: 0.4 });
  P([[800, 344], [820, 320], [880, 322], [920, 336]], 'dark', { lift: 0.8 }); P([[140, 374], [150, 340], [220, 338], [240, 360]], 'dark', { lift: 0.8 }); M(R(160, 346, 50, 6), 'glass'); M(R(480, 350, 90, 6), 'light'); wake(M); return p.svg(seed);
}
export function amphibious(seed, o = {}) {
  const { p, P, M } = mk(seed, NAV, { palette: 'haze', ...o });
  const hp = [[50, 372], [60, 340], [880, 334], [980, 314], [930, 400], [70, 400]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 392); portholes(M, 150, 364, 22, 30);
  P([[40, 332], [940, 324], [940, 340], [40, 346]], 'dark', { lift: 0.9 }); M(R(60, 328, 860, 4), 'light');
  P([[620, 326], [628, 250], [688, 228], [780, 232], [800, 326]], 'body', { lift: 1.2 }); M(R(648, 250, 120, 12), 'glass'); M(R(640, 280, 140, 8), 'dark'); P(bar(716, 230, 720, 150, 10), 'ink', { lift: 0.5 }); P(R(690, 134, 70, 14), 'dark', { lift: 0.8 }); P(bar(780, 232, 780, 190, 6), 'ink', { lift: 0.3 }); P(ng(780, 182, 16, 12, 8), 'light', { lift: 0.7 });
  P([[40, 372], [38, 340], [120, 340], [130, 372]], 'dark', { lift: 0.5 }); M([[44, 374], [118, 372], [122, 394], [50, 396]], 'ink'); // stern well door
  for (let i = 0; i < 2; i++) P([[240 + i * 170, 326], [256 + i * 170, 306], [330 + i * 170, 306], [350 + i * 170, 326]], i ? 'light' : 'dark', { lift: 0.7 }); P(bar(300, 306, 330, 290, 5), 'ink', { lift: 0.2 });
  P([[430, 346], [560, 346], [570, 378], [440, 378]], 'dark', { lift: 0.4 }); M(R(450, 354, 100, 14), 'ink'); wake(M); return p.svg(seed);
}
export function landingCraft(seed, o = {}) {
  const { p, P, M } = mk(seed, NAV, { palette: 'dark', ...o });
  const hp = [[200, 376], [880, 372], [920, 346], [960, 400], [220, 400]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 394);
  P([[880, 372], [930, 346], [1010, 400], [960, 400]], 'dark', { lift: 0.8 }); P(bar(930, 346, 1010, 400, 10), 'metal', { lift: 0.4 }); // lowered bow ramp
  P([[200, 376], [202, 330], [870, 326], [880, 372]], 'body', { lift: 1.1 }); for (let i = 0; i < 3; i++) { const x = 330 + i * 160; P(R(x, 300, 130, 40), i === 1 ? 'camoA' : 'dark', { lift: 0.7 }); M(ng(x + 24, 340, 10, 10, 6), 'rubber'); M(ng(x + 106, 340, 10, 10, 6), 'rubber'); M(R(x + 90, 306, 28, 12), 'glass'); }
  P([[222, 330], [230, 270], [300, 258], [312, 330]], 'body', { lift: 1 }); M(R(242, 276, 56, 22), 'glass'); P(bar(270, 260, 270, 216, 5), 'ink', { lift: 0.3 }); M(R(214, 346, 40, 12), 'accent'); wake(M); return p.svg(seed);
}
export function oiler(seed, o = {}) {
  const { p, P, M } = mk(seed, NAV, { palette: 'dark', ...o });
  const hp = [[40, 372], [100, 340], [900, 336], [1000, 310], [960, 400], [60, 400]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 392);
  P([[100, 340], [110, 290], [260, 280], [310, 340]], 'body', { lift: 1.1 }); M(R(126, 300, 110, 10), 'glass'); M(R(120, 322, 150, 6), 'dark'); P(bar(200, 282, 204, 200, 9), 'ink', { lift: 0.4 }); P(R(172, 184, 62, 12), 'dark', { lift: 0.7 }); P(R(240, 250, 40, 40), 'dark', { lift: 0.7 }); M(R(246, 256, 28, 12), 'accent'); // aft bridge + funnel
  for (let i = 0; i < 4; i++) { const x = 330 + i * 130; P(spline([[x, 338], [x + 8, 318], [x + 100, 318], [x + 112, 338]], true, 4), 'light', { lift: 0.8 }); M(R(x + 8, 322, 90, 5), 'dark'); }
  P(bar(330, 336, 920, 332, 8), 'ink', { lift: 0.3 }); [[430, 250], [660, 250]].forEach(([x, y]) => { P(bar(x, 334, x, y, 12), 'dark', { lift: 0.5 }); P(bar(x, y, x + 100, y + 44, 8), 'metal', { lift: 0.4 }); P(bar(x + 100, y + 44, x + 100, y + 110, 4), 'accent', { lift: 0.2 }); });
  P(bar(910, 338, 940, 290, 8), 'ink', { lift: 0.3 }); P([[800, 338], [810, 314], [860, 310], [880, 338]], 'dark', { lift: 0.8 }); M(R(100, 360, 80, 10), 'accent'); wake(M); return p.svg(seed);
}

/* ---------- air defence and missile batteries (truck / tracked carriers; ground y=446) ---------- */
export function aaGun(seed, o = {}) {
  const { p, P, M, camo } = mk(seed, LAND, { palette: 'grey', ...o });
  const t = [[100, 332], [100, 270], [150, 246], [700, 246], [880, 316], [888, 332]];
  P([[100, 332], [900, 332], [900, 410], [100, 410]], 'dark', { lift: 0.4 }); for (let i = 0; i < 7; i++) { const x = 150 + i * 110; M(ng(x, 380, 30, 30, 10), 'dark'); P(ng(x, 380, 22, 22, 10), 'metal', { lift: 0 }); }
  P(t, 'body', { lift: 1 }); p.camoClip(t, ['camoA', 'camoB'], 4, 60);
  P([[260, 250], [280, 170], [360, 140], [600, 140], [660, 170], [680, 250]], 'body', { lift: 1.3 }); M(R(300, 160, 330, 8), 'dark');
  for (const dy of [0, 26]) { P(bar(560, 194 + dy, 900, 150 + dy, 14), 'metal', { lift: 0.6 }); P(bar(880, 152 + dy, 960, 143 + dy, 20), 'ink', { lift: 0.3 }); } P([[580, 160], [620, 150], [630, 250], [584, 250]], 'dark', { lift: 0.6 });
  P(bar(380, 140, 380, 100, 8), 'ink', { lift: 0.3 }); P(spline([[340, 92], [380, 56], [430, 92], [380, 108]], true, 4), 'light', { lift: 0.9 }); M(ng(380, 90, 20, 8, 8), 'ink'); P(bar(460, 140, 500, 100, 6), 'ink', { lift: 0.3 }); P(R(480, 84, 60, 30), 'dark', { lift: 0.8 }); M(ng(500, 98, 10, 10, 6), 'glass'); M(ng(420, 320, 11, 11, 8), 'accent'); return p.svg(seed);
}
export function laserAD(seed, o = {}) { // FUTURE: 8x8 truck with a raised dome turret and a glowing emitter
  const { p, P, M } = mk(seed, LAND, { palette: 'ghost', ...o });
  lorry(p, P, M, p.camoClip, [210, 330, 800]);
  P([[106, 330], [106, 220], [150, 200], [666, 200], [706, 220], [706, 330]], 'body', { lift: 1 }); M(R(130, 250, 120, 40), 'dark'); M(R(430, 220, 8, 108), 'dark'); M(R(460, 240, 200, 50), 'dark'); for (let i = 0; i < 5; i++) M(R(470 + i * 38, 250, 28, 28), 'glass');
  P([[340, 200], [350, 150], [420, 120], [500, 140], [520, 200]], 'dark', { lift: 1.2 }); P(spline([[390, 160], [430, 100], [520, 90], [560, 130], [540, 170]], true, 5), 'body', { lift: 1.2 }); P(bar(520, 120, 680, 70, 40), 'metal', { lift: 0.8 }); P(ng(688, 66, 26, 26, 10), 'dark', { lift: 0.9 }); M(ng(692, 64, 14, 14, 8), 'glass'); M(ng(692, 64, 6, 6, 6), 'light');
  M(bar(410, 110, 510, 96, 3), 'glass'); P(bar(150, 200, 120, 150, 6), 'ink', { lift: 0.3 }); P(R(110, 200, 36, 20), 'dark', { lift: 0.5 }); return p.svg(seed);
}
const canister = (P, M, x0, y0, x1, y1, w) => { P(bar(x0, y0, x1, y1, w), 'light', { lift: 0.8 }); const a = Math.atan2(y1 - y0, x1 - x0); P([[x1 + Math.cos(a - 0.3) * w * 0.5, y1 + Math.sin(a - 0.3) * w * 0.5], [x1 + Math.cos(a) * w * 1.1, y1 + Math.sin(a) * w * 1.1], [x1 + Math.cos(a + 0.3) * w * 0.5, y1 + Math.sin(a + 0.3) * w * 0.5]], 'ink', { lift: 0.2 }); M(bar(x0 + (x1 - x0) * 0.2, y0 + (y1 - y0) * 0.2, x0 + (x1 - x0) * 0.26, y0 + (y1 - y0) * 0.26, w + 2), 'accent'); };
export function samLong(seed, o = {}) { // 8x8 with a quad of canted canisters and a separate radar trailer behind the cab
  const { p, P, M } = mk(seed, LAND, { palette: 'olive', ...o });
  lorry(p, P, M, p.camoClip, [170, 280, 390, 800]);
  P([[104, 330], [104, 290], [700, 290], [700, 330]], 'body', { lift: 0.9 }); P([[130, 290], [150, 262], [640, 262], [670, 290]], 'dark', { lift: 0.7 });
  for (let i = 0; i < 4; i++) { const k = i * 18; canister(P, M, 250 - k * 0.4, 280 - k * 0.2, 640 - k * 0.4, 120 - k * 0.3, 34); }
  P(bar(220, 290, 260, 250, 10), 'dark', { lift: 0.4 }); M(ng(380, 312, 11, 11, 8), 'accent'); return p.svg(seed);
}
export function ballistic(seed, o = {}) { // TEL: long 8x8 with one big missile raised near vertical
  const { p, P, M } = mk(seed, LAND, { palette: 'sand', ...o });
  lorry(p, P, M, p.camoClip, [170, 280, 390, 800]);
  P([[104, 330], [104, 292], [700, 292], [700, 330]], 'body', { lift: 0.9 }); M(R(140, 304, 520, 8), 'dark'); P(bar(150, 292, 380, 270, 12), 'dark', { lift: 0.5 });
  P(bar(210, 290, 380, 52, 6), 'ink', { lift: 0.2 }); P(spline([[250, 300], [310, 286], [340, 300], [330, 316], [260, 316]], true, 4), 'dark', { lift: 0.8 });
  const a = Math.atan2(52 - 290, 380 - 210), L = 330; const ax = 210 + Math.cos(a) * 20, ay = 290 + Math.sin(a) * 20; P(bar(ax, ay, ax + Math.cos(a) * L, ay + Math.sin(a) * L, 64), 'light', { lift: 1 }); const tx = ax + Math.cos(a) * L, ty = ay + Math.sin(a) * L; P([[tx + 32 * Math.sin(a), ty - 32 * Math.cos(a)], [tx + Math.cos(a) * 80, ty + Math.sin(a) * 80], [tx - 32 * Math.sin(a), ty + 32 * Math.cos(a)]], 'dark', { lift: 0.8 });
  M(bar(ax + Math.cos(a) * 120, ay + Math.sin(a) * 120, ax + Math.cos(a) * 140, ay + Math.sin(a) * 140, 66), 'accent'); M(bar(ax + Math.cos(a) * 200, ay + Math.sin(a) * 200, ax + Math.cos(a) * 214, ay + Math.sin(a) * 214, 66), 'dark'); return p.svg(seed);
}
export function cruiseLauncher(seed, o = {}) { // 6x6 truck with four canted cruise-missile canisters
  const { p, P, M } = mk(seed, LAND, { palette: 'dark', ...o });
  lorry(p, P, M, p.camoClip, [230, 400, 800]);
  P([[104, 330], [104, 296], [700, 296], [700, 330]], 'body', { lift: 0.9 }); P(R(120, 270, 560, 28), 'dark', { lift: 0.7 });
  for (let i = 0; i < 4; i++) { const k = i * 70; canister(P, M, 150 + k, 262, 340 + k, 178, 30); } M(ng(430, 314, 11, 11, 8), 'accent'); return p.svg(seed);
}
export function coastal(seed, o = {}) { // truck with two big anti-ship missile boxes and a radar mast
  const { p, P, M } = mk(seed, LAND, { palette: 'grey', ...o });
  lorry(p, P, M, p.camoClip, [200, 330, 800]);
  P([[104, 330], [104, 296], [700, 296], [700, 330]], 'body', { lift: 0.9 }); P(R(130, 270, 530, 26), 'dark', { lift: 0.7 });
  for (let i = 0; i < 2; i++) { const k = i * 60; P(bar(200 + k, 262 - k * 0.1, 600 + k * 0.4, 150 - k * 0.4, 70), 'light', { lift: 0.9 }); M(bar(230 + k, 254 - k * 0.1, 290 + k, 240 - k * 0.2, 72), 'accent'); }
  P(bar(660, 296, 660, 140, 8), 'ink', { lift: 0.4 }); P(spline([[610, 130], [660, 96], [710, 130], [660, 146]], true, 4), 'dark', { lift: 0.8 }); M(bar(630, 128, 690, 128, 4), 'light'); M(ng(400, 316, 11, 11, 8), 'accent'); return p.svg(seed);
}

/* ---------- satellites (no ground, floating): bus + panels, each with its own payload ---------- */
const panels = (P, M, cx, cy, side, n) => { const x0 = cx + side * 90; for (let i = 0; i < n; i++) { const x = x0 + side * i * 118, w = 112; const pts = [[x, cy - 30], [x + side * w, cy - 52], [x + side * w, cy + 52], [x, cy + 30]]; P(pts, 'dark', { lift: 0.8 }); M(pts, 'glass'); for (let k = 1; k < 4; k++) M(bar(x + side * w * k / 4, cy - 52 + k * 2, x + side * w * k / 4, cy + 52 - k * 2, 3), 'ink'); M(bar(x, cy, x + side * w, cy, 3), 'ink'); } P(bar(cx + side * 60, cy, x0, cy, 8), 'ink', { lift: 0.4 }); };
export function reconSat(seed, o = {}) {
  const { p, P, M } = mk(seed, NAV, { palette: 'dark', ...o });
  panels(P, M, 500, 300, -1, 3); panels(P, M, 500, 300, 1, 3);
  P([[420, 250], [580, 250], [600, 350], [400, 350]], 'body', { lift: 1.2 }); M(R(430, 270, 140, 10), 'accent'); M(R(430, 330, 140, 6), 'dark');
  P(bar(500, 250, 500, 120, 90), 'metal', { lift: 1 }); P(ng(500, 118, 48, 16, 12), 'dark', { lift: 0.8 }); M(ng(500, 118, 36, 10, 10), 'glass'); P(bar(500, 350, 500, 400, 12), 'ink', { lift: 0.4 }); P(spline([[430, 410], [500, 380], [570, 410], [500, 420]], true, 4), 'light', { lift: 0.7 }); return p.svg(seed);
}
export function comSat(seed, o = {}) {
  const { p, P, M } = mk(seed, NAV, { palette: 'haze', ...o });
  panels(P, M, 500, 330, -1, 3); panels(P, M, 500, 330, 1, 3);
  P([[430, 280], [570, 280], [580, 380], [420, 380]], 'body', { lift: 1.2 }); M(R(440, 300, 120, 8), 'accent'); M(ng(500, 350, 18, 18, 8), 'glass');
  P(bar(470, 280, 420, 200, 8), 'ink', { lift: 0.4 }); P(spline([[340, 170], [420, 150], [470, 190], [400, 230]], true, 5), 'light', { lift: 0.9 }); P(bar(530, 280, 600, 190, 8), 'ink', { lift: 0.4 }); P(spline([[560, 150], [640, 130], [690, 170], [620, 210]], true, 5), 'light', { lift: 0.9 }); M(ng(400, 190, 6, 6, 6), 'ink'); M(ng(630, 170, 6, 6, 6), 'ink'); return p.svg(seed);
}
export function asat(seed, o = {}) { // FUTURE: bus with a grappling arm, thruster cluster and a kinetic interceptor on a rail
  const { p, P, M } = mk(seed, NAV, { palette: 'steel', ...o });
  panels(P, M, 360, 300, -1, 2);
  P([[300, 250], [560, 250], [580, 350], [290, 350]], 'body', { lift: 1.2 }); M(R(320, 270, 220, 10), 'accent'); for (let i = 0; i < 4; i++) M(ng(340 + i * 60, 322, 14, 14, 8), 'dark');
  P(bar(560, 290, 680, 250, 14), 'metal', { lift: 0.7 }); P(bar(680, 250, 780, 300, 12), 'metal', { lift: 0.7 }); P(ng(680, 250, 14, 14, 8), 'dark', { lift: 0.5 }); P([[780, 286], [830, 270], [840, 290], [800, 306]], 'dark', { lift: 0.7 }); P([[780, 314], [830, 332], [840, 312], [800, 298]], 'dark', { lift: 0.7 });
  P(bar(430, 250, 430, 190, 10), 'ink', { lift: 0.3 }); P(bar(400, 190, 640, 190, 28), 'light', { lift: 1 }); P([[640, 176], [700, 190], [640, 204]], 'dark', { lift: 0.5 }); M(R(430, 182, 10, 16), 'accent');
  P(R(280, 350, 60, 24), 'dark', { lift: 0.6 }); M(ng(310, 372, 10, 10, 6), 'glass'); P(bar(560, 350, 560, 372, 10), 'ink', { lift: 0.3 }); return p.svg(seed);
}

const Ent = (id, file, fn, unit, model, notes, o = {}) => ({ id, file, fn, seed: hash(id), o, unit, model, notes });
export const SEA3 = [
  Ent('cv', 'naval/aircraft_carrier.svg', carrier, 'CARRIER', 'Aircraft carrier', 'Flat deck, starboard island, parked aircraft, sponsons.'),
  Ent('corv', 'naval/corvette.svg', corvette, 'FRIGATE', 'Corvette', 'Small hull, one gun, short mast.'),
  Ent('ffg', 'naval/frigate.svg', frigate, 'FRIGATE', 'Frigate', 'Hangar and flight deck, tall mast, VLS, bow gun.'),
  Ent('dws', 'naval/drone_warship.svg', droneShip, 'FRIGATE', 'Drone warship (FUTURE)', 'Low faceted hull, no mast, flush VLS.'),
  Ent('lhd', 'naval/amphibious_assault_ship.svg', amphibious, 'AMPHIBIOUS', 'Amphibious assault ship', 'Through deck, island, stern well door, landing craft.'),
  Ent('lcu', 'naval/landing_craft.svg', landingCraft, 'AMPHIBIOUS', 'Landing craft', 'Open well with vehicles, bow ramp, small wheelhouse aft.'),
  Ent('aor', 'naval/fleet_oiler.svg', oiler, 'AUXILIARY', 'Fleet oiler', 'Aft bridge, deck tanks, replenishment gantries.'),
  Ent('aag', 'land/anti_aircraft_gun.svg', aaGun, 'SAM_SHORT', 'Anti-aircraft gun', 'Tracked carrier, twin autocannon turret, radar dish.'),
  Ent('lad', 'land/laser_air_defence.svg', laserAD, 'SAM_SHORT', 'Laser air defence (FUTURE)', 'Truck with dome turret and emitter.'),
  Ent('sam', 'land/long_range_air_defence.svg', samLong, 'SAM_LONG', 'Long-range air defence launcher', 'Truck with canted canister quad.'),
  Ent('tel', 'land/ballistic_missile_launcher.svg', ballistic, 'BALLISTIC', 'Ballistic missile launcher', 'Long truck, one large missile raised.'),
  Ent('cml', 'land/cruise_missile_launcher.svg', cruiseLauncher, 'CRUISE', 'Missile launcher', 'Truck with four canted canisters.'),
  Ent('cst', 'land/coastal_battery.svg', coastal, 'COASTAL', 'Coastal anti-ship battery', 'Truck with two big missile boxes and radar mast.'),
  Ent('rsat', 'space/reconnaissance_satellite.svg', reconSat, 'RECON_SAT', 'Reconnaissance satellite', 'Bus, three-panel arrays, telescope barrel.'),
  Ent('csat', 'space/communications_satellite.svg', comSat, 'COMSAT', 'Communications satellite', 'Bus, two dishes, panels.'),
  Ent('asat', 'space/anti_satellite_platform.svg', asat, 'ASAT', 'Anti-satellite platform (FUTURE)', 'Bus with grappling arm and interceptor rail.'),
];
