// Stage 4b: remaining aircraft, helicopters and drones. Same paper style; each model has its own geometry. Facing right.
import { R, bar, ng, spline, hash } from './paper.mjs';
import { mk, AIR } from './units.mjs';

const frame = (M, list) => list.forEach(([a, b, c, d]) => M(bar(a, b, c, d, 5), 'dark'));
const roundel = (M, x, y, s = 20) => { M(ng(x, y, s, s, 10), 'accent'); M(ng(x, y, s / 2, s / 2, 8), 'light'); };
const fan = (P, M, x, y, w, h) => { P(spline([[x, y - h / 2], [x + w * 0.2, y - h / 2 - 3], [x + w * 0.9, y - h / 2 + 3], [x + w, y], [x + w * 0.9, y + h / 2 - 3], [x + w * 0.2, y + h / 2 + 3], [x, y + h / 2]], true, 4), 'dark', { lift: 0.9 }); M(ng(x + 3, y, 6, h / 2 - 2, 8), 'ink'); M(R(x + w * 0.4, y - h / 2 + 3, 5, h - 6), 'metal'); };
const prop = (P, M, x, y, len) => { P(ng(x, y, 7, 11, 8), 'metal', { lift: 0.7 }); P(bar(x, y - len, x + 4, y + len, 9), 'ink', { lift: 0.5 }); M(bar(x + 2, y - len, x + 3, y - len + 28, 9), 'accent'); };
const blade = (P, M, hx, hy, len, side, droop) => { P(bar(hx, hy, hx + side * len * 0.55, hy + droop * 0.3, 10), 'ink', { lift: 0.6 }); P(bar(hx + side * len * 0.55, hy + droop * 0.3, hx + side * len, hy + droop, 9), 'ink', { lift: 0.6 }); M(bar(hx + side * (len - 36), hy + droop * 0.94, hx + side * len, hy + droop, 10), 'accent'); };

/* ---------- jets ---------- */
export function groundAttack(seed, o = {}) { // A-10 layout: straight wing, twin engines high at the rear, twin fins, bubble canopy, huge nose gun, bomb load
  const { p, P, M } = mk(seed, AIR, { palette: 'green', ...o }), camo = p.camoClip;
  P([[80, 330], [60, 130], [150, 112], [260, 320]], 'body', { lift: 1 }); M(R(70, 134, 40, 8), 'accent'); roundel(M, 130, 200, 14);
  P([[40, 214], [30, 190], [316, 196], [316, 238]], 'dark', { lift: 0.7 }); // tail plane
  P(spline([[160, 260], [360, 232], [470, 238], [470, 300], [360, 316], [160, 308]], true, 5), 'dark', { lift: 0.9 }); M(ng(174, 284, 12, 26, 8), 'ink'); // engine pod
  P(bar(340, 310, 330, 250, 16), 'dark', { lift: 0.6 }); P(R(396, 340, 20, 10), 'ink', { lift: 0 });
  const body = spline([[250, 318], [330, 300], [470, 284], [650, 280], [800, 296], [900, 308], [956, 322], [956, 340], [880, 360], [700, 372], [480, 368], [330, 352], [260, 340]], true, 5);
  P(body, 'body', { lift: 1.3 }); camo(body, ['camoA', 'camoB'], 5, 70);
  P([[470, 372], [920, 362], [940, 378], [480, 384]], 'dark', { lift: 0.6 }); // wing, edge on
  P(spline([[630, 284], [668, 232], [740, 220], [820, 250], [850, 296]], true, 5), 'glass', { lift: 0.9 }); frame(M, [[744, 222, 740, 284]]);
  P(bar(900, 336, 1030, 336, 22), 'metal', { lift: 0.8 }); M(bar(1010, 336, 1034, 336, 12), 'ink'); P([[880, 300], [960, 320], [900, 352]], 'dark', { lift: 0.4 });
  for (let i = 0; i < 4; i++) { const x = 500 + i * 100; P(bar(x, 384, x + 70, 384, 18), 'light', { lift: 0.5 }); P([[x + 70, 376], [x + 96, 384], [x + 70, 392]], 'ink', { lift: 0.2 }); M(R(x + 20, 376, 8, 16), 'accent'); P(bar(x + 35, 374, x + 35, 366, 8), 'dark', { lift: 0.1 }); }
  P(bar(720, 372, 722, 404, 8), 'ink', { lift: 0.2 }); P(ng(722, 410, 14, 14, 8), 'rubber', { lift: 0.5 }); M(bar(150, 262, 250, 262, 4), 'dark'); return p.svg(seed);
}
export function sixthGen(seed, o = {}) { // FUTURE: tailless diamond, long chined nose, no fin, flush canopy, belly ripple
  const { p, P, M } = mk(seed, AIR, { palette: 'ghost', ...o });
  P([[300, 372], [700, 362], [740, 380], [330, 392]], 'dark', { lift: 0.6 });
  const body = spline([[60, 326], [140, 296], [300, 280], [520, 268], [700, 262], [840, 270], [940, 292], [1012, 316], [940, 332], [820, 348], [700, 364], [520, 374], [300, 378], [140, 360], [64, 340]], true, 5);
  P(body, 'body', { lift: 1.4, k: 0.6 }); M([[140, 296], [300, 280], [520, 268], [700, 262], [700, 274], [520, 282], [300, 294], [160, 306]], 'camoB');
  for (let i = 0; i < 6; i++) M(bar(180 + i * 100, 290, 190 + i * 100, 372, 3), 'dark');
  P([[40, 316], [120, 296], [120, 350], [40, 344]], 'metal', { lift: 0.5 }); M([[40, 322], [90, 314], [90, 338], [40, 336]], 'ink');
  P(spline([[600, 268], [690, 228], [790, 232], [880, 270], [910, 290]], true, 5), 'glass', { lift: 0.8 });
  P([[610, 332], [780, 316], [800, 360], [680, 376]], 'dark', { lift: 0.8 }); M([[666, 340], [780, 326], [790, 350], [690, 364]], 'ink');
  P([[240, 290], [270, 260], [330, 256], [320, 288]], 'dark', { lift: 0.5 }); // dorsal ridge
  roundel(M, 450, 324, 22); M(bar(300, 326, 560, 322, 3), 'glass'); return p.svg(seed);
}
export function wingman(seed, o = {}) { // FUTURE: small unmanned jet, no canopy, dorsal intake, single V-tail, bay doors
  const { p, P, M } = mk(seed, AIR, { palette: 'slate', ...o });
  P([[150, 292], [124, 160], [190, 144], [300, 280]], 'body', { lift: 1 }); roundel(M, 188, 224, 13);
  P([[60, 330], [20, 350], [250, 358], [270, 336]], 'dark', { lift: 0.7 }); P([[360, 346], [640, 340], [660, 356], [380, 362]], 'dark', { lift: 0.5 });
  const body = spline([[70, 312], [160, 290], [320, 280], [520, 278], [680, 284], [820, 296], [920, 312], [980, 322], [920, 334], [800, 346], [640, 354], [440, 356], [250, 352], [130, 340], [76, 328]], true, 5);
  P(body, 'body', { lift: 1.3 }); M([[200, 294], [330, 284], [520, 282], [520, 292], [330, 296]], 'camoB');
  P(spline([[470, 280], [520, 252], [600, 248], [650, 282]], true, 5), 'dark', { lift: 0.8 }); M(R(530, 262, 50, 10), 'ink');
  P([[34, 306], [104, 296], [104, 336], [34, 328]], 'metal', { lift: 0.5 }); M([[34, 312], [78, 308], [78, 326], [34, 322]], 'ink'); M(R(340, 316, 150, 6), 'dark'); M(R(380, 300, 6, 36), 'dark'); M(R(480, 300, 6, 36), 'dark');
  P(spline([[850, 300], [980, 322], [880, 330]], true, 4), 'dark', { lift: 0.4 }); M(ng(980, 322, 5, 5, 6), 'accent'); return p.svg(seed);
}

/* ---------- bombers ---------- */
export function propBomber(seed, o = {}) { // B-29 layout: round glasshouse nose, tall fin, mid wing with four engines, gun blisters
  const { p, P, M } = mk(seed, AIR, { palette: 'grey', ...o }), camo = p.camoClip;
  P([[100, 316], [60, 100], [160, 80], [270, 296]], 'body', { lift: 1 }); roundel(M, 140, 210, 18); M(R(70, 104, 56, 10), 'accent');
  P([[30, 270], [20, 252], [330, 256], [330, 290]], 'dark', { lift: 0.7 });
  const body = spline([[40, 296], [120, 270], [300, 262], [560, 258], [820, 264], [920, 276], [980, 306], [960, 346], [880, 368], [700, 376], [420, 372], [200, 352], [90, 326]], true, 5);
  P(body, 'body', { lift: 1.3 }); camo(body, ['camoA', 'camoB'], 4, 80);
  for (let i = 0; i < 12; i++) M(ng(460 + i * 40, 300, 7, 7, 6), 'glass'); M(bar(0, 0, 0, 0, 1), 'ink');
  P(spline([[840, 272], [890, 242], [960, 252], [996, 296], [980, 332]], true, 5), 'glass', { lift: 0.9 }); for (const [a, b, c, d] of [[900, 246, 896, 330], [946, 252, 944, 334], [850, 290, 990, 292], [860, 314, 986, 316]]) M(bar(a, b, c, d, 4), 'dark');
  P(spline([[300, 256], [320, 228], [380, 224], [400, 256]], true, 4), 'glass', { lift: 0.8 }); P(ng(640, 380, 22, 12, 8), 'dark', { lift: 0.7 }); M(bar(40, 296, 40, 296, 1), 'ink');
  P([[440, 384], [800, 376], [820, 394], [460, 402]], 'dark', { lift: 0.6 });
  [[500, 420], [660, 420]].forEach(([x, y]) => { P(spline([[x, y - 22], [x + 70, y - 26], [x + 110, y], [x + 70, y + 24], [x, y + 22]], true, 4), 'dark', { lift: 0.8 }); P(R(x + 48, y + 22, 40, 4), 'metal', { lift: 0 }); prop(P, M, x + 118, y, 60); });
  [[500, 420]].forEach(() => 0);
  P(bar(680, 406, 690, 450, 10), 'ink', { lift: 0.2 }); P(ng(692, 456, 18, 18, 8), 'rubber', { lift: 0.5 }); P(bar(950, 360, 964, 392, 8), 'ink', { lift: 0.2 }); P(ng(966, 398, 10, 10, 8), 'rubber', { lift: 0.5 });
  P(ng(100, 300, 24, 10, 8), 'dark', { lift: 0.5 }); M(bar(40, 296, 70, 292, 5), 'ink'); return p.svg(seed);
}
export function jetBomber(seed, o = {}) { // B-52 layout: very long slim body, huge tall fin, high drooping wing, eight pods in pairs, tail gun
  const { p, P, M } = mk(seed, AIR, { palette: 'ghost', ...o });
  P([[140, 290], [40, 60], [160, 56], [290, 270]], 'body', { lift: 1 }); roundel(M, 134, 170, 18); M(R(60, 80, 80, 12), 'accent');
  P([[80, 290], [36, 300], [260, 310], [290, 292]], 'dark', { lift: 0.7 });
  const body = spline([[40, 296], [110, 280], [300, 272], [620, 270], [860, 274], [940, 286], [1004, 316], [940, 340], [860, 346], [620, 350], [300, 350], [120, 338], [50, 320]], true, 5);
  P(body, 'body', { lift: 1.3 }); for (let i = 0; i < 11; i++) M(ng(540 + i * 36, 300, 6, 6, 6), 'glass');
  P(spline([[860, 278], [900, 262], [950, 276], [984, 308]], true, 4), 'glass', { lift: 0.9 }); M(bar(930, 266, 936, 300, 4), 'dark');
  P([[330, 254], [940, 270], [960, 282], [350, 268]], 'dark', { lift: 0.6 });
  for (let i = 0; i < 4; i++) { const x = 360 + i * 120; P(spline([[x, 372], [x + 14, 362], [x + 100, 362], [x + 116, 372], [x + 100, 384], [x + 14, 384]], true, 4), 'metal', { lift: 0.8 }); M(ng(x + 8, 372, 5, 10, 6), 'ink'); P(bar(x + 58, 362, x + 58, 346, 12), 'dark', { lift: 0.2 }); P(spline([[x + 20, 396], [x + 60, 388], [x + 120, 392], [x + 60, 404]], true, 4), 'metal', { lift: 0.8 }); P(bar(x + 70, 388, x + 70, 376, 8), 'dark', { lift: 0.1 }); }
  P([[40, 306], [106, 296], [106, 332], [40, 326]], 'metal', { lift: 0.5 }); M(R(14, 312, 40, 6), 'ink'); M(bar(300, 312, 700, 312, 3), 'dark');
  P(bar(690, 350, 690, 410, 8), 'ink', { lift: 0.2 }); P(ng(690, 418, 16, 16, 8), 'rubber', { lift: 0.5 }); P(bar(520, 350, 520, 404, 8), 'ink', { lift: 0.2 }); P(ng(520, 412, 16, 16, 8), 'rubber', { lift: 0.5 }); return p.svg(seed);
}
export function swingBomber(seed, o = {}) { // B-1 / Tu-160 layout: long blended body, drooped nose and radome, short swept fin, engines under blended root
  const { p, P, M } = mk(seed, AIR, { palette: 'slate', ...o }), camo = p.camoClip;
  P([[260, 286], [200, 120], [300, 106], [420, 280]], 'body', { lift: 1 }); roundel(M, 290, 200, 18); M(R(220, 128, 70, 10), 'accent');
  P([[120, 322], [70, 340], [330, 350], [360, 324]], 'dark', { lift: 0.7 });
  const body = spline([[90, 310], [180, 284], [360, 270], [620, 264], [820, 270], [920, 290], [990, 318], [1020, 336], [980, 352], [900, 360], [640, 372], [360, 372], [200, 360], [100, 336]], true, 5);
  P(body, 'body', { lift: 1.3 }); camo(body, ['camoA', 'camoB'], 4, 80);
  P([[990, 322], [1030, 340], [990, 352]], 'dark', { lift: 0.5 }); M(bar(1028, 340, 1060, 342, 4), 'ink');
  P(spline([[740, 272], [790, 236], [860, 244], [910, 288]], true, 4), 'glass', { lift: 0.9 }); frame(M, [[836, 240, 830, 284]]);
  P([[380, 352], [820, 346], [840, 366], [400, 374]], 'dark', { lift: 0.6 });
  for (let i = 0; i < 2; i++) { const x = 420 + i * 190; P(spline([[x, 380], [x + 20, 360], [x + 140, 360], [x + 160, 392], [x + 140, 414], [x + 20, 414]], true, 5), 'dark', { lift: 0.9 }); M(ng(x + 6, 388, 7, 16, 6), 'ink'); M(R(x + 60, 364, 6, 46), 'metal'); }
  P([[70, 316], [128, 300], [128, 348], [70, 344]], 'metal', { lift: 0.5 }); M([[70, 322], [100, 314], [100, 340], [70, 338]], 'ink'); M(bar(300, 326, 600, 322, 3), 'dark');
  P(bar(860, 360, 870, 410, 10), 'ink', { lift: 0.2 }); P(ng(870, 418, 18, 18, 8), 'rubber', { lift: 0.5 }); P(bar(500, 372, 500, 420, 10), 'ink', { lift: 0.2 }); P(ng(500, 428, 18, 18, 8), 'rubber', { lift: 0.5 }); return p.svg(seed);
}
const wingBomber = (seed, o, pal, tail) => { // flying wing from the side: a thin lens with a cockpit bubble and a jagged trailing edge
  const { p, P, M } = mk(seed, AIR, { palette: pal, ...o });
  const body = spline([[50, 330], [140, 306], [300, 294], [560, 290], [760, 290], [860, 296], [940, 312], [1012, 330], [940, 344], [820, 356], [600, 366], [340, 368], [180, 362], [70, 346]], true, 5);
  P([[330, 366], [700, 360], [730, 378], [360, 384]], 'dark', { lift: 0.5 });
  P(body, 'body', { lift: 1.3, k: 0.6 }); M([[140, 306], [300, 294], [560, 290], [560, 302], [300, 308], [160, 318]], 'camoB'); for (let i = 0; i < 7; i++) M(bar(160 + i * 100, 300, 168 + i * 100, 364, 3), 'dark');
  P([[44, 322], [120, 310], [108, 350], [44, 344]], 'dark', { lift: 0.5 }); for (let i = 0; i < 4; i++) M(bar(46, 326 + i * 7, 100, 322 + i * 7, 3), 'ink');
  P(spline([[780, 296], [830, 258], [900, 262], [950, 304]], true, 5), 'glass', { lift: 0.9 }); frame(M, [[860, 260, 854, 302]]); M(R(840, 270, 50, 6), 'dark');
  P([[580, 362], [740, 352], [756, 376], [620, 386]], 'dark', { lift: 0.8 }); M([[620, 364], [730, 356], [738, 372], [640, 378]], 'ink'); M(ng(430, 328, 22, 22, 10), 'accent'); M(ng(430, 328, 11, 11, 8), 'light');
  if (tail) { P([[200, 296], [170, 246], [250, 232], [300, 292]], 'dark', { lift: 0.6 }); P([[500, 384], [560, 386], [540, 408]], 'dark', { lift: 0.3 }); P(spline([[370, 292], [400, 270], [470, 268], [500, 292]], true, 4), 'dark', { lift: 0.7 }); }
  return p.svg(seed);
};
export const flyingWing = (seed, o = {}) => wingBomber(seed, o, 'ghost', false);
export const futureBomber = (seed, o = {}) => wingBomber(seed, o, 'grey', true);

/* ---------- transports, tanker, AEW, SIGINT ---------- */
function airliner(seed, o, pal, c) {
  const { p, P, M } = mk(seed, AIR, { palette: pal, ...o }), camo = p.camoClip;
  const L = 60, Rr = 980, top = c.top ?? 250, bot = c.bot ?? 380, mid = (top + bot) / 2;
  if (c.tail === 'T') { P([[170, top + 20], [90, 70], [210, 54], [330, top + 20]], 'body', { lift: 1 }); roundel(M, 200, 140, 16); P([[48, 80], [40, 62], [320, 62], [320, 92]], 'dark', { lift: 0.6 }); } else { P([[170, top + 20], [100, 100], [190, 86], [330, top + 20]], 'body', { lift: 1 }); roundel(M, 200, 150, 16); P([[60, mid - 16], [40, mid - 32], [330, mid - 28], [330, mid]], 'dark', { lift: 0.6 }); }
  if (c.wing === 'high') P([[360, top + 18], [800, top + 14], [820, top + 34], [380, top + 38]], 'dark', { lift: 0.6 }); else P([[400, bot - 22], [800, bot - 34], [820, bot - 14], [430, bot - 2]], 'dark', { lift: 0.6 });
  const body = spline([[L, mid - 14], [180, top + 10], [420, top], [740, top - 2], [900, top + 12], [Rr - 20, mid - 4], [Rr, mid + 14], [Rr - 40, bot - 20], [860, bot - 4], [600, bot], [320, bot - 4], [160, bot - 20], [L + 20, mid + 20]], true, 5);
  P(body, 'body', { lift: 1.3 }); camo(body, ['camoA', 'camoB'], 4, 80);
  if (c.ramp) { P([[L, mid - 14], [L + 90, top + 12], [L + 90, bot - 10], [L + 4, bot - 36]], 'dark', { lift: 0.6 }); M(bar(L + 30, mid - 6, L + 60, bot - 20, 5), 'ink'); }
  for (let i = 0; i < (c.windows ?? 9); i++) M(ng(560 + i * 34, top + 24, 6, 6, 6), 'glass');
  P(spline([[Rr - 130, top + 10], [Rr - 90, top - 8], [Rr - 30, top + 6], [Rr - 4, mid - 6]], true, 4), 'glass', { lift: 0.9 }); frame(M, [[Rr - 60, top - 4, Rr - 62, top + 20]]);
  M(R(430, top + 60, 360, 6), 'dark'); M(R(560, top + 70, 90, 50), 'dark'); M(R(570, top + 78, 70, 36), 'ink');
  c.extra?.(P, M, { L, Rr, top, bot, mid });
  const wy = c.wing === 'high' ? top + 56 : bot + 6;
  (c.engines ?? []).forEach((x) => { if (c.prop) { P(spline([[x - 30, wy - 18], [x + 60, wy - 24], [x + 90, wy], [x + 60, wy + 24], [x - 30, wy + 20]], true, 4), 'dark', { lift: 0.8 }); prop(P, M, x + 98, wy, 56); } else fan(P, M, x, wy, 90, 44); });
  P(bar(560, bot - 4, 560, bot + 44, 10), 'ink', { lift: 0.2 }); P(ng(560, bot + 54, 22, 22, 8), 'rubber', { lift: 0.5 }); P(bar(870, bot - 6, 872, bot + 38, 8), 'ink', { lift: 0.2 }); P(ng(872, bot + 46, 14, 14, 8), 'rubber', { lift: 0.5 });
  return p.svg(seed);
}
export const tacTransport = (seed, o = {}) => airliner(seed, o, 'green', { tail: 'T', wing: 'high', ramp: true, prop: true, engines: [440, 640], windows: 4, top: 240, bot: 390 });
export const airlifter = (seed, o = {}) => airliner(seed, o, 'grey', { tail: 'T', wing: 'high', ramp: true, engines: [420, 560], windows: 0, top: 220, bot: 400, extra: (P, M, g) => { P(spline([[400, g.bot - 6], [440, g.bot + 26], [760, g.bot + 26], [800, g.bot - 6]], true, 4), 'dark', { lift: 0.7 }); } });
export const tanker = (seed, o = {}) => airliner(seed, o, 'slate', { tail: 'C', wing: 'low', engines: [470, 620], windows: 11, top: 250, bot: 380, extra: (P, M, g) => { P(bar(g.L + 50, g.mid + 30, g.L - 40, g.bot + 80, 14), 'metal', { lift: 0.8 }); P([[g.L - 52, g.bot + 74], [g.L - 14, g.bot + 66], [g.L - 22, g.bot + 94], [g.L - 60, g.bot + 98]], 'accent', { lift: 0.5 }); P(R(g.L + 40, g.mid + 22, 80, 14), 'dark', { lift: 0.6 }); P(bar(700, g.bot - 6, 700, g.bot + 50, 10), 'dark', { lift: 0.3 }); P(spline([[684, g.bot + 52], [720, g.bot + 48], [720, g.bot + 66], [684, g.bot + 68]], true, 3), 'light', { lift: 0.6 }); M(R(940, g.mid - 18, 30, 12), 'ink'); } });
export const aew = (seed, o = {}) => airliner(seed, o, 'slate', { tail: 'C', wing: 'low', engines: [470, 620], windows: 6, top: 250, bot: 380, extra: (P, M, g) => { P(bar(590, g.top + 2, 590, g.top - 52, 10), 'dark', { lift: 0.6 }); P(bar(680, g.top + 2, 680, g.top - 52, 10), 'dark', { lift: 0.6 }); P(ng(636, g.top - 78, 120, 34, 18), 'light', { lift: 1.1 }); M(ng(636, g.top - 78, 120, 34, 18), 'light'); M(R(540, g.top - 82, 192, 6), 'accent'); M(bar(560, g.top - 66, 710, g.top - 66, 3), 'dark'); M(bar(40, 0, 40, 0, 1), 'ink'); } });
export const sigint = (seed, o = {}) => airliner(seed, o, 'ghost', { tail: 'C', wing: 'low', engines: [470, 620], windows: 3, top: 250, bot: 380, extra: (P, M, g) => { P(spline([[g.Rr - 80, g.mid - 4], [g.Rr + 80, g.mid + 12], [g.Rr - 60, g.mid + 24]], true, 4), 'light', { lift: 0.8 }); M(bar(g.Rr + 60, g.mid + 12, g.Rr + 90, g.mid + 12, 4), 'ink'); P(spline([[330, g.mid + 2], [420, g.mid - 16], [640, g.mid - 16], [700, g.mid + 4], [640, g.mid + 26], [420, g.mid + 26]], true, 5), 'light', { lift: 0.8 }); P(spline([[g.L + 120, g.top + 12], [g.L + 200, g.top - 12], [g.L + 330, g.top - 12], [g.L + 380, g.top + 12]], true, 4), 'light', { lift: 0.8 }); for (let i = 0; i < 5; i++) P(bar(480 + i * 40, g.bot + 4, 486 + i * 40, g.bot + 40, 6), 'dark', { lift: 0.2 }); for (let i = 0; i < 4; i++) P(bar(200 + i * 80, g.top, 200 + i * 80, g.top - 24, 5), 'ink', { lift: 0.2 }); } });

/* ---------- rotorcraft ---------- */
export function utilityHeli(seed, o = {}) { // UH-60 layout: boxy cabin, sliding door, canted fin, high stabilator, engine hump
  const { p, P, M } = mk(seed, AIR, { palette: 'green', ...o }), camo = p.camoClip;
  P([[60, 214], [380, 238], [380, 280], [60, 244]], 'body', { lift: 1 }); P([[60, 244], [30, 130], [96, 112], [160, 236]], 'dark', { lift: 0.9 }); roundel(M, 94, 170, 11); P([[30, 224], [20, 210], [200, 222], [200, 242]], 'dark', { lift: 0.6 });
  P(bar(520, 160, 520, 98, 18), 'dark', { lift: 0.7 }); P(R(488, 80, 64, 24), 'metal', { lift: 0.9 }); blade(P, M, 500, 94, 440, -1, 18); blade(P, M, 540, 94, 440, 1, 22);
  const body = spline([[360, 240], [420, 188], [540, 172], [700, 176], [800, 200], [900, 250], [960, 290], [960, 340], [880, 370], [700, 384], [480, 384], [380, 350], [350, 290]], true, 5);
  P(spline([[430, 178], [470, 132], [560, 124], [640, 148], [660, 180]], true, 5), 'dark', { lift: 0.9 }); for (let i = 0; i < 4; i++) M(bar(480 + i * 34, 134, 484 + i * 34, 170, 4), 'ink');
  P(body, 'body', { lift: 1.3 }); camo(body, ['camoA', 'camoB'], 4, 70);
  P(spline([[760, 210], [810, 180], [880, 214], [930, 270], [900, 290], [800, 280]], true, 4), 'glass', { lift: 0.9 }); frame(M, [[830, 190, 840, 280]]);
  M(R(520, 214, 150, 100), 'dark'); M(R(528, 222, 134, 84), 'body'); M(bar(594, 222, 594, 306, 4), 'dark'); M(R(420, 220, 70, 40), 'glass'); M(R(690, 300, 160, 6), 'dark');
  P(bar(500, 384, 480, 410, 8), 'ink', { lift: 0.2 }); P(ng(480, 420, 15, 15, 8), 'rubber', { lift: 0.5 }); P(bar(870, 372, 880, 408, 8), 'ink', { lift: 0.2 }); P(ng(880, 418, 15, 15, 8), 'rubber', { lift: 0.5 }); P(bar(300, 280, 270, 408, 7), 'ink', { lift: 0.2 }); P(ng(268, 418, 12, 12, 8), 'rubber', { lift: 0.5 });
  P(bar(600, 372, 800, 372, 10), 'dark', { lift: 0.4 }); return p.svg(seed);
}
export function tandemHeli(seed, o = {}) { // CH-47 layout: long slab body, two rotors on fore and aft pylons, rear ramp, sponsons
  const { p, P, M } = mk(seed, AIR, { palette: 'sand', ...o }), camo = p.camoClip;
  P(bar(160, 200, 160, 110, 26), 'dark', { lift: 0.7 }); P(R(124, 86, 76, 24), 'metal', { lift: 0.9 }); blade(P, M, 140, 98, 220, -1, 12); blade(P, M, 190, 98, 380, 1, 14);
  P(bar(800, 220, 800, 112, 22), 'dark', { lift: 0.7 }); P(R(766, 88, 70, 24), 'metal', { lift: 0.9 }); blade(P, M, 780, 100, 380, -1, 14); blade(P, M, 830, 100, 220, 1, 12);
  const body = spline([[60, 230], [140, 208], [300, 204], [700, 204], [860, 214], [920, 240], [980, 282], [990, 330], [960, 372], [900, 386], [600, 392], [300, 392], [140, 388], [70, 330]], true, 5);
  P([[60, 240], [20, 230], [30, 380], [70, 392]], 'dark', { lift: 0.7 }); P([[20, 232], [60, 220], [60, 280], [24, 286]], 'dark', { lift: 0.5 });
  P(body, 'body', { lift: 1.3 }); camo(body, ['camoA', 'camoB'], 5, 80);
  P(spline([[880, 232], [930, 244], [976, 290], [950, 312], [880, 300]], true, 4), 'glass', { lift: 0.9 }); frame(M, [[930, 248, 924, 304]]);
  for (let i = 0; i < 7; i++) M(ng(300 + i * 70, 262, 8, 8, 6), 'glass'); M(R(280, 290, 560, 6), 'dark'); M(R(120, 220, 10, 160), 'dark');
  P(spline([[330, 380], [380, 352], [640, 352], [700, 386], [640, 410], [380, 410]], true, 4), 'dark', { lift: 0.8 }); M(R(480, 358, 8, 48), 'accent');
  P(bar(850, 386, 860, 418, 8), 'ink', { lift: 0.2 }); P(ng(860, 426, 18, 18, 8), 'rubber', { lift: 0.5 }); P(bar(180, 388, 184, 424, 8), 'ink', { lift: 0.2 }); P(ng(184, 432, 16, 16, 8), 'rubber', { lift: 0.5 }); P(bar(700, 392, 704, 424, 8), 'ink', { lift: 0.2 }); P(ng(704, 432, 16, 16, 8), 'rubber', { lift: 0.5 });
  roundel(M, 560, 260, 14); return p.svg(seed);
}
export function tiltrotor(seed, o = {}) { // V-22 layout shown in hover mode: nacelle tipped up, rotor flat, big twin fins, ramp
  const { p, P, M } = mk(seed, AIR, { palette: 'grey', ...o }), camo = p.camoClip;
  P([[170, 270], [110, 120], [200, 100], [300, 256]], 'body', { lift: 1 }); roundel(M, 196, 190, 14); P([[40, 160], [30, 144], [320, 156], [320, 190]], 'dark', { lift: 0.6 });
  const body = spline([[60, 290], [140, 262], [320, 250], [640, 250], [820, 262], [920, 292], [990, 322], [980, 352], [900, 372], [640, 384], [320, 384], [140, 362], [70, 330]], true, 5);
  P(body, 'body', { lift: 1.3 }); camo(body, ['camoA', 'camoB'], 4, 70);
  P([[60, 290], [30, 340], [70, 378], [150, 372]], 'dark', { lift: 0.6 }); M(bar(40, 340, 140, 370, 5), 'ink');
  for (let i = 0; i < 3; i++) M(ng(440 + i * 70, 296, 9, 9, 6), 'glass'); M(R(400, 316, 260, 6), 'dark');
  P(spline([[820, 264], [880, 240], [960, 270], [990, 310]], true, 5), 'glass', { lift: 0.9 }); frame(M, [[912, 248, 906, 296]]);
  P([[500, 260], [720, 252], [736, 276], [520, 282]], 'dark', { lift: 0.8 }); // wing
  P(R(570, 180, 56, 84), 'dark', { lift: 0.9 }); P(R(580, 148, 36, 40), 'metal', { lift: 0.9 }); M(ng(598, 190, 12, 8, 8), 'ink');
  blade(P, M, 598, 138, 300, -1, 10); blade(P, M, 598, 138, 300, 1, 12); P(ng(598, 142, 26, 18, 8), 'metal', { lift: 0.9 });
  P(bar(560, 384, 564, 424, 8), 'ink', { lift: 0.2 }); P(ng(564, 432, 15, 15, 8), 'rubber', { lift: 0.5 }); P(bar(900, 366, 906, 414, 8), 'ink', { lift: 0.2 }); P(ng(906, 422, 14, 14, 8), 'rubber', { lift: 0.5 }); return p.svg(seed);
}

/* ---------- drones ---------- */
export function quadcopter(seed, o = {}) {
  const { p, P, M } = mk(seed, AIR, { palette: 'grey', ...o });
  for (const [x, back] of [[250, 1], [750, 0]]) { P(bar(500, 280, x, 250, 16), 'dark', { lift: 0.7 }); P(R(x - 20, 230, 40, 30), 'metal', { lift: 0.8 }); P(bar(x - 130, 224, x + 130, 224, 8), 'ink', { lift: 0.4 }); M(bar(x + 80, 224, x + 130, 224, 8), 'accent'); P(bar(x, 260, x - 20, 330, 8), 'ink', { lift: 0.2 }); }
  P(bar(450, 330, 380, 370, 8), 'ink', { lift: 0.2 }); P(bar(550, 330, 620, 370, 8), 'ink', { lift: 0.2 }); P(bar(340, 372, 420, 372, 10), 'dark', { lift: 0.4 }); P(bar(580, 372, 660, 372, 10), 'dark', { lift: 0.4 });
  const body = spline([[400, 292], [440, 244], [560, 244], [610, 292], [580, 336], [420, 336]], true, 5); P(body, 'body', { lift: 1.3 }); M(R(430, 262, 140, 8), 'dark'); M(ng(500, 310, 10, 10, 6), 'accent');
  P(spline([[470, 340], [530, 340], [546, 372], [510, 396], [470, 380]], true, 4), 'dark', { lift: 0.8 }); M(ng(522, 372, 10, 10, 6), 'glass'); P(bar(500, 244, 500, 214, 4), 'ink', { lift: 0.2 }); return p.svg(seed);
}
export function armedDrone(seed, o = {}) { // MQ-9 layout: bulbous nose, long thin straight wing edge-on, inverted V-tail, pusher prop, missiles
  const { p, P, M } = mk(seed, AIR, { palette: 'slate', ...o });
  P([[110, 292], [60, 380], [90, 396], [200, 306]], 'dark', { lift: 0.8 }); P([[110, 292], [70, 190], [100, 180], [200, 284]], 'dark', { lift: 0.8 }); roundel(M, 130, 250, 10);
  const body = spline([[90, 296], [200, 284], [420, 272], [640, 262], [780, 262], [880, 276], [950, 304], [950, 340], [880, 360], [720, 360], [420, 346], [200, 328], [110, 316]], true, 5);
  P([[520, 336], [900, 326], [920, 340], [540, 350]], 'dark', { lift: 0.6 });
  P(body, 'body', { lift: 1.3 }); M(bar(560, 276, 560, 350, 4), 'dark'); P(spline([[800, 266], [840, 236], [900, 252], [930, 300]], true, 4), 'glass', { lift: 0.9 });
  P(ng(950, 328, 26, 28, 10), 'dark', { lift: 0.9 }); M(ng(956, 332, 12, 12, 8), 'glass'); P(bar(120, 306, 40, 306, 8), 'metal', { lift: 0.5 }); P(bar(40, 252, 44, 360, 10), 'ink', { lift: 0.5 }); M(bar(41, 252, 41, 276, 10), 'accent'); P(bar(110, 306, 110, 306, 2), 'ink');
  for (let i = 0; i < 2; i++) { const x = 600 + i * 120; P(bar(x, 360, x + 100, 360, 12), 'light', { lift: 0.4 }); P([[x + 100, 354], [x + 124, 360], [x + 100, 366]], 'ink', { lift: 0.2 }); M(R(x + 26, 354, 6, 12), 'accent'); }
  P(bar(840, 360, 850, 394, 7), 'ink', { lift: 0.2 }); P(ng(850, 402, 12, 12, 8), 'rubber', { lift: 0.5 }); P(bar(360, 346, 360, 392, 7), 'ink', { lift: 0.2 }); P(ng(360, 400, 12, 12, 8), 'rubber', { lift: 0.5 }); return p.svg(seed);
}
export function oneWayDrone(seed, o = {}) { // Shahed layout in side view: slim body, bulbous warhead nose, rear engine, twin tail fins, launch rail stub
  const { p, P, M } = mk(seed, AIR, { palette: 'sand', ...o });
  P([[150, 320], [80, 190], [150, 184], [280, 308]], 'dark', { lift: 0.8 }); P([[150, 332], [80, 440], [150, 444], [280, 346]], 'dark', { lift: 0.8 }); M(R(90, 200, 40, 8), 'accent');
  P([[390, 352], [740, 344], [756, 360], [410, 366]], 'dark', { lift: 0.5 }); P([[420, 296], [760, 286], [776, 300], [440, 312]], 'dark', { lift: 0.5 });
  const body = spline([[60, 322], [160, 306], [420, 296], [700, 292], [860, 298], [950, 316], [1000, 332], [950, 348], [860, 358], [700, 362], [420, 358], [160, 346], [64, 336]], true, 5);
  P(body, 'body', { lift: 1.3 }); M(R(850, 300, 8, 58), 'dark'); M([[860, 304], [950, 318], [996, 332], [950, 346], [860, 354]], 'camoB'); M(R(170, 316, 120, 8), 'dark'); M(ng(520, 326, 12, 12, 8), 'accent');
  P(ng(46, 330, 22, 30, 8), 'dark', { lift: 0.8 }); P(bar(30, 330, 30, 330, 2), 'ink'); P(bar(26, 306, 28, 356, 7), 'ink', { lift: 0.4 }); return p.svg(seed);
}
export function droneSwarm(seed, o = {}) { // FUTURE: cluster of small drones at different heights
  const { p, P, M, r } = mk(seed, AIR, { palette: 'ghost', ...o });
  const spots = [[160, 250, 0.9], [340, 190, 1.1], [520, 270, 1], [700, 200, 0.8], [870, 280, 1], [260, 350, 0.8], [450, 380, 1], [640, 360, 0.9], [800, 400, 0.8]];
  spots.forEach(([x, y, s]) => { P(bar(x - 40 * s, y - 14 * s, x + 40 * s, y - 14 * s, 6), 'ink', { lift: 0.4 }); P(bar(x, y - 14 * s, x, y, 6), 'dark', { lift: 0.3 }); const b = spline([[x - 30 * s, y + 8 * s], [x - 16 * s, y - 6 * s], [x + 16 * s, y - 6 * s], [x + 32 * s, y + 8 * s], [x + 16 * s, y + 22 * s], [x - 16 * s, y + 22 * s]], true, 4); P(b, 'body', { lift: 1 }); M(ng(x + 10 * s, y + 8 * s, 6 * s, 6 * s, 6), 'glass'); M(R(x - 14 * s, y + 2 * s, 14 * s, 3), 'accent'); P(bar(x - 22 * s, y + 24 * s, x - 30 * s, y + 38 * s, 4), 'ink', { lift: 0.1 }); P(bar(x + 22 * s, y + 24 * s, x + 30 * s, y + 38 * s, 4), 'ink', { lift: 0.1 }); });
  return p.svg(seed);
}

const Ent = (id, file, fn, unit, model, notes, o = {}) => ({ id, file, fn, seed: hash(id), o, unit, model, notes });
export const AIR3 = [
  Ent('gatk', 'air/ground_attack_jet.svg', groundAttack, 'STRIKE', 'Ground attack jet', 'Straight wing, twin engines high at the rear, twin fins, nose gun, bombs.'),
  Ent('g6', 'air/sixth_generation_fighter.svg', sixthGen, 'FIGHTER', 'Sixth-generation fighter (FUTURE)', 'Tailless diamond, chined nose, no fin.'),
  Ent('lwm', 'air/loyal_wingman.svg', wingman, 'FIGHTER', 'Loyal wingman (FUTURE)', 'Small unmanned jet, no canopy, V-tail, dorsal intake.'),
  Ent('bprop', 'air/propeller_heavy_bomber.svg', propBomber, 'BOMBER', 'Propeller heavy bomber', 'Glasshouse nose, four propeller engines, tall fin.'),
  Ent('bjet', 'air/jet_strategic_bomber.svg', jetBomber, 'BOMBER', 'Jet strategic bomber', 'Long slim body, huge fin, eight pods in pairs.'),
  Ent('bswing', 'air/swing_wing_bomber.svg', swingBomber, 'BOMBER', 'Swing-wing bomber', 'Drooped nose, swept fin, engines under the blended root.'),
  Ent('bfw', 'air/stealth_flying_wing.svg', flyingWing, 'BOMBER', 'Stealth flying wing', 'Thin lens body, cockpit bubble, serrated trailing edge.'),
  Ent('bfut', 'air/future_stealth_bomber.svg', futureBomber, 'BOMBER', 'Future stealth bomber (FUTURE)', 'Flying wing with raised spine and small fins.'),
  Ent('ttac', 'air/tactical_transport.svg', tacTransport, 'TRANSPORT', 'Tactical transport', 'High wing, four propellers, rear ramp, T-tail.'),
  Ent('tstrat', 'air/strategic_airlifter.svg', airlifter, 'TRANSPORT', 'Strategic airlifter', 'Very deep body, four turbofans, T-tail, belly fairings.'),
  Ent('huh', 'air/utility_helicopter.svg', utilityHeli, 'TRANSPORT', 'Utility helicopter', 'Boxy cabin, sliding door, canted fin.'),
  Ent('hch', 'air/heavy_tandem_helicopter.svg', tandemHeli, 'TRANSPORT', 'Heavy tandem helicopter', 'Two rotors fore and aft, rear ramp, sponsons.'),
  Ent('ttilt', 'air/tiltrotor.svg', tiltrotor, 'TRANSPORT', 'Tiltrotor', 'Nacelle tipped up, flat rotor, twin fins.'),
  Ent('tank', 'air/refuelling_tanker.svg', tanker, 'TANKER', 'Refuelling tanker', 'Airliner body, rear boom, wing pod.'),
  Ent('aew', 'air/airborne_early_warning.svg', aew, 'AEW', 'Airborne early warning', 'Airliner body with a rotating radar dome on pylons.'),
  Ent('sig', 'air/sigint_aircraft.svg', sigint, 'SIGINT_AIRCRAFT', 'Signals-intelligence aircraft', 'Airliner body with cheek and canoe fairings, antennas, long nose probe.'),
  Ent('dq', 'air/quadcopter.svg', quadcopter, 'DRONE_ISR', 'Quadcopter', 'Body with arm rotors, gimbal camera.'),
  Ent('darm', 'air/armed_surveillance_drone.svg', armedDrone, 'DRONE_STRIKE', 'Armed surveillance drone', 'Bulbous nose, long wing, inverted V-tail, pusher prop, missiles.'),
  Ent('d1w', 'air/one_way_attack_drone.svg', oneWayDrone, 'DRONE_STRIKE', 'One-way attack drone', 'Slim body, warhead nose, rear engine, twin fins.'),
  Ent('dsw', 'air/drone_swarm.svg', droneSwarm, 'DRONE_STRIKE', 'Drone swarm (FUTURE)', 'Cluster of small quadcopters.'),
];
