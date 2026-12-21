// Redesigns (owner review): artillery, mortar, missile launchers, carrier. True side profiles, still poses, one silhouette idea each.
import { R, bar, ng, spline, hash } from './paper.mjs';
import { mk, LAND, NAV, trackRun, soldier, boot } from './units.mjs';
import { lorry, tyre } from './land3.mjs';

/* Towed howitzer: low carriage, two big wheels, long level barrel with muzzle brake, vertical gun shield, trails closed to the rear */
export function towedHowitzer(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'olive', ...o });
  P(bar(470, 350, 120, 424, 20), 'dark', { lift: 0.7 }); P([[84, 414], [130, 404], [152, 440], [96, 446]], 'metal', { lift: 0.5 }); P(bar(470, 372, 140, 436, 16), 'dark', { lift: 0.4 }); // trails, closed
  P(bar(560, 262, 1000, 244, 22), 'metal', { lift: 0.8 }); P(R(986, 224, 40, 40), 'ink', { lift: 0.4 }); M(R(996, 230, 6, 28), 'dark'); M(R(1008, 230, 6, 28), 'dark'); // barrel + muzzle brake
  P(bar(560, 224, 880, 212, 14), 'dark', { lift: 0.5 }); P(bar(600, 252, 760, 248, 30), 'dark', { lift: 0.6 }); // recoil sleeves
  P([[430, 340], [430, 270], [560, 236], [640, 250], [650, 340]], 'body', { lift: 1.2 }); M([[442, 276], [552, 244], [636, 256], [640, 330]], 'camoA'); M(R(450, 300, 150, 8), 'dark');
  P([[640, 340], [640, 130], [716, 116], [740, 340]], 'dark', { lift: 0.9 }); M([[652, 146], [706, 136], [726, 330], [660, 330]], 'camoA'); M(ng(690, 250, 10, 10, 6), 'ink'); // gun shield
  P(bar(540, 340, 540, 370, 24), 'dark', { lift: 0.4 }); tyre(P, M, 560, 394, 52); P(ng(500, 330, 12, 12, 6), 'accent', { lift: 0 }); return p.svg(seed);
}

/* Self-propelled gun, wheeled (Caesar layout): armoured cab, open gun on the truck bed, barrel carried forward over the cab */
export function spgWheeled(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'sand', ...o });
  lorry(p, P, M, p.camoClip, [200, 330, 800]);
  P([[110, 330], [110, 250], [160, 232], [420, 232], [470, 270], [470, 330]], 'body', { lift: 1 }); M(R(130, 262, 300, 8), 'dark'); // ammo box
  P([[150, 232], [160, 196], [330, 186], [356, 232]], 'dark', { lift: 0.9 }); P(R(190, 168, 110, 22), 'metal', { lift: 0.6 }); // breech housing
  P(bar(230, 206, 1006, 104, 26), 'metal', { lift: 0.8 }); P(bar(230, 212, 520, 190, 46), 'dark', { lift: 0.8 }); P(R(986, 82, 34, 40), 'ink', { lift: 0.4 }); M(R(994, 88, 6, 28), 'dark');
  P(bar(842, 138, 842, 112, 14), 'dark', { lift: 0.5 }); P([[800, 140], [870, 138], [870, 150], [800, 152]], 'dark', { lift: 0.5 }); // cab-roof cradle
  P([[90, 334], [60, 400], [140, 410], [150, 336]], 'dark', { lift: 0.8 }); P(R(40, 390, 110, 18), 'metal', { lift: 0.5 }); // rear spade
  P(R(560, 230, 120, 12), 'dark', { lift: 0.4 }); M(ng(520, 306, 10, 10, 8), 'accent'); return p.svg(seed);
}

/* Rocket artillery: 6x6 truck, long flat rocket pod over the rear axles, pod seams and capped ends */
export function rocketTruck(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'olive', ...o });
  lorry(p, P, M, p.camoClip, [190, 330, 800]);
  P([[104, 330], [104, 292], [700, 292], [700, 330]], 'body', { lift: 0.9 });
  P([[120, 294], [140, 268], [680, 268], [690, 294]], 'dark', { lift: 0.7 }); // turntable deck
  P(bar(130, 222, 690, 190, 108), 'body', { lift: 1.2 }); p.camoClip([[120, 168], [120, 270], [700, 230], [700, 136]], ['camoA', 'camoB'], 3, 50);
  for (let i = 1; i < 4; i++) M(bar(130, 222 - 54 + i * 27, 690, 190 - 54 + i * 27, 3), 'dark'); // tube seams
  P(bar(140, 224, 150, 224, 100), 'dark', { lift: 0.4 }); P([[678, 140], [706, 138], [706, 236], [678, 240]], 'dark', { lift: 0.5 }); M(R(686, 150, 14, 14), 'accent');
  P(bar(300, 268, 330, 236, 12), 'dark', { lift: 0.4 }); return p.svg(seed);
}

/* Mortar brigade: a soldier carrying the tube on the shoulder with the baseplate on the back; one clear silhouette cue (long diagonal tube) */
export function mortarTeam(seed, o = {}) {
  return soldier(seed, 'rifle', { palette: 'olive', noRifle: true, ...o, extra: (P, M) => {
    P(bar(230, 290, 520, 214, 28), 'metal', { lift: 0.9 }); P(ng(228, 292, 24, 24, 10), 'dark', { lift: 0.6 }); M(bar(470, 227, 520, 214, 30), 'dark'); P(ng(526, 212, 17, 17, 8), 'ink', { lift: 0.4 }); // tube + muzzle
    P(bar(300, 200, 360, 260, 10), 'dark', { lift: 0.4 }); P([[210, 214], [262, 208], [270, 330], [220, 336]], 'dark', { lift: 0.9 }); M(ng(236, 270, 14, 14, 8), 'metal'); // baseplate on back
  } });
}

/* Long-range air defence: tracked carrier, one box of four canisters lowered to a shallow angle, radar on a short mast behind the cab */
export function samTracked(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'grey', ...o });
  trackRun(P, M, 100, 900, 330, 400, 32, 7, 368);
  const hull = [[120, 332], [120, 270], [160, 250], [720, 250], [876, 316], [884, 332]]; P(hull, 'body', { lift: 1 }); p.camoClip(hull, ['camoA', 'camoB'], 4, 60);
  P([[650, 252], [660, 150], [730, 128], [820, 154], [870, 252]], 'body', { lift: 1.1 }); M(R(706, 148, 90, 38), 'glass'); M(bar(752, 146, 752, 190, 5), 'dark');
  P(bar(260, 250, 300, 220, 18), 'dark', { lift: 0.5 });
  P(bar(200, 214, 640, 160, 120), 'body', { lift: 1.3 }); M(bar(200, 214 - 40, 640, 160 - 40, 3), 'dark'); M(bar(200, 214, 640, 160, 3), 'dark'); M(bar(200, 214 + 40, 640, 160 + 40, 3), 'dark'); // 4 canisters = 3 seams
  P([[620, 96], [668, 90], [672, 190], [630, 198]], 'dark', { lift: 0.5 }); M(R(640, 104, 18, 16), 'accent'); P(bar(250, 250, 250, 170, 8), 'ink', { lift: 0.2 });
  P(bar(560, 128, 560, 62, 6), 'ink', { lift: 0.3 }); P(spline([[520, 58], [560, 32], [600, 58], [560, 70]], true, 4), 'light', { lift: 0.8 }); M(ng(440, 320, 11, 11, 8), 'accent'); return p.svg(seed);
}

/* Missile launcher (merged cruise + ballistic): giant 8x8 with ONE long round canister along the bed, ogive cap and fins visible */
export function missileLauncher(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'sand', ...o });
  lorry(p, P, M, p.camoClip, [150, 260, 370, 800]);
  P([[104, 332], [104, 296], [700, 296], [700, 332]], 'body', { lift: 0.9 }); M(R(130, 306, 520, 8), 'dark');
  P([[110, 296], [130, 270], [680, 270], [700, 296]], 'dark', { lift: 0.7 }); // cradle
  const tube = spline([[110, 236], [130, 214], [560, 208], [680, 214], [700, 236], [680, 262], [560, 268], [130, 262]], true, 5);
  P(tube, 'light', { lift: 1.2 }); M(R(120, 222, 6, 32), 'dark'); M(R(300, 214, 12, 48), 'accent'); M(R(480, 212, 8, 52), 'dark'); M(R(614, 214, 6, 52), 'dark');
  const nose = spline([[696, 214], [790, 232], [816, 238], [790, 246], [696, 262]], true, 4); P(nose, 'dark', { lift: 0.8 }); M(ng(812, 238, 6, 6, 6), 'ink'); // ogive cap
  P([[100, 214], [60, 180], [100, 190], [130, 214]], 'dark', { lift: 0.5 }); P([[100, 262], [60, 296], [100, 286], [130, 262]], 'dark', { lift: 0.5 }); // fins
  P(bar(380, 262, 380, 296, 10), 'ink', { lift: 0.3 }); return p.svg(seed);
}

/* Aircraft carrier: same language, taller stepped island with radar, angled-deck sponson, bow catapult track, elevators, fighters on deck */
export function carrier(seed, o = {}) {
  const { p, P, M } = mk(seed, NAV, { palette: 'steel', ...o });
  const hp = [[30, 372], [50, 346], [940, 340], [1010, 318], [960, 400], [60, 400]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 392);
  for (let i = 0; i < 26; i++) M(R(120 + i * 28, 366, 10, 8), 'glass');
  P([[330, 346], [420, 346], [450, 372], [350, 372]], 'dark', { lift: 0.6 }); // angled-deck sponson underside
  P([[16, 330], [1036, 316], [1036, 338], [16, 346]], 'dark', { lift: 0.9 }); M(R(30, 322, 1000, 5), 'light'); M(bar(880, 326, 1030, 320, 4), 'ink'); M(R(340, 324, 60, 4), 'ink'); M(R(640, 324, 60, 4), 'ink'); // deck edge, catapult, elevators
  const isl = [[600, 322], [604, 262], [634, 244], [724, 244], [746, 262], [752, 322]]; P(isl, 'body', { lift: 1.2 });
  P([[618, 244], [626, 190], [690, 176], [716, 190], [724, 244]], 'body', { lift: 1.3 }); M(R(636, 200, 70, 8), 'glass'); M(R(612, 270, 130, 10), 'glass'); M(R(612, 292, 130, 6), 'dark');
  P(bar(670, 178, 674, 96, 10), 'ink', { lift: 0.5 }); P(R(636, 82, 78, 12), 'dark', { lift: 0.8 }); P(spline([[708, 96], [740, 72], [776, 96], [740, 108]], true, 4), 'light', { lift: 0.8 }); P(bar(722, 244, 724, 200, 6), 'ink', { lift: 0.3 });
  [[130, 1], [250, 0], [450, 1], [830, 0], [930, 1]].forEach(([x, f]) => { P([[x, 322], [x + 8, 304], [x + 70, 304], [x + 96, 322]], f ? 'light' : 'dark', { lift: 0.7 }); P(bar(x + 14, 306, x + 6, 290, 6), 'ink', { lift: 0.2 }); });
  M(R(24, 332, 990, 6), 'light'); M(R(0, 402, 1030, 12), 'light'); return p.svg(seed);
}

const Ent = (id, file, fn, unit, model, notes, o = {}) => ({ id, file, fn, seed: hash(id), o, unit, model, notes });
export const redrawLand = (list) => { const swap = { howitzer: towedHowitzer, spg: spgWheeled, mlrs: rocketTruck, mortar: mortarTeam, sam: samTracked, tel: missileLauncher, cv: carrier }; return list.map((e) => (swap[e.id] ? { ...e, fn: swap[e.id] } : e)); };
