// Aircraft, TRUE side profile (owner rule): wings and tailplanes are edge-on slabs; each type has one strong silhouette cue.
import { bar, ng, R, spline, hash } from './paper.mjs';
import { mk, AIR } from './units.mjs';

const CY = 300;
const slab = (xr, y, rc, sw, tc, th) => [[xr, y], [xr - sw, y + th], [xr - sw - tc, y + th], [xr - rc, y]]; // thin edge-on swept wing
const roundel = (M, x, y, s = 16) => { M(ng(x, y, s, s, 10), 'accent'); M(ng(x, y, s / 2, s / 2, 8), 'light'); };

function plane(seed, o, S) {
  const { p, P, M } = mk(seed, AIR, { palette: S.pal, ...o });
  const sy = S.sy || 1; const Pr = (pts, t, op) => P(pts.map(([x, y]) => [x, y * sy + CY]), t, op), Mr = (pts, t) => M(pts.map(([x, y]) => [x, y * sy + CY]), t);
  S.back?.(Pr, Mr, p); // parts behind the fuselage (far fin, far engines)
  if (S.fin) Pr(S.fin, 'body', { lift: 1 });
  (S.tails || []).forEach((t) => Pr(slab(t.xr, t.y, t.rc, t.sw, t.tc, t.th), 'dark', { lift: 0.8 }));
  const top = S.fus.map(([x, t]) => [x, CY + t * sy]), bot = S.fus.map(([x, , b]) => [x, CY + b * sy]).reverse();
  const fus = spline([...top, ...bot], true, 5);
  P(fus, 'body', { lift: 1.3, k: 0.58 }); if (S.camo !== false) p.camoClip(fus, ['camoA', 'camoB'], 4, 80);
  (S.wings || []).forEach((w) => { const pts = slab(w.xr, w.y, w.rc, w.sw, w.tc, w.th); Pr(pts, 'dark', { lift: 1 }); Mr([pts[0], pts[1], [pts[1][0], pts[1][1] + 4], [pts[0][0], pts[0][1] + 4]], 'light'); });
  (S.canopy || []).forEach((c) => { Pr(c.pts, 'glass', { lift: 0.9 }); (c.bars || []).forEach(([a, b, d, e]) => Mr(bar(a, b, d, e, 5), 'dark')); });
  S.front?.(Pr, Mr, p);
  if (S.mark) { const [x, y, s] = S.mark; roundel(M, x, CY + y, s ?? 16); }
  return p.svg(seed);
}
const nozzle = (Pr, Mr, x, y, w, h) => { Pr(R(x, y - h / 2, w, h), 'metal', { lift: 0.6 }); Mr(R(x, y - h / 2 + h * 0.2, w * 0.5, h * 0.6), 'ink'); };
const missile = (Pr, Mr, x, y, len) => { Pr(bar(x, y, x + len, y, 12), 'light', { lift: 0.4 }); Pr([[x + len, y - 6], [x + len + 24, y], [x + len, y + 6]], 'ink', { lift: 0.2 }); Mr(R(x + len * 0.3, y - 6, 6, 12), 'accent'); };

/* Multirole: canard-delta. Cues: small canard, big clipped fin, side intake, centreline tank, wing-tip missiles */
const multirole = (seed, o) => plane(seed, o, { pal: 'grey', sy: 1.4, mark: [440, 4, 15],
  fus: [[40, -14, 14], [110, -24, 24], [260, -32, 32], [480, -34, 36], [660, -28, 32], [820, -18, 22], [940, -7, 9], [1018, 0, 3]],
  fin: [[130, -16], [96, -108], [180, -113], [270, -24]], tails: [{ xr: 800, y: -4, rc: 90, sw: 50, tc: 34, th: 8 }],
  wings: [{ xr: 640, y: 20, rc: 400, sw: 290, tc: 60, th: 22 }],
  canopy: [{ pts: [[640, -30], [700, -62], [790, -56], [850, -24]], bars: [[740, -58, 734, -28]] }],
  front: (Pr, Mr) => { nozzle(Pr, Mr, 24, 0, 34, 28); Pr([[560, 6], [660, 2], [676, 30], [580, 40]], 'dark', { lift: 0.8 }); Mr([[590, 12], [654, 8], [664, 26], [598, 34]], 'ink'); Pr(bar(460, 56, 570, 56, 18), 'light', { lift: 0.7 }); Pr(bar(512, 38, 512, 48, 8), 'dark', { lift: 0.2 }); Mr(R(500, 48, 6, 16), 'accent'); Mr(R(240, 30, 160, 5), 'dark'); } });

/* Stealth: sharp nose, twin canted fins (two staggered fins read as a wide fin), chine line, internal bay, no stores */
const stealthFighter = (seed, o) => plane(seed, o, { pal: 'ghost', sy: 1.4, mark: [470, 4, 15], camo: false,
  fus: [[30, -12, 12], [110, -26, 26], [260, -34, 40], [520, -34, 44], [720, -28, 38], [870, -16, 22], [960, -6, 8], [1034, 0, 3]],
  back: (Pr) => Pr([[260, -24], [226, -78], [306, -84], [398, -26]], 'dark', { lift: 0.8 }),
  fin: [[170, -20], [136, -80], [212, -86], [310, -24]], tails: [{ xr: 250, y: 12, rc: 160, sw: 110, tc: 40, th: 12 }],
  wings: [{ xr: 680, y: 22, rc: 420, sw: 260, tc: 70, th: 18 }],
  canopy: [{ pts: [[630, -30], [700, -62], [800, -58], [900, -16]], bars: [[760, -60, 756, -26]] }],
  front: (Pr, Mr) => { nozzle(Pr, Mr, 14, 0, 30, 28); Pr([[690, 8], [800, 0], [830, 36], [740, 46]], 'dark', { lift: 0.9 }); Mr([[730, 14], [790, 8], [804, 28], [750, 38]], 'ink'); Mr(bar(130, 0, 900, -4, 3), 'dark'); Mr(R(340, 14, 180, 14), 'dark'); } });

/* Ground attack: A-10 layout. Cues: engines perched high at the rear, straight wing, nose cannon, bubble canopy, bomb load */
const groundAttack = (seed, o) => plane(seed, o, { pal: 'green', sy: 1.2, mark: [560, 4, 14],
  fus: [[230, -8, 8], [320, -22, 22], [480, -30, 32], [660, -34, 36], [800, -30, 34], [900, -16, 26], [960, 0, 18], [1000, 8, 14]],
  back: (Pr) => { Pr([[330, -64], [560, -64], [590, -18], [330, -18]], 'dark', { lift: 0.8 }); Pr(spline([[300, -82], [350, -92], [540, -90], [570, -70], [540, -50], [350, -48], [300, -56]], true, 5), 'dark', { lift: 0.7 }); },
  fin: [[236, -10], [220, -125], [310, -125], [350, -18]], tails: [{ xr: 330, y: -10, rc: 150, sw: 10, tc: 130, th: 8 }],
  wings: [{ xr: 800, y: 18, rc: 280, sw: 24, tc: 220, th: 18 }],
  canopy: [{ pts: [[740, -30], [790, -68], [880, -60], [920, -18]], bars: [[830, -64, 826, -26]] }],
  front: (Pr, Mr) => { Pr(spline([[330, -70], [360, -84], [540, -86], [580, -68], [540, -46], [360, -44], [330, -56]], true, 5), 'body', { lift: 1 }); Mr(ng(582, -66, 8, 18, 8), 'ink'); Mr(R(380, -74, 150, 6), 'light'); Pr(bar(420, -46, 424, -22, 14), 'dark', { lift: 0.3 }); Pr(bar(950, 10, 1060, 12, 18), 'metal', { lift: 0.8 }); Mr(R(1040, 4, 22, 14), 'ink'); Pr(spline([[630, 44], [670, 36], [770, 36], [790, 52], [760, 66], [660, 66]], true, 4), 'dark', { lift: 0.8 }); for (let i = 0; i < 3; i++) { Pr(bar(410 + i * 80, 60, 480 + i * 80, 60, 16), 'light', { lift: 0.5 }); Pr([[480 + i * 80, 53], [504 + i * 80, 60], [480 + i * 80, 67]], 'ink', { lift: 0.2 }); Mr(R(430 + i * 80, 52, 7, 16), 'accent'); Pr(bar(445 + i * 80, 38, 445 + i * 80, 52, 8), 'dark', { lift: 0.1 }); } } });

/* Sixth generation: tailless, tall chined body, no fin at all */
const sixthGen = (seed, o) => plane(seed, o, { pal: 'ghost', sy: 1.4, mark: [520, 4, 16], camo: false,
  fus: [[30, -10, 10], [130, -24, 26], [320, -32, 40], [560, -34, 46], [780, -26, 38], [900, -14, 22], [980, -5, 9], [1036, 0, 3]],
  wings: [{ xr: 720, y: 24, rc: 540, sw: 360, tc: 70, th: 16 }],
  canopy: [{ pts: [[690, -28], [760, -58], [850, -50], [940, -8]], bars: [[800, -54, 796, -24]] }],
  front: (Pr, Mr) => { nozzle(Pr, Mr, 16, 0, 26, 20); Pr([[640, 12], [790, 4], [820, 46], [700, 58]], 'dark', { lift: 0.9 }); Mr([[690, 20], [780, 14], [796, 38], [718, 48]], 'ink'); Mr(bar(120, -8, 700, -14, 3), 'light'); for (let i = 0; i < 5; i++) Mr(bar(230 + i * 90, -24, 240 + i * 90, 38, 3), 'dark'); } });

/* Loyal wingman: small unmanned, no canopy, dorsal intake, single swept fin */
const wingman = (seed, o) => plane(seed, o, { pal: 'slate', sy: 1.3, mark: [440, 4, 13], camo: false,
  fus: [[40, -10, 10], [140, -18, 20], [360, -22, 26], [620, -20, 26], [820, -12, 16], [940, -4, 8], [1000, 0, 3]],
  fin: [[130, -12], [88, -80], [150, -82], [226, -17]], tails: [{ xr: 230, y: 4, rc: 110, sw: 70, tc: 30, th: 8 }],
  wings: [{ xr: 610, y: 16, rc: 360, sw: 260, tc: 50, th: 14 }],
  front: (Pr, Mr) => { Pr(spline([[500, -20], [540, -30], [610, -30], [650, -20]], true, 5), 'dark', { lift: 0.6 }); Mr(R(540, -24, 60, 5), 'ink'); nozzle(Pr, Mr, 24, 0, 24, 16); Mr(R(300, 8, 200, 5), 'dark'); } });

/* Jet strategic bomber (B-52 layout): very long slim body, huge fin, high drooped wing with four podded engines hanging in a row */
const jetBomber = (seed, o) => plane(seed, o, { pal: 'ghost', sy: 1.2, mark: [560, 2, 16],
  fus: [[30, -10, 10], [120, -20, 18], [320, -26, 26], [620, -28, 30], [840, -26, 30], [940, -20, 26], [1000, -8, 14], [1030, 0, 6]],
  fin: [[130, -15], [64, -178], [170, -182], [290, -23]], tails: [{ xr: 280, y: -4, rc: 130, sw: 80, tc: 50, th: 10 }],
  wings: [{ xr: 700, y: -8, rc: 240, sw: 400, tc: 100, th: 40 }],
  canopy: [{ pts: [[830, -22], [880, -46], [950, -34], [985, -12]], bars: [[916, -42, 912, -18]] }],
  front: (Pr, Mr) => { for (let i = 0; i < 4; i++) { const x = 300 + i * 150, y = 52 + (3 - i) * 4; Pr(spline([[x - 10, y - 12], [x + 40, y - 15], [x + 80, y - 9], [x + 92, y + 2], [x + 40, y + 14], [x - 10, y + 10]], true, 4), 'metal', { lift: 0.8 }); Mr(ng(x + 90, y, 5, 10, 6), 'ink'); Pr(bar(x + 36, y - 14, x + 40, y - 30, 9), 'dark', { lift: 0.2 }); } for (let i = 0; i < 11; i++) Mr(ng(520 + i * 34, -14, 5, 5, 6), 'glass'); nozzle(Pr, Mr, 20, 0, 20, 16); Mr(R(60, -4, 40, 5), 'ink'); } });

/* Flying wing: from the side a thin shark-like wedge: bubble cockpit, ridged back, sawtooth trailing edge, gear legs down */
const flyingWing = (seed, o) => plane(seed, o, { pal: 'ghost', mark: [560, 6, 18], camo: false,
  fus: [[150, 4, 6], [240, -8, 12], [360, -26, 24], [540, -38, 32], [700, -38, 34], [830, -30, 28], [930, -14, 18], [1010, 0, 6]],
  front: (Pr, Mr) => { Pr(spline([[150, 6], [190, -6], [200, 12], [240, -2], [250, 16], [300, 4], [310, 22], [200, 22]], true, 3), 'dark', { lift: 0.6 }); Pr(spline([[780, -36], [830, -64], [900, -54], [950, -18]], true, 5), 'glass', { lift: 0.9 }); Mr(bar(860, -60, 856, -32, 4), 'dark'); Mr(R(560, -30, 90, 6), 'dark'); Mr(R(430, -30, 90, 6), 'dark'); Mr(bar(250, -4, 740, -8, 3), 'dark'); for (let i = 0; i < 3; i++) Mr(bar(300 + i * 130, -30, 310 + i * 130, 22, 3), 'dark'); Pr(bar(700, 30, 704, 78, 8), 'ink', { lift: 0.2 }); Pr(ng(704, 84, 15, 15, 8), 'rubber', { lift: 0.5 }); Pr(bar(450, 30, 450, 76, 8), 'ink', { lift: 0.2 }); Pr(ng(450, 82, 15, 15, 8), 'rubber', { lift: 0.5 }); } });

/* Strategic airlifter (C-17 layout): fat deep body, T-tail on tall fin, high swept wing with four engines on pylons, belly sponsons, upswept rear ramp */
const airlifter = (seed, o) => plane(seed, o, { pal: 'grey', mark: [560, 4, 16],
  fus: [[60, 6, 30], [150, -44, 56], [330, -64, 72], [680, -66, 74], [860, -60, 72], [960, -44, 62], [1020, -14, 42], [1038, 8, 30]],
  fin: [[160, -48], [110, -250], [250, -256], [360, -60]], tails: [{ xr: 330, y: -250, rc: 280, sw: 70, tc: 100, th: 12 }],
  wings: [{ xr: 770, y: -58, rc: 340, sw: 330, tc: 110, th: 28 }],
  canopy: [{ pts: [[960, -44], [1010, -34], [1034, -4], [982, 2]], bars: [[996, -40, 990, 0]] }],
  back: (Pr, Mr) => { [[560, -22], [440, -30]].forEach(([x, y]) => { Pr(spline([[x, y - 22], [x + 90, y - 24], [x + 116, y], [x + 90, y + 24], [x, y + 22]], true, 4), 'dark', { lift: 0.7 }); }); },
  front: (Pr, Mr) => { [[640, 4], [500, -2]].forEach(([x, y]) => { Pr(bar(x + 50, y - 40, x + 50, y - 20, 12), 'dark', { lift: 0.2 }); Pr(spline([[x, y - 22], [x + 90, y - 24], [x + 116, y], [x + 90, y + 24], [x, y + 22]], true, 4), 'dark', { lift: 0.9 }); Mr(ng(x + 114, y, 5, 18, 8), 'ink'); }); Pr(spline([[350, 62], [400, 90], [720, 92], [780, 62]], true, 4), 'dark', { lift: 0.7 }); Pr(spline([[60, 6], [180, -48], [180, 60], [76, 36]], true, 4), 'dark', { lift: 0.5 }); Mr(bar(80, 10, 170, 40, 5), 'ink'); for (let i = 0; i < 3; i++) Mr(ng(840 + i * 34, -34, 6, 6, 6), 'glass'); Mr(R(300, 12, 400, 6), 'dark'); Pr(ng(450, 112, 14, 14, 8), 'rubber', { lift: 0.5 }); Pr(ng(600, 112, 14, 14, 8), 'rubber', { lift: 0.5 }); } });

/* One-way attack drone (Shahed layout): thick teardrop body, big warhead nose, rear pusher prop, wing-tip fins showing as two tall fins */
const oneWay = (seed, o) => plane(seed, o, { pal: 'sand', mark: [620, 0, 10], camo: false,
  fus: [[130, -12, 12], [250, -22, 22], [470, -28, 28], [700, -28, 28], [850, -24, 24], [940, -14, 16], [1000, 0, 8]],
  fin: [[170, -14], [90, -130], [210, -132], [310, -22]], back: (Pr) => Pr([[170, 14], [90, 124], [210, 126], [310, 22]], 'dark', { lift: 0.8 }),
  wings: [{ xr: 760, y: 2, rc: 560, sw: 500, tc: 50, th: 26 }],
  front: (Pr, Mr) => { Pr(ng(118, 0, 18, 26, 8), 'dark', { lift: 0.8 }); Pr(bar(100, -64, 104, 64, 9), 'ink', { lift: 0.4 }); Mr(R(860, -26, 8, 52), 'dark'); Mr([[870, -24], [940, -12], [996, 0], [940, 14], [870, 24]], 'camoB'); Mr(R(300, -6, 120, 8), 'dark'); Pr(bar(520, 34, 600, 34, 10), 'dark', { lift: 0.3 }); } });

const swap = { fdelta: multirole, fstealth: stealthFighter, gatk: groundAttack, g6: sixthGen, lwm: wingman, bjet: jetBomber, bfw: flyingWing, tstrat: airlifter, d1w: oneWay };
export const redrawAir = (list) => list.map((e) => (swap[e.id] ? { ...e, fn: swap[e.id] } : e));
