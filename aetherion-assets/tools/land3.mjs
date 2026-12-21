// Stage 4, land: artillery, support, light vehicles, infantry variants, future armour. Same paper style as units.mjs.
import { R, bar, ng, spline, hash } from './paper.mjs';
import { mk, LAND, trackRun, wheels, soldier } from './units.mjs';

export const tyre = (P, M, x, y, r) => { M(ng(x, y - 4, r + 12, r + 12, 12), 'ink'); P(ng(x, y, r, r, 14), 'rubber', { lift: 0.9 }); M(ng(x, y, r * 0.6, r * 0.6, 12), 'dark'); P(ng(x, y, r * 0.38, r * 0.38, 10), 'metal', { lift: 0 }); M(ng(x, y, r * 0.13, r * 0.13, 6), 'ink'); };
/** Cab-over lorry chassis. Body goes on y 140..330, x 100..700. Ground y = 446. */
export function lorry(p, P, M, camo, axles = [210, 330, 800]) {
  P([[100, 330], [960, 330], [960, 356], [100, 356]], 'dark', { lift: 0.7 }); // chassis rail
  const cab = [[716, 346], [716, 170], [748, 138], [872, 138], [950, 232], [968, 346]];
  P(cab, 'body', { lift: 1.2 }); camo(cab, ['camoA', 'camoB'], 3, 40);
  M([[756, 154], [866, 154], [926, 232], [756, 232]], 'glass'); M(R(738, 160, 12, 70), 'dark'); M(bar(742, 252, 960, 252, 4), 'dark'); M(R(930, 262, 28, 22), 'light'); M(R(722, 300, 240, 8), 'dark'); P([[950, 330], [978, 330], [978, 352], [950, 352]], 'ink', { lift: 0.4 });
  P(bar(700, 140, 696, 70, 5), 'ink', { lift: 0.3 }); P(R(676, 318, 28, 20), 'dark', { lift: 0.4 });
  axles.forEach((x) => { P(spline([[x - 66, 340], [x - 54, 308], [x, 296], [x + 54, 308], [x + 66, 340]], false, 4), 'dark', { lift: 0.5 }); tyre(P, M, x, 394, 50); });
}
const crate = (P, M, x, y, w, h) => { P(R(x, y, w, h), 'camoA', { lift: 0.6 }); M(bar(x, y, x + w, y + h, 5), 'ink'); M(R(x + 4, y + 4, w - 8, 5), 'ink'); };

export function cargoTruck(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'olive', ...o }), camo = p.camoClip;
  lorry(p, P, M, camo, [200, 320, 800]);
  P([[106, 330], [106, 200], [150, 162], [300, 150], [620, 150], [696, 178], [706, 330]], 'camoB', { lift: 1 }); P(R(106, 316, 600, 16), 'dark', { lift: 0.4 });
  for (let i = 0; i < 7; i++) M(bar(150 + i * 86, 156, 150 + i * 86, 318, 5), 'dark'); M(R(110, 322, 596, 6), 'ink');
  P(spline([[690, 190], [706, 200], [706, 320], [690, 320]], false, 3), 'dark', { lift: 0 }); P(ng(120, 380, 32, 32, 10), 'rubber', { lift: 0.5 }); M(ng(120, 380, 14, 14, 8), 'metal');
  return p.svg(seed);
}
export function fuelTruck(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'sand', ...o });
  lorry(p, P, M, p.camoClip, [210, 330, 800]);
  P(spline([[104, 326], [104, 236], [128, 190], [180, 168], [620, 168], [676, 190], [702, 236], [702, 326], [660, 340], [140, 340]], true, 5), 'light', { lift: 1.1 });
  for (let i = 0; i < 4; i++) M(bar(210 + i * 130, 172, 214 + i * 130, 336, 7), 'dark'); M(R(110, 256, 590, 22), 'accent'); M([[300, 210], [340, 210], [352, 262], [292, 262]], 'gold');
  for (let i = 0; i < 3; i++) P(R(240 + i * 150, 140, 54, 30), 'dark', { lift: 0.7 }); P(R(116, 322, 60, 44), 'dark', { lift: 0.6 }); M(ng(146, 346, 16, 16, 8), 'metal'); P(bar(120, 150, 120, 300, 5), 'ink', { lift: 0.3 });
  return p.svg(seed);
}
export function commandPost(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'grey', ...o });
  lorry(p, P, M, p.camoClip, [210, 330, 800]);
  P([[106, 330], [106, 148], [150, 128], [666, 128], [706, 148], [706, 330]], 'body', { lift: 1.1 }); M(R(150, 168, 90, 60), 'glass'); M(R(270, 168, 90, 60), 'glass'); M(R(420, 150, 8, 178), 'dark'); M(R(560, 188, 100, 120), 'dark'); M(R(570, 198, 80, 100), 'ink'); M(R(120, 262, 440, 8), 'dark');
  P(R(220, 96, 110, 34), 'metal', { lift: 0.8 }); for (let i = 0; i < 3; i++) M(bar(236 + i * 36, 100, 236 + i * 36, 126, 4), 'ink');
  P(bar(560, 128, 560, 10, 7), 'ink', { lift: 0.4 }); P(bar(620, 128, 620, 40, 6), 'ink', { lift: 0.4 }); M(bar(545, 40, 575, 40, 5), 'ink');
  P(spline([[360, 128], [380, 76], [440, 54], [500, 78], [494, 98], [440, 82], [394, 104], [384, 128]], true, 4), 'light', { lift: 0.8 }); P(bar(440, 128, 440, 80, 8), 'dark', { lift: 0.4 });
  return p.svg(seed);
}
export function radarVehicle(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'olive', ...o });
  lorry(p, P, M, p.camoClip, [210, 330, 800]);
  P([[106, 330], [106, 220], [150, 200], [640, 200], [700, 230], [706, 330]], 'body', { lift: 1 }); M(R(150, 240, 100, 50), 'dark'); M(R(300, 230, 8, 98), 'dark'); M(R(520, 230, 120, 60), 'dark');
  P(bar(380, 200, 380, 112, 20), 'dark', { lift: 0.7 }); P(bar(380, 120, 560, 84, 16), 'dark', { lift: 0.6 });
  const pan = [[320, 40], [650, 14], [668, 100], [338, 126]]; P(pan, 'dark', { lift: 1 }); for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) M(R(344 + i * 34, 46 + j * 24 - i * 3, 24, 16), 'ink'); M(bar(330, 80, 660, 56, 4), 'metal');
  P(bar(440, 126, 410, 196, 12), 'dark', { lift: 0.5 }); P(R(120, 346, 40, 30), 'dark', { lift: 0.5 });
  return p.svg(seed);
}
export function ewVehicle(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'dark', ...o });
  lorry(p, P, M, p.camoClip, [210, 330, 800]);
  P([[106, 330], [106, 170], [150, 150], [666, 150], [706, 170], [706, 330]], 'body', { lift: 1.1 }); M(R(150, 190, 80, 50), 'glass'); M(R(430, 170, 8, 158), 'dark'); M(R(120, 270, 300, 8), 'dark'); M(R(456, 196, 200, 100), 'dark'); for (let i = 0; i < 4; i++) M(R(466 + i * 48, 206, 36, 36), 'ink');
  for (let i = 0; i < 4; i++) { const x = 170 + i * 150; P(bar(x, 150, x, 40 + (i % 2) * 40, 7), 'ink', { lift: 0.4 }); M(bar(x - 24, 56 + (i % 2) * 40, x + 24, 56 + (i % 2) * 40, 5), 'ink'); M(bar(x - 16, 82 + (i % 2) * 40, x + 16, 82 + (i % 2) * 40, 5), 'ink'); }
  P(spline([[600, 150], [620, 100], [680, 84], [720, 112], [706, 150]], true, 4), 'light', { lift: 0.8 }); P(bar(660, 150, 660, 108, 8), 'dark', { lift: 0.4 });
  return p.svg(seed);
}
export function engineerDozer(seed, o = {}) {
  const { p, P, M, camo } = { ...mk(seed, LAND, { palette: 'sand', ...o }), camo: null };
  trackRun(P, M, 220, 800, 330, 400, 26, 5, 372);
  P([[260, 340], [260, 280], [300, 262], [520, 262], [800, 300], [810, 340]], 'body', { lift: 1 }); M([[540, 266], [790, 300], [700, 304], [530, 290]], 'dark');
  P([[330, 262], [338, 150], [372, 130], [500, 130], [520, 262]], 'body', { lift: 1.1 }); M(R(352, 148, 130, 80), 'glass'); M(bar(418, 146, 418, 226, 6), 'dark'); P(R(318, 116, 220, 16), 'dark', { lift: 0.6 }); P(bar(520, 130, 520, 40, 7), 'ink', { lift: 0.3 }); M(R(350, 214, 110, 10), 'dark');
  P(bar(800, 330, 900, 360, 22), 'dark', { lift: 0.7 }); P(bar(800, 300, 900, 330, 22), 'dark', { lift: 0.7 }); P(spline([[880, 190], [960, 176], [998, 214], [990, 370], [950, 410], [880, 400]], true, 4), 'metal', { lift: 1 }); M(bar(892, 200, 976, 190, 8), 'light'); M(bar(900, 390, 970, 394, 8), 'ink');
  P(bar(500, 130, 450, 60, 16), 'dark', { lift: 0.4 }); P(bar(270, 336, 200, 410, 16), 'dark', { lift: 0.7 }); P(bar(200, 410, 160, 440, 12), 'metal', { lift: 0.5 });
  M(ng(300, 300, 11, 11, 8), 'accent');
  return p.svg(seed);
}
export function bridgeLayer(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'olive', ...o }), camo = p.camoClip;
  trackRun(P, M, 100, 880, 330, 400, 32, 7, 366);
  const hull = [[120, 332], [120, 270], [160, 244], [700, 244], [866, 316], [874, 332]]; P(hull, 'body', { lift: 1 }); camo(hull, ['camoA', 'camoB'], 5, 64);
  for (let i = 0; i < 5; i++) P([[198 + i * 124, 298], [310 + i * 124, 298], [312 + i * 124, 346], [198 + i * 124, 346]], i % 2 ? 'body' : 'dark', { lift: 0.5 });
  P([[660, 244], [670, 160], [740, 140], [860, 172], [880, 250]], 'body', { lift: 1.1 }); M(R(720, 158, 90, 36), 'glass'); M(bar(780, 154, 780, 192, 5), 'dark'); P(bar(660, 160, 640, 100, 8), 'ink', { lift: 0.3 });
  P([[140, 244], [140, 200], [680, 196], [680, 244]], 'dark', { lift: 0.9 }); P([[150, 200], [150, 164], [670, 160], [670, 200]], 'metal', { lift: 1 }); for (let i = 0; i < 12; i++) M(bar(170 + i * 42, 166, 170 + i * 42, 198, 5), 'dark'); M(R(150, 164, 520, 6), 'light');
  P(bar(110, 200, 130, 140, 16), 'dark', { lift: 0.6 }); P(bar(640, 196, 1000, 120, 18), 'dark', { lift: 0.6 }); P([[980, 110], [1012, 104], [1012, 140], [980, 146]], 'metal', { lift: 0.5 });
  M(ng(450, 320, 11, 11, 8), 'accent');
  return p.svg(seed);
}
export function selfPropelled(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'grey', ...o }), camo = p.camoClip;
  trackRun(P, M, 100, 880, 330, 400, 32, 7, 366);
  const hull = [[120, 332], [120, 262], [160, 238], [700, 238], [864, 312], [872, 332]]; P(hull, 'body', { lift: 1 }); camo(hull, ['camoA', 'camoB'], 5, 64);
  for (let i = 0; i < 5; i++) P([[198 + i * 124, 298], [310 + i * 124, 298], [312 + i * 124, 346], [198 + i * 124, 346]], i % 2 ? 'body' : 'dark', { lift: 0.5 });
  P([[820, 296], [880, 300], [872, 330], [800, 322]], 'dark', { lift: 0.4 }); M(R(640, 252, 110, 10), 'ink');
  P(bar(600, 172, 1008, 168, 24), 'metal', { lift: 0.7 }); P(bar(600, 172, 760, 170, 44), 'dark', { lift: 0.8 }); P([[972, 154], [1014, 148], [1016, 190], [978, 194]], 'ink', { lift: 0.4 }); P(bar(660, 190, 770, 190, 14), 'dark', { lift: 0.3 });
  const t = [[260, 238], [270, 128], [330, 98], [560, 98], [670, 130], [690, 238]]; P(t, 'body', { lift: 1.3 }); camo(t, ['camoA', 'camoB'], 3, 44);
  P([[640, 120], [690, 140], [700, 238], [650, 238]], 'dark', { lift: 0 }); P([[390, 98], [396, 70], [450, 70], [456, 98]], 'dark', { lift: 0.7 }); M(R(398, 74, 50, 8), 'glass'); P(bar(420, 70, 480, 54, 7), 'ink', { lift: 0.3 }); P(R(500, 76, 44, 22), 'dark', { lift: 0.6 }); M(R(530, 80, 10, 12), 'glass');
  P([[100, 330], [60, 396], [150, 396], [170, 332]], 'dark', { lift: 0.8 }); P([[250, 238], [230, 148], [292, 130], [300, 238]], 'dark', { lift: 0.7 }); P(bar(300, 120, 270, 40, 6), 'ink', { lift: 0.3 }); M(ng(480, 320, 11, 11, 8), 'accent');
  return p.svg(seed);
}
export function towedHowitzer(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'olive', ...o });
  P(bar(380, 330, 90, 440, 20), 'dark', { lift: 0.7 }); P(bar(380, 330, 140, 410, 14), 'dark', { lift: 0.4 }); P([[60, 436], [110, 420], [130, 446], [70, 452]], 'metal', { lift: 0.5 }); // trail legs and spade
  P(bar(540, 262, 1010, 240, 20), 'metal', { lift: 0.7 }); P(bar(520, 258, 760, 252, 40), 'dark', { lift: 0.8 }); P([[980, 228], [1014, 222], [1016, 260], [984, 264]], 'ink', { lift: 0.4 }); P(bar(560, 300, 740, 272, 18), 'dark', { lift: 0.4 });
  P([[430, 332], [430, 230], [520, 190], [600, 210], [610, 330]], 'body', { lift: 1.1 }); M([[440, 240], [520, 202], [590, 218], [596, 320]], 'camoA'); P([[470, 190], [480, 150], [540, 150], [550, 190]], 'dark', { lift: 0.6 });
  P(bar(450, 332, 450, 360, 22), 'dark', { lift: 0.4 }); tyre(P, M, 470, 394, 52); P(bar(470, 332, 470, 352, 16), 'ink', { lift: 0.3 });
  P(R(250, 420, 90, 30), 'camoA', { lift: 0.5 }); for (let i = 0; i < 3; i++) P(R(350 + i * 22, 424, 14, 26), 'metal', { lift: 0.4 });
  return p.svg(seed);
}
export function rocketArtillery(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'olive', ...o }), camo = p.camoClip;
  trackRun(P, M, 100, 900, 330, 400, 30, 7, 368);
  const hull = [[120, 332], [120, 268], [160, 248], [720, 248], [880, 316], [888, 332]]; P(hull, 'body', { lift: 1 }); camo(hull, ['camoA', 'camoB'], 5, 64);
  P([[700, 248], [710, 150], [760, 128], [850, 160], [888, 252]], 'body', { lift: 1.1 }); M(R(740, 146, 80, 44), 'glass'); M(bar(780, 144, 780, 190, 5), 'dark'); P(bar(740, 130, 724, 60, 6), 'ink', { lift: 0.3 });
  P(bar(190, 216, 790, 208, 80), 'body', { lift: 1.2 }); P([[780, 176], [800, 174], [800, 244], [780, 246]], 'dark', { lift: 0.4 }); for (let j = 0; j < 3; j++) for (let k = 0; k < 2; k++) M(ng(796, 190 + j * 22, 7, 7, 8), 'ink'); camo([[200, 180], [190, 250], [780, 246], [780, 176]], ['camoA'], 2, 40);
  P(bar(300, 248, 380, 232, 16), 'dark', { lift: 0.5 }); M(ng(460, 326, 11, 11, 8), 'accent');
  return p.svg(seed);
}
export function mortarTeam(seed, o = {}) {
  const { p, P, M, r } = mk(seed, LAND, { palette: 'olive', ...o });
  P(ng(520, 440, 80, 14, 12), 'metal', { lift: 0.6 }); P(bar(520, 434, 430, 150, 26), 'ink', { lift: 0.8 }); P(ng(430, 146, 22, 22, 8), 'metal', { lift: 0.8 }); P(bar(500, 340, 690, 440, 10), 'ink', { lift: 0.4 }); P(bar(500, 340, 360, 440, 10), 'ink', { lift: 0.4 });
  P([[640, 400], [740, 400], [740, 450], [640, 450]], 'camoA', { lift: 0.6 }); M(R(650, 410, 80, 8), 'ink'); for (let i = 0; i < 3; i++) P(bar(780 + i * 20, 450, 780 + i * 20, 400, 14), 'metal', { lift: 0.4 });
  // crouching loader
  P([[236, 340], [292, 340], [288, 446], [236, 446]], 'body', { lift: 0.8 }); P([[276, 340], [338, 340], [342, 446], [284, 446]], 'body', { lift: 0.9 }); P([[220, 440], [294, 440], [300, 456], [214, 456]], 'ink', { lift: 0.5 }); P([[290, 440], [360, 440], [374, 456], [284, 456]], 'ink', { lift: 0.5 });
  P([[200, 210], [280, 200], [296, 340], [220, 350]], 'body', { lift: 1 }); P([[160, 216], [210, 214], [214, 330], [170, 340]], 'camoA', { lift: 0.7 });
  P([[262, 150], [304, 146], [318, 176], [326, 190], [312, 200], [306, 226], [276, 228]], 'skin', { lift: 0.8 }); P([[248, 150], [256, 108], [296, 96], [330, 118], [326, 150], [300, 144]], 'body', { lift: 1 });
  P(bar(290, 250, 316, 330, 26), 'body', { lift: 0.8 }); P(ng(318, 338, 14, 14, 6), 'skin', { lift: 0.9 });
  return p.svg(seed);
}
export function lightUtility(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'sand', ...o }), camo = p.camoClip;
  P([[120, 360], [960, 366], [940, 384], [140, 384]], 'dark', { lift: 0.6 });
  const body = [[110, 360], [110, 250], [150, 230], [480, 230], [520, 190], [650, 186], [690, 240], [960, 254], [986, 300], [980, 360]]; P(body, 'body', { lift: 1.2 }); camo(body, ['camoA', 'camoB'], 4, 50);
  M([[528, 196], [644, 192], [676, 236], [524, 236]], 'glass'); M(bar(584, 196, 584, 236, 6), 'dark'); M(R(130, 262, 360, 6), 'dark'); M(R(700, 270, 240, 6), 'dark'); M(R(940, 278, 30, 26), 'light'); M(R(960, 316, 22, 16), 'gold');
  P([[160, 230], [160, 130], [440, 130], [470, 230]], 'camoB', { lift: 0.8 }); for (let i = 0; i < 4; i++) M(bar(200 + i * 70, 134, 200 + i * 70, 226, 4), 'dark');
  P(bar(280, 130, 260, 60, 5), 'ink', { lift: 0.3 }); P(bar(520, 190, 520, 130, 5), 'metal', { lift: 0.4 }); P(bar(520, 130, 640, 114, 9), 'ink', { lift: 0.4 }); P(ng(116, 300, 34, 34, 10), 'rubber', { lift: 0.6 }); P(bar(660, 190, 700, 150, 4), 'ink', { lift: 0.2 });
  [[260, 396], [800, 396]].forEach(([x, y]) => tyre(P, M, x, y, 50)); P(spline([[190, 344], [200, 314], [260, 304], [320, 314], [330, 344]], false, 4), 'dark', { lift: 0.4 }); P(spline([[730, 346], [740, 316], [800, 306], [860, 316], [870, 346]], false, 4), 'dark', { lift: 0.4 });
  return p.svg(seed);
}

/* ---- infantry variants ---- */
export function militia(seed, o = {}) {
  return soldier(seed, 'rifle', { palette: 'sand', pose: 'order', civ: true, ...o, extra: (P, M) => {
    P([[278, 152], [284, 116], [322, 104], [352, 124], [350, 152], [330, 146], [292, 154]], 'rust', { lift: 1 }); P(bar(340, 132, 376, 142, 9), 'rust', { lift: 0.8 }); M(R(286, 140, 62, 5), 'gold'); // soft field cap with a short peak
    P([[286, 196], [338, 192], [340, 224], [300, 232]], 'camoB', { lift: 0.8 }); // loose neck cloth
    P([[244, 200], [330, 196], [340, 336], [256, 346]], 'light', { lift: 0.5 }); M([[330, 200], [340, 336], [310, 338], [316, 206]], 'rust'); // mismatched waistcoat over the shirt
    M(R(272, 424, 40, 36), 'camoA'); M(R(366, 470, 34, 30), 'rust'); M(R(262, 520, 70, 14), 'gold'); M(R(352, 520, 70, 14), 'ink'); // patches, wrapped shins
    P(bar(246, 210, 330, 330, 10), 'ink', { lift: 0.5 }); P([[214, 284], [270, 272], [284, 332], [226, 346]], 'rust', { lift: 0.7 }); M(R(228, 292, 40, 6), 'gold'); // rope sling with a cloth satchel
  } });
}
export function paratrooper(seed, o = {}) {
  return soldier(seed, 'rifle', { palette: 'olive', ...o, extra: (P, M) => {
    P(spline([[170, 190], [250, 176], [276, 230], [272, 330], [236, 392], [176, 380], [150, 280]], true, 4), 'accent', { lift: 1 }); M(spline([[178, 214], [238, 204], [256, 250], [250, 330], [226, 366], [188, 356], [170, 290]], true, 3), 'camoB'); M(bar(180, 250, 266, 246, 5), 'light'); M(bar(184, 318, 262, 314, 5), 'light'); P(bar(276, 214, 340, 296, 10), 'rubber', { lift: 0.5 }); P(bar(264, 344, 340, 322, 10), 'rubber', { lift: 0.5 }); P(R(338, 292, 30, 56), 'accent', { lift: 0.8 }); M(R(344, 300, 18, 6), 'light'); P(ng(350, 420, 0, 0, 3), 'ink', { lift: 0 });
    P([[270, 150], [280, 116], [326, 106], [354, 130], [350, 150], [292, 156]], 'accent', { lift: 1 }); M(R(296, 134, 40, 6), 'gold');
  } });
}
export function reconTeam(seed, o = {}) {
  return soldier(seed, 'sf', { palette: 'sand', ...o, extra: (P, M) => {
    P(bar(190, 214, 150, -10, 6), 'ink', { lift: 0.3 }); P(R(160, 214, 80, 80), 'camoA', { lift: 0.7 }); M(R(170, 228, 60, 10), 'ink');
    P(bar(560, 480, 540, 330, 8), 'ink', { lift: 0.3 }); P(bar(560, 480, 620, 590, 8), 'ink', { lift: 0.3 }); P(bar(560, 480, 500, 590, 8), 'ink', { lift: 0.3 }); P(bar(520, 330, 700, 316, 36), 'dark', { lift: 0.8 }); M(ng(704, 316, 16, 18, 8), 'glass');
  } });
}
export function poweredArmour(seed, o = {}) { // FUTURE: human-shaped powered armour, articulated joints
  const { p, P, M } = mk(seed, LAND, { palette: 'ghost', ...o });
  const J = (x, y, r) => { P(ng(x, y, r, r, 8), 'metal', { lift: 0.9 }); M(ng(x, y, r * 0.4, r * 0.4, 6), 'ink'); };
  P([[256, 350], [322, 350], [316, 470], [270, 470]], 'dark', { lift: 0.7 }); P([[266, 480], [318, 480], [326, 566], [278, 570]], 'body', { lift: 0.7 }); P([[246, 566], [346, 562], [366, 600], [236, 600]], 'dark', { lift: 0.7 });
  P([[322, 350], [396, 346], [414, 456], [350, 470]], 'body', { lift: 1 }); M(bar(344, 366, 372, 456, 8), 'dark'); P([[350, 480], [414, 462], [422, 568], [364, 576]], 'dark', { lift: 0.9 }); M(R(364, 520, 50, 6), 'glass'); P([[338, 566], [454, 554], [480, 600], [326, 600]], 'dark', { lift: 0.9 });
  P(bar(396, 340, 410, 458, 7), 'metal', { lift: 0.5 }); P(bar(362, 500, 372, 560, 7), 'metal', { lift: 0.5 });
  P(R(266, 326, 140, 40), 'dark', { lift: 0.8 }); J(342, 350, 22); J(382, 468, 24);
  P([[168, 190], [250, 184], [258, 330], [182, 338]], 'metal', { lift: 0.8 }); for (let i = 0; i < 5; i++) M(bar(178, 210 + i * 24, 250, 206 + i * 24, 5), 'dark'); P(bar(196, 190, 176, 120, 11), 'ink', { lift: 0.3 }); P(bar(226, 188, 218, 130, 9), 'ink', { lift: 0.3 });
  P([[248, 200], [350, 178], [388, 214], [374, 290], [336, 322], [268, 316]], 'body', { lift: 1.2 }); M([[270, 232], [340, 214], [362, 240], [284, 262]], 'dark'); M(ng(338, 276, 11, 11, 8), 'glass'); P(R(272, 300, 100, 30), 'dark', { lift: 0.7 }); M(bar(272, 315, 372, 315, 4), 'light');
  P(R(304, 166, 52, 24), 'dark', { lift: 0.7 });
  P(spline([[292, 166], [298, 112], [338, 92], [384, 112], [392, 166], [340, 178]], true, 4), 'body', { lift: 1.15 }); M([[342, 116], [392, 122], [392, 152], [348, 148]], 'glass'); M(bar(300, 112, 376, 100, 5), 'dark');
  P(spline([[302, 178], [356, 170], [392, 196], [378, 244], [324, 244], [298, 212]], true, 4), 'dark', { lift: 1.3 }); J(372, 236, 18);
  P(bar(372, 240, 416, 306, 32), 'body', { lift: 0.9 }); M(bar(384, 256, 412, 296, 6), 'dark'); J(418, 312, 22);
  P(bar(418, 312, 476, 268, 28), 'dark', { lift: 0.9 }); P(ng(484, 262, 17, 17, 8), 'metal', { lift: 0.8 });
  P(bar(440, 298, 600, 224, 28), 'ink', { lift: 0.8 }); P(bar(560, 244, 650, 202, 13), 'metal', { lift: 0.7 }); P(R(500, 252, 60, 30), 'body', { lift: 0.8 }); M(R(510, 258, 30, 6), 'glass'); M(R(640, 192, 10, 22), 'ink');
  return p.svg(seed);
}
export function robotVehicle(seed, o = {}) { // FUTURE: small unmanned tracked vehicle
  const { p, P, M } = mk(seed, LAND, { palette: 'ghost', ...o });
  trackRun(P, M, 120, 880, 336, 400, 22, 7, 376);
  const hull = [[140, 346], [140, 290], [180, 266], [700, 266], [850, 316], [860, 346]]; P(hull, 'body', { lift: 1 }); M([[700, 270], [846, 318], [760, 322], [700, 300]], 'dark'); M(R(300, 290, 200, 8), 'glass');
  P([[360, 266], [372, 214], [420, 200], [600, 200], [640, 214], [650, 266]], 'dark', { lift: 1.1 }); P(bar(620, 232, 820, 228, 12), 'metal', { lift: 0.5 }); P(R(430, 160, 76, 40), 'body', { lift: 0.8 }); M(ng(470, 180, 12, 12, 8), 'glass'); M(ng(500, 180, 8, 8, 8), 'accent');
  for (let i = 0; i < 2; i++) P(R(520 + i * 0, 178 + i * 20, 70, 14), 'dark', { lift: 0.5 }); P(bar(300, 266, 290, 120, 6), 'ink', { lift: 0.3 }); P(ng(290, 112, 12, 12, 6), 'glass', { lift: 0.4 }); P(bar(220, 266, 240, 150, 5), 'ink', { lift: 0.3 });
  return p.svg(seed);
}
export function railgunTank(seed, o = {}) { // FUTURE: electromagnetic rails, capacitor banks
  const { p, P, M } = mk(seed, LAND, { palette: 'ghost', ...o });
  trackRun(P, M, 100, 890, 330, 400, 32, 7, 364);
  const hull = [[120, 332], [120, 270], [160, 248], [700, 248], [878, 322], [884, 332]]; P(hull, 'body', { lift: 1 }); M([[704, 252], [870, 322], [790, 326], [690, 286]], 'dark');
  for (let i = 0; i < 5; i++) P([[198 + i * 124, 298], [310 + i * 124, 298], [312 + i * 124, 346], [198 + i * 124, 346]], i % 2 ? 'body' : 'dark', { lift: 0.5 });
  P(bar(640, 190, 1012, 184, 12), 'metal', { lift: 0.7 }); P(bar(640, 218, 1012, 212, 12), 'metal', { lift: 0.7 }); for (let i = 0; i < 9; i++) { M(R(690 + i * 34, 196, 12, 16), 'glass'); M(R(690 + i * 34, 172, 10, 14), 'dark'); }
  P([[270, 248], [280, 168], [340, 134], [560, 134], [650, 170], [670, 248]], 'body', { lift: 1.3 }); M([[560, 140], [646, 172], [664, 244], [570, 244]], 'dark');
  for (let i = 0; i < 4; i++) { P(R(180 + i * 56, 190, 44, 56), 'dark', { lift: 0.7 }); M(R(188 + i * 56, 198, 28, 6), 'glass'); M(R(188 + i * 56, 216, 28, 6), 'glass'); }
  P([[380, 134], [386, 108], [440, 108], [446, 134]], 'dark', { lift: 0.7 }); M(R(390, 114, 50, 8), 'glass'); P(bar(500, 134, 500, 70, 6), 'ink', { lift: 0.3 }); M(ng(440, 320, 11, 11, 8), 'accent');
  return p.svg(seed);
}

const Ent = (id, file, fn, unit, model, notes) => ({ id, file, fn, seed: hash(id), o: {}, unit, model, notes });
export const LAND3 = [
  Ent('militia', 'infantry/militia.svg', militia, 'INFANTRY', 'Militia', 'Cap, scarf, bandolier, wooden-stock rifle, civilian colours.'),
  Ent('para', 'infantry/paratroopers.svg', paratrooper, 'AIRBORNE', 'Paratroopers', 'Soldier under a round canopy.'),
  Ent('exo', 'infantry/powered_armour_squad.svg', poweredArmour, 'SPECIAL_FORCES', 'Powered-armour squad (FUTURE)', 'Armoured exo-suit with heavy arm gun.'),
  Ent('robot', 'land/robot_combat_vehicle.svg', robotVehicle, 'MECHANISED', 'Robot combat vehicle (FUTURE)', 'Small tracked unmanned vehicle, sensor mast, gun.'),
  Ent('railgun', 'land/railgun_tank.svg', railgunTank, 'ARMOURED', 'Railgun tank (FUTURE)', 'Twin rails with coils, capacitor banks.'),
  Ent('howitzer', 'land/towed_howitzer.svg', towedHowitzer, 'ARTILLERY', 'Towed howitzer', 'Shield, long barrel, split trails, ammo.'),
  Ent('spg', 'land/self_propelled_gun.svg', selfPropelled, 'ARTILLERY', 'Self-propelled gun', 'Big turret, elevated barrel, recoil spade.'),
  Ent('mlrs', 'land/rocket_artillery.svg', rocketArtillery, 'ARTILLERY', 'Rocket artillery', 'Tracked carrier, elevated rocket pod.'),
  Ent('mortar', 'land/mortar_brigade.svg', mortarTeam, 'ARTILLERY', 'Mortar brigade', 'Mortar with bipod, baseplate, crouching loader, ammo.'),
  Ent('cp', 'land/command_post.svg', commandPost, 'SUPPORT', 'Command post', 'Shelter truck, masts, dish.'),
  Ent('radarv', 'land/radar_vehicle.svg', radarVehicle, 'SUPPORT', 'Radar vehicle', 'Raised panel array on a mast.'),
  Ent('recon', 'infantry/reconnaissance_team.svg', reconTeam, 'RECON_TEAM', 'Reconnaissance team', 'Soldier with antenna pack and spotting scope on a tripod.'),
];
