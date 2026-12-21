// Aircraft redraw: "raised side view". Fuselage and fin are a true side profile; wings and tailplanes are foreshortened
// planforms (near wing falls toward the viewer, far wing rises behind), so swept/delta/straight wings read at 48 px.
import { bar, ng, R, spline, hash } from './paper.mjs';
import { mk, AIR } from './units.mjs';
import { AIR3 } from './air3.mjs';

const CY = 300;
const wing = (xr, yr, rc, sw, tc, drop, dir = 1) => [[xr, yr], [xr - sw, yr + dir * drop], [xr - sw - tc, yr + dir * drop], [xr - rc, yr]];
const roundel = (M, x, y, s = 18) => { M(ng(x, y, s, s, 10), 'accent'); M(ng(x, y, s / 2, s / 2, 8), 'light'); };
const prop = (P, M, x, y, len) => { P(ng(x, y, 7, 12, 8), 'metal', { lift: 0.7 }); P(bar(x, y - len, x + 3, y + len, 9), 'ink', { lift: 0.5 }); M(bar(x + 1, y - len, x + 2, y - len + 26, 9), 'accent'); };
const nacelle = (P, M, x, y, w, h, fanned = true) => { P(spline([[x, y - h / 2], [x + w * 0.15, y - h / 2 - 2], [x + w * 0.9, y - h / 2 + 3], [x + w, y], [x + w * 0.9, y + h / 2 - 3], [x + w * 0.15, y + h / 2 + 2], [x, y + h / 2]], true, 4), 'dark', { lift: 0.9 }); if (fanned) M(ng(x + w, y, 5, h / 2 - 3, 8), 'ink'); M(R(x + w * 0.4, y - h / 2 + 3, 4, h - 6), 'metal'); };

/** Build a plane. S: {pal, fus:[[x,top,bot]...], fin, tailplane, wings:[{...}], far, canopy, nozzle, extras, camo} */
function plane(seed, o, S) {
  const { p, P, M } = mk(seed, AIR, { palette: S.pal, ...o });
  const top = S.fus.map(([x, t]) => [x, CY + t]), bot = S.fus.map(([x, , b]) => [x, CY + b]).reverse();
  const fus = spline([...top, ...bot], true, 5);
  // far side (behind the fuselage): fin first, far wing and far tailplane
  if (S.fin) P(S.fin.map(([x, y]) => [x, CY + y]), 'body', { lift: 1 });
  (S.wings || []).forEach((w) => P(wing(w.xr, CY + (w.y ?? 0) - 2, w.rc, w.sw, w.tc, w.drop * 0.4, -1), 'dark', { lift: 0.5 }));
  if (S.tail) P(wing(S.tail.xr, CY + (S.tail.y ?? 0) - 2, S.tail.rc, S.tail.sw, S.tail.tc, S.tail.drop * 0.4, -1), 'dark', { lift: 0.5 });
  P(fus, 'body', { lift: 1.3, k: 0.58 }); if (S.camo !== false) p.camoClip(fus, ['camoA', 'camoB'], 4, 80);
  if (S.nozzle) { const [a, b, c] = S.nozzle; P(R(a, CY + b, c[0], c[1]), 'metal', { lift: 0.6 }); M(R(a, CY + b + c[1] * 0.2, c[0] * 0.5, c[1] * 0.6), 'ink'); }
  (S.canopy || []).forEach((c) => { P(c.pts.map(([x, y]) => [x, CY + y]), 'glass', { lift: 0.9 }); (c.bars || []).forEach(([a, b, d, e]) => M(bar(a, CY + b, d, CY + e, 5), 'dark')); });
  if (S.tail) P(wing(S.tail.xr, CY + (S.tail.y ?? 0) + 6, S.tail.rc, S.tail.sw, S.tail.tc, S.tail.drop * 0.7, 1), 'body', { lift: 0.9 });
  (S.wings || []).forEach((w) => { const pts = wing(w.xr, CY + (w.y ?? 0) + 8, w.rc, w.sw, w.tc, w.drop * 0.72, 1); P(pts, 'body', { lift: 1.1 }); M([pts[0], pts[1], [pts[1][0], pts[1][1] + 6], [pts[0][0], pts[0][1] + 6]], 'light'); M(bar(pts[0][0] - w.rc * 0.5, pts[0][1] + 6, pts[1][0] - w.tc * 0.5, pts[1][1] - 2, 3), 'dark'); if (w.accent) { roundel(M, pts[0][0] - w.rc * 0.62 + 6, pts[0][1] + 24, 11); } });
  const sh = (pts) => pts.map(([x, y]) => [x, y + CY]); S.extras?.((pts, t, op) => P(sh(pts), t, op), (pts, t) => M(sh(pts), t), p);
  if (S.mark) roundel(M, S.mark[0], CY + S.mark[1], S.mark[2] ?? 16);
  if (S.finMark) { M(ng(S.finMark[0], CY + S.finMark[1], 11, 11, 8), 'accent'); }
  return p.svg(seed);
}
const T = (a) => a; // readability

const fighterMulti = (seed, o) => plane(seed, o, { pal: 'grey', mark: [440, 4, 15],
  fus: [[40, -14, 14], [110, -24, 24], [260, -32, 32], [480, -34, 36], [660, -28, 32], [820, -18, 22], [940, -7, 9], [1018, 0, 3]],
  fin: [[130, -22], [96, -150], [180, -158], [270, -34]], finMark: [168, -96],
  wings: [{ xr: 640, rc: 400, sw: 280, tc: 60, drop: 125, y: 14, accent: true }], tail: null,
  canopy: [{ pts: [[640, -30], [700, -62], [790, -56], [850, -24]], bars: [[740, -58, 734, -28]] }],
  nozzle: [26, -14, [30, 28]],
  extras: (P, M) => { P([[760, 6], [830, -26], [880, -10], [850, 14]], 'dark', { lift: 0.8 }); P(wing(880, 0, 70, 30, 30, 46, 1), 'dark', { lift: 0.7 }); M([[600, 8], [740, 4], [756, 30], [620, 40]], 'ink'); for (let i = 0; i < 2; i++) { P(bar(420 - i * 50, 98 + i * 8, 590 - i * 50, 150 + 20 * i + 60 - i * 40, 10), 'light', { lift: 0.4 }); } M(R(230, 30, 160, 6), 'dark'); } });

const fighterSwept = (seed, o) => plane(seed, o, { pal: 'slate', mark: [400, 6, 15], belly: 10,
  fus: [[40, -18, 18], [120, -30, 30], [300, -38, 38], [520, -40, 42], [700, -36, 40], [850, -26, 28], [960, -12, 14], [1010, -2, 6]],
  fin: [[120, -28], [84, -146], [170, -150], [250, -38]], finMark: [150, -90],
  wings: [{ xr: 600, rc: 300, sw: 240, tc: 70, drop: 130, y: 16, accent: true }], tail: { xr: 190, rc: 110, sw: 90, tc: 40, drop: 56, y: 10 },
  canopy: [{ pts: [[650, -38], [700, -78], [790, -76], [850, -30]], bars: [[760, -76, 752, -34]] }],
  nozzle: [22, -18, [30, 36]],
  extras: (P, M) => { M(ng(1002, 2, 9, 14, 8), 'dark'); P(R(300, 42, 160, 8), 'dark', { lift: 0.3 }); for (let i = 0; i < 2; i++) { P(spline([[300 + i * 170, 112], [330 + i * 170, 100], [440 + i * 170, 100], [470 + i * 170, 118], [440 + i * 170, 136], [330 + i * 170, 136]], true, 4), 'light', { lift: 0.8 }); M(R(380 + i * 170, 100, 6, 32), 'accent'); } } });

const fighterStealth = (seed, o) => plane(seed, o, { pal: 'ghost', mark: [470, 4, 15], camo: false,
  fus: [[30, -12, 12], [110, -26, 26], [260, -34, 40], [520, -34, 44], [720, -28, 38], [870, -16, 22], [960, -6, 8], [1030, 0, 3]],
  fin: [[170, -28], [120, -140], [210, -150], [310, -34]], finMark: [196, -86],
  wings: [{ xr: 660, rc: 400, sw: 250, tc: 70, drop: 132, y: 18, accent: false }], tail: { xr: 250, rc: 160, sw: 110, tc: 40, drop: 62, y: 10 },
  canopy: [{ pts: [[630, -30], [700, -60], [800, -58], [900, -16]], bars: [[760, -58, 756, -26]] }],
  nozzle: [20, -12, [30, 24]],
  extras: (P, M) => { P([[690, 12], [800, 2], [830, 40], [740, 52]], 'dark', { lift: 0.9 }); M([[730, 18], [790, 10], [804, 34], [750, 42]], 'ink'); P([[870, -8], [1030, 0], [870, 6]], 'dark', { lift: 0.4 }); for (let i = 0; i < 6; i++) M(bar(220 + i * 90, -26, 230 + i * 90, 40, 3), 'dark'); } });

const attackJet = (seed, o) => plane(seed, o, { pal: 'green', mark: [560, 6, 14], belly: 10,
  fus: [[250, -26, 22], [400, -32, 30], [600, -34, 38], [780, -30, 34], [900, -16, 24], [960, -4, 16], [1000, 2, 12]],
  fin: [[330, -30], [310, -150], [400, -150], [450, -32]], finMark: [370, -90],
  wings: [{ xr: 700, rc: 300, sw: 20, tc: 220, drop: 150, y: 20, accent: true }], tail: { xr: 380, rc: 130, sw: 10, tc: 110, drop: 66, y: -8 },
  canopy: [{ pts: [[740, -30], [790, -66], [880, -58], [920, -18]], bars: [[830, -62, 826, -26]] }],
  extras: (P, M) => { P(spline([[110, -34], [330, -64], [520, -64], [560, -30], [380, -8], [110, -12]], true, 5), 'dark', { lift: 0.9 }); M(ng(112, -22, 12, 20, 8), 'ink'); P(bar(520, -28, 560, -64, 12), 'dark', { lift: 0.5 }); P(bar(940, 18, 1040, 18, 14), 'metal', { lift: 0.7 }); M(R(1020, 12, 22, 12), 'ink'); P(spline([[400, 110], [440, 100], [540, 100], [560, 120], [540, 140], [440, 140]], true, 4), 'light', { lift: 0.7 }); for (let i = 0; i < 3; i++) { P(bar(520 - i * 80, 124 + i * 10, 600 - i * 80, 124 + i * 10, 16), 'light', { lift: 0.5 }); M(R(540 - i * 80, 116 + i * 10, 7, 16), 'accent'); } } });

const sixth = (seed, o) => plane(seed, o, { pal: 'ghost', mark: [520, 4, 16], camo: false,
  fus: [[30, -10, 10], [130, -22, 26], [320, -30, 40], [560, -32, 46], [780, -24, 38], [900, -14, 22], [980, -5, 9], [1036, 0, 3]],
  fin: null,
  wings: [{ xr: 700, rc: 520, sw: 340, tc: 60, drop: 150, y: 18 }], tail: null,
  canopy: [{ pts: [[690, -26], [760, -56], [850, -48], [940, -8]], bars: [[800, -52, 796, -22]] }],
  nozzle: [16, -8, [24, 18]],
  extras: (P, M) => { P([[640, 14], [790, 4], [820, 46], [700, 56]], 'dark', { lift: 0.9 }); M([[690, 20], [780, 12], [796, 38], [718, 46]], 'ink'); P([[230, -26], [250, -52], [340, -52], [360, -30]], 'dark', { lift: 0.5 }); for (let i = 0; i < 5; i++) M(bar(230 + i * 100, -22, 240 + i * 100, 38, 3), 'dark'); } });

const wingmanJet = (seed, o) => plane(seed, o, { pal: 'slate', mark: [440, 4, 13], camo: false,
  fus: [[40, -10, 10], [140, -18, 20], [360, -22, 26], [620, -20, 26], [820, -12, 16], [940, -4, 8], [1000, 0, 3]],
  fin: [[130, -16], [90, -100], [150, -102], [220, -22]],
  wings: [{ xr: 600, rc: 360, sw: 260, tc: 50, drop: 100, y: 12 }], tail: { xr: 220, rc: 120, sw: 70, tc: 30, drop: 50, y: 6 },
  extras: (P, M) => { P(spline([[430, -20], [470, -48], [570, -52], [610, -20]], true, 5), 'dark', { lift: 0.8 }); M(R(490, -40, 50, 9), 'ink'); M(R(300, 8, 200, 5), 'dark'); } });

// ---- bombers ----
const propBomber = (seed, o) => plane(seed, o, { pal: 'grey', mark: [440, 2, 17], belly: 10,
  fus: [[30, -10, 10], [130, -26, 20], [360, -34, 32], [620, -36, 38], [820, -32, 38], [920, -26, 30], [990, -10, 16], [1010, 0, 8]],
  fin: [[160, -24], [100, -190], [200, -196], [300, -34]], finMark: [200, -122],
  wings: [{ xr: 640, rc: 260, sw: 60, tc: 130, drop: 200, y: 10, accent: false }], tail: { xr: 250, rc: 130, sw: 40, tc: 70, drop: 80, y: 4 },
  canopy: [{ pts: [[880, -24], [930, -44], [990, -20], [1004, 6], [930, 20], [890, 8]], bars: [[940, -42, 934, 18], [900, -28, 996, -4]] }, { pts: [[520, -34], [560, -56], [620, -54], [640, -34]] }],
  extras: (P, M) => { [[440, 150], [560, 215], [660, 190]].forEach(() => 0); [[570, 80], [540, 150]].forEach(([x, y]) => { P(spline([[x - 60, y - 14], [x - 20, y - 22], [x + 50, y - 18], [x + 70, y], [x + 50, y + 20], [x - 20, y + 22], [x - 60, y + 12]], true, 4), 'dark', { lift: 0.9 }); prop(P, M, x + 76, y, 64); }); [[330, 100]].forEach(() => 0); P(ng(700, 44, 16, 10, 8), 'dark', { lift: 0.5 }); for (let i = 0; i < 9; i++) M(ng(380 + i * 40, -10, 6, 6, 6), 'glass'); } });

const jetBomber = (seed, o) => plane(seed, o, { pal: 'ghost', mark: [560, 2, 17], belly: 12,
  fus: [[30, -10, 10], [120, -22, 20], [320, -28, 28], [620, -30, 32], [840, -28, 32], [940, -22, 28], [1000, -8, 14], [1022, 0, 6]],
  fin: [[130, -20], [70, -200], [170, -204], [280, -30]], finMark: [168, -128],
  wings: [{ xr: 690, rc: 230, sw: 380, tc: 90, drop: 210, y: 0, accent: false }], tail: { xr: 240, rc: 120, sw: 70, tc: 50, drop: 70, y: 4 },
  canopy: [{ pts: [[840, -24], [890, -48], [960, -34], [990, -14]], bars: [[920, -44, 916, -20]] }],
  extras: (P, M) => { [[570, 76], [495, 116], [420, 156]].forEach(([x, y], i) => { P(spline([[x - 20, y - 12], [x + 40, y - 16], [x + 100, y - 10], [x + 110, y + 4], [x + 40, y + 16], [x - 20, y + 10]], true, 4), 'metal', { lift: 0.8 }); M(ng(x + 108, y, 5, 10, 6), 'ink'); P(bar(x + 40, y - 14, x + 44, y - 30, 8), 'dark', { lift: 0.2 }); }); for (let i = 0; i < 10; i++) M(ng(480 + i * 34, -14, 6, 6, 6), 'glass'); } });

const swingBomber = (seed, o) => plane(seed, o, { pal: 'slate', mark: [540, 4, 17], belly: 12,
  fus: [[40, -14, 16], [150, -34, 34], [340, -38, 44], [600, -36, 48], [800, -30, 40], [920, -22, 30], [990, -6, 14], [1030, 4, 12]],
  fin: [[200, -32], [170, -170], [250, -176], [350, -40]], finMark: [250, -110],
  wings: [{ xr: 720, rc: 360, sw: 200, tc: 80, drop: 170, y: 16, accent: true }], tail: { xr: 280, rc: 170, sw: 90, tc: 40, drop: 66, y: 12 },
  canopy: [{ pts: [[800, -30], [850, -62], [930, -50], [960, -16]], bars: [[890, -58, 884, -24]] }],
  extras: (P, M) => { for (let i = 0; i < 2; i++) { const x = 360 + i * 140; P(spline([[x, 60], [x + 20, 44], [x + 110, 44], [x + 130, 66], [x + 110, 88], [x + 20, 88]], true, 4), 'dark', { lift: 0.9 }); M(ng(x + 6, 66, 6, 16, 6), 'ink'); } P(spline([[30, -4], [-10, 0], [30, 22]], true, 4), 'metal', { lift: 0.3 }); M(ng(1030, 8, 6, 6, 6), 'ink'); } });

const flyingWing = (seed, o) => plane(seed, o, { pal: 'ghost', mark: [480, 10, 20], camo: false,
  fus: [[200, -6, 6], [330, -18, 18], [520, -26, 28], [700, -22, 26], [860, -12, 16], [950, -4, 8], [1000, 0, 4]],
  fin: null,
  wings: [{ xr: 740, rc: 560, sw: 540, tc: 120, drop: 210, y: 14 }], tail: null,
  canopy: [{ pts: [[800, -16], [850, -40], [920, -26], [950, -6]], bars: [[880, -36, 876, -12]] }],
  extras: (P, M) => { for (let i = 0; i < 4; i++) M(bar(260 + i * 120, -8, 300 + i * 120, 26, 3), 'dark'); P([[600, 20], [720, 12], [740, 40], [640, 50]], 'dark', { lift: 0.7 }); } });

// ---- transports ----
const tacTransport = (seed, o) => plane(seed, o, { pal: 'green', mark: [560, 8, 16], belly: 20,
  fus: [[60, -8, 30], [140, -36, 44], [300, -52, 56], [640, -54, 60], [820, -48, 56], [940, -32, 44], [1000, -8, 24], [1020, 8, 22]],
  fin: [[130, -40], [90, -190], [210, -196], [320, -56]], finMark: [180, -132],
  wings: [{ xr: 700, rc: 240, sw: 40, tc: 120, drop: 230, y: -44, accent: false }], tail: { xr: 330, rc: 140, sw: 30, tc: 90, drop: 84, y: -150 },
  canopy: [{ pts: [[940, -24], [980, -22], [1004, 0], [950, 4]], bars: [[968, -24, 964, 4]] }],
  extras: (P, M) => { [[610, 40], [600, 110]].forEach(([x, y]) => { P(spline([[x - 10, y - 14], [x + 50, y - 16], [x + 70, y], [x + 50, y + 18], [x - 10, y + 16]], true, 4), 'dark', { lift: 0.9 }); prop(P, M, x + 78, y, 60); }); P([[60, -4], [170, -36], [170, 52], [66, 28]], 'dark', { lift: 0.6 }); M(bar(80, 0, 150, 30, 5), 'ink'); for (let i = 0; i < 4; i++) M(ng(600 + i * 40, -30, 6, 6, 6), 'glass'); M(R(300, 6, 300, 6), 'dark'); } });

const airlifter = (seed, o) => plane(seed, o, { pal: 'grey', mark: [560, 4, 16], belly: 26,
  fus: [[60, -4, 36], [150, -44, 56], [320, -60, 70], [680, -62, 72], [850, -54, 68], [960, -34, 52], [1020, -6, 30], [1036, 10, 26]],
  fin: [[150, -50], [100, -210], [230, -216], [350, -62]], finMark: [200, -146],
  wings: [{ xr: 740, rc: 340, sw: 320, tc: 110, drop: 230, y: -50, accent: false }], tail: { xr: 360, rc: 170, sw: 60, tc: 100, drop: 90, y: -170 },
  canopy: [{ pts: [[960, -34], [1010, -24], [1034, 4], [980, 8]], bars: [[996, -30, 990, 6]] }],
  extras: (P, M) => { [[580, 40], [500, 104]].forEach(([x, y]) => { P(spline([[x, y - 22], [x + 90, y - 24], [x + 116, y], [x + 90, y + 24], [x, y + 22]], true, 4), 'dark', { lift: 0.9 }); M(ng(x + 114, y, 5, 18, 8), 'ink'); }); P(spline([[380, 80], [440, 100], [760, 100], [820, 80]], true, 4), 'dark', { lift: 0.7 }); P([[60, -2], [200, -50], [200, 62], [70, 40]], 'dark', { lift: 0.6 }); for (let i = 0; i < 3; i++) M(ng(700 + i * 40, -26, 6, 6, 6), 'glass'); M(R(300, 18, 380, 6), 'dark'); } });

const aew = (seed, o) => plane(seed, o, { pal: 'slate', mark: [440, 8, 16], belly: 16,
  fus: [[40, -8, 20], [130, -32, 36], [280, -42, 46], [700, -44, 50], [860, -38, 46], [960, -22, 36], [1020, -2, 18], [1036, 6, 16]],
  fin: [[130, -30], [90, -150], [190, -156], [300, -44]], finMark: [180, -100],
  wings: [{ xr: 700, rc: 300, sw: 300, tc: 90, drop: 220, y: 6, accent: false }], tail: { xr: 280, rc: 150, sw: 70, tc: 50, drop: 72, y: -6 },
  canopy: [{ pts: [[940, -32], [990, -28], [1016, -2], [960, 4]], bars: [[980, -30, 976, 2]] }],
  extras: (P, M) => { [[470, 100], [400, 160]].forEach(([x, y]) => { nacelle(P, M, x, y, 110, 46); }); P(bar(560, -40, 560, -82, 10), 'dark', { lift: 0.6 }); P(bar(660, -42, 660, -82, 10), 'dark', { lift: 0.6 }); P(ng(610, -104, 130, 36, 18), 'light', { lift: 1.1 }); M(R(500, -108, 220, 7), 'accent'); M(bar(530, -92, 700, -92, 3), 'dark'); for (let i = 0; i < 5; i++) M(ng(720 + i * 36, -22, 6, 6, 6), 'glass'); } });

// ---- drones ----
const armedDrone = (seed, o) => plane(seed, o, { pal: 'slate', mark: [350, 4, 10], camo: false, belly: 6,
  fus: [[160, -6, 8], [260, -18, 20], [520, -26, 30], [760, -34, 34], [900, -28, 32], [980, -12, 22], [1006, 4, 16]],
  fin: [[170, -10], [120, -130], [180, -130], [270, -22]],
  wings: [{ xr: 600, rc: 180, sw: 30, tc: 110, drop: 300, y: 4, accent: false }], tail: null,
  canopy: [{ pts: [[860, -30], [910, -54], [960, -34], [980, -16]] }],
  extras: (P, M) => { P(bar(170, 6, 60, 6, 10), 'metal', { lift: 0.5 }); P(bar(48, -50, 52, 66, 10), 'ink', { lift: 0.5 }); M(bar(49, -50, 49, -26, 10), 'accent'); P(ng(1000, 10, 22, 24, 10), 'dark', { lift: 0.9 }); M(ng(1006, 12, 10, 10, 8), 'glass'); for (let i = 0; i < 2; i++) { P(bar(440 + i * 70, 150, 540 + i * 70, 150, 10), 'light', { lift: 0.4 }); M(R(480 + i * 70, 144, 6, 12), 'accent'); } } });

const oneWay = (seed, o) => plane(seed, o, { pal: 'sand', mark: [560, 2, 9], camo: false, belly: 4,
  fus: [[110, -6, 6], [260, -12, 12], [520, -14, 14], [760, -14, 14], [880, -12, 12], [960, -6, 7], [1000, 0, 3]],
  fin: [[130, -8], [90, -80], [150, -82], [220, -12]],
  wings: [{ xr: 760, rc: 520, sw: 480, tc: 40, drop: 190, y: 4, accent: false }], tail: null,
  extras: (P, M) => { P(ng(104, 0, 14, 16, 8), 'dark', { lift: 0.8 }); P(bar(88, -20, 90, 20, 7), 'ink', { lift: 0.4 }); M(R(830, -12, 8, 24), 'dark'); } });

const swarm = (seed, o) => { const { p, P, M } = mk(seed, AIR, { palette: 'ghost', ...o }); const spots = [[170, 230, 0.9], [340, 170, 1.1], [520, 250, 1], [700, 180, 0.8], [870, 260, 1], [260, 340, 0.8], [450, 370, 1], [640, 350, 0.9], [800, 390, 0.8]];
  spots.forEach(([x, y, s]) => { P(bar(x - 40 * s, y - 14 * s, x + 40 * s, y - 14 * s, 6), 'ink', { lift: 0.4 }); P(bar(x, y - 14 * s, x, y, 6), 'dark', { lift: 0.3 }); P(spline([[x - 30 * s, y + 8 * s], [x - 16 * s, y - 6 * s], [x + 16 * s, y - 6 * s], [x + 32 * s, y + 8 * s], [x + 16 * s, y + 22 * s], [x - 16 * s, y + 22 * s]], true, 4), 'body', { lift: 1 }); M(ng(x + 10 * s, y + 8 * s, 6 * s, 6 * s, 6), 'glass'); M(R(x - 14 * s, y + 2 * s, 14 * s, 3), 'accent'); }); return p.svg(seed); };

const swap = { fswept: fighterSwept, fdelta: fighterMulti, fstealth: fighterStealth, gatk: attackJet, g6: sixth, lwm: wingmanJet, bprop: propBomber, bjet: jetBomber, bswing: swingBomber, bfw: flyingWing, ttac: tacTransport, tstrat: airlifter, aew, darm: armedDrone, d1w: oneWay };
export const redrawAir = (list) => list.map((e) => (swap[e.id] ? { ...e, fn: swap[e.id] } : e));
