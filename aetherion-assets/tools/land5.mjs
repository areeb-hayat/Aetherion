// Fix round (owner spec): railgun, SPG, rocket artillery, mortar crew, MRAP, anti-aircraft gun, laser air defence. True side profiles, still poses.
import { R, bar, ng, spline, hash } from './paper.mjs';
import { mk, LAND, trackRun } from './units.mjs';
import { lorry, tyre } from './land3.mjs';

/* Railgun: two rails stacked either side of a glowing bore, tied together by insulator collars, on a heavy cradle with a capacitor housing behind */
export function railgun(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'ghost', ...o });
  trackRun(P, M, 100, 890, 330, 400, 32, 7, 364);
  P([[120, 332], [120, 270], [160, 248], [700, 248], [878, 322], [884, 332]], 'body', { lift: 1 }); M([[704, 252], [870, 322], [790, 326], [690, 286]], 'dark');
  for (let i = 0; i < 5; i++) P([[198 + i * 124, 298], [310 + i * 124, 298], [312 + i * 124, 346], [198 + i * 124, 346]], i % 2 ? 'body' : 'dark', { lift: 0.5 });
  P([[190, 248], [196, 150], [300, 130], [330, 248]], 'dark', { lift: 0.9 }); for (let i = 0; i < 3; i++) { M(R(206, 160 + i * 28, 90, 18), 'glass'); } // capacitor housing
  P([[320, 248], [330, 168], [400, 140], [560, 140], [640, 168], [650, 248]], 'body', { lift: 1.3 }); M([[560, 144], [636, 170], [648, 244], [570, 244]], 'dark'); // cradle
  P(R(500, 160, 220, 70), 'dark', { lift: 0.9 }); M(R(520, 176, 180, 38), 'ink'); // breech and mounting
  P(bar(690, 168, 1020, 160, 16), 'metal', { lift: 0.8 }); P(bar(690, 230, 1020, 224, 16), 'metal', { lift: 0.8 }); M(bar(700, 199, 1016, 193, 12), 'glass'); // upper rail, lower rail, plasma bore between
  [730, 840, 950, 1010].forEach((x) => { P(R(x, 150, 26, 100), 'dark', { lift: 0.7 }); M(R(x + 6, 160, 6, 80), 'glass'); });
  P(bar(410, 140, 410, 84, 6), 'ink', { lift: 0.3 }); P(R(380, 70, 60, 20), 'dark', { lift: 0.6 }); M(R(388, 76, 44, 6), 'glass'); M(ng(440, 320, 11, 11, 8), 'accent');
  return p.svg(seed);
}

/* Tracked SPG: heavy rear-mounted gun house, very long barrel with bore evacuator and muzzle brake, rear spade */
export function spgTracked(seed, o = {}) {
  const { p, P, M, camo } = mk(seed, LAND, { palette: 'sand', ...o });
  trackRun(P, M, 110, 900, 330, 400, 32, 7, 364);
  P([[110, 334], [110, 262], [160, 244], [780, 244], [870, 304], [890, 334]], 'body', { lift: 1 }); M([[790, 250], [866, 304], [800, 310]], 'glass'); M(R(130, 300, 600, 6), 'dark');
  const gh = [[180, 244], [196, 134], [300, 108], [570, 108], [640, 150], [650, 244]]; P(gh, 'body', { lift: 1.3 }); camo(gh, ['camoA', 'camoB'], 3, 50); M(R(210, 140, 80, 60), 'dark'); M(R(420, 118, 80, 16), 'glass'); // gun house
  P([[630, 136], [684, 130], [690, 220], [636, 226]], 'dark', { lift: 0.9 }); // mantlet
  P(bar(680, 176, 1030, 152, 26), 'metal', { lift: 0.8 }); P(bar(740, 172, 880, 162, 44), 'dark', { lift: 0.8 }); P(R(1010, 128, 36, 48), 'ink', { lift: 0.4 }); M(R(1018, 134, 6, 36), 'dark'); M(R(1030, 134, 6, 36), 'dark');
  P(bar(330, 108, 330, 84, 14), 'dark', { lift: 0.5 }); P(bar(330, 78, 400, 74, 10), 'ink', { lift: 0.5 }); P(R(260, 94, 40, 14), 'metal', { lift: 0.5 });
  P([[112, 340], [70, 404], [150, 410], [160, 340]], 'dark', { lift: 0.8 }); M(ng(240, 320, 10, 10, 8), 'accent');
  return p.svg(seed);
}

/* Rocket artillery: truck + A-frame elevation support + pod of stacked tubes with visible round muzzle ends */
export function rocketTubes(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'olive', ...o });
  lorry(p, P, M, p.camoClip, [210, 330, 800]);
  P([[150, 330], [190, 268], [250, 268], [260, 330]], 'dark', { lift: 0.8 }); P([[500, 330], [520, 240], [560, 240], [580, 330]], 'dark', { lift: 0.8 }); // rear pivot and elevation support
  P(bar(160, 300, 330, 250, 24), 'metal', { lift: 0.5 }); // elevation ram
  const bx = 150, by = 270, ex = 700, ey = 110;
  P([[bx, by + 30], [bx + 20, by - 16], [ex + 20, ey - 40], [ex + 30, ey + 40]], 'dark', { lift: 0.8 }); // pod frame
  for (let r = 0; r < 3; r++) { const o2 = r * 42; P(bar(bx + 20, by - 20 - o2 * 0.05 + o2 * 0.0, ex, ey - 20 + o2, 40), r % 2 ? 'body' : 'metal', { lift: 0.9 }); }
  for (let r = 0; r < 3; r++) { const o2 = r * 42; M(ng(ex + 6, ey - 20 + o2, 14, 14, 10), 'ink'); M(ng(ex + 6, ey - 20 + o2, 8, 8, 8), 'rust'); }
  for (let i = 0; i < 4; i++) M(bar(250 + i * 120, 244 - i * 40, 256 + i * 120, 176 - i * 40, 4), 'dark'); // segment bands
  P(bar(380, 200, 380, 260, 14), 'dark', { lift: 0.4 }); P(bar(700, 150, 700, 130, 8), 'ink', { lift: 0.3 });
  return p.svg(seed);
}

/* Mortar crew: three soldiers around a mortar on its baseplate (loader kneeling, leader standing, ammo carrier kneeling) */
function fig(P, M, x, g, s, kneel, face = 1) {
  const T = (pts) => pts.map(([a, b]) => [x + a * s * face, g + b * s]);
  P(T([[-18, -12], [26, -12], [28, 0], [-20, 0]]), 'ink', { lift: 0.6 });
  if (!kneel) { P(T([[-10, -150], [14, -150], [12, -12], [-12, -12]]), 'body', { lift: 0.8 }); P(T([[-18, -250], [18, -250], [22, -148], [-14, -148]]), 'body', { lift: 1 }); }
  else { P(T([[-6, -112], [44, -96], [40, -12], [18, -12], [20, -84], [-8, -92]]), 'body', { lift: 0.8 }); P(T([[-52, -112], [-22, -112], [-18, -14], [-52, -14]]), 'dark', { lift: 0.6 }); P(T([[-30, -214], [10, -214], [18, -100], [-28, -100]]), 'body', { lift: 1 }); }
  const ty = kneel ? 30 : 0;
  M(T([[-4, -238 + ty], [22, -238 + ty], [20, -178 + ty], [-4, -178 + ty]]), 'dark'); M(T([[2, -220 + ty], [14, -220 + ty], [14, -204 + ty], [2, -204 + ty]]), 'camoA');
  P(ng(x + 4 * s * face, g + (-272 + ty) * s, 16 * s, 16 * s, 8), 'skin', { lift: 0.8 }); P(T([[-14, -276 + ty], [-6, -300 + ty], [18, -304 + ty], [30, -284 + ty], [28, -272 + ty], [-10, -266 + ty]]), 'body', { lift: 1 });
  P(T([[-8, -228 + ty], [30, -190 + ty], [24, -176 + ty], [-12, -214 + ty]]), 'body', { lift: 0.8 }); // arm forward
}
export function mortarCrew(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'olive', ...o });
  const g = 560, bx = 470;
  fig(P, M, 250, g, 1.0, true); fig(P, M, 760, g, 1.0, false); fig(P, M, 160, g, 0.95, true);
  P([[bx - 70, g - 14], [bx + 70, g - 14], [bx + 86, g], [bx - 86, g]], 'metal', { lift: 0.9 }); M(ng(bx, g - 8, 30, 8, 8), 'ink'); // baseplate
  P(bar(bx + 70, g - 150, bx + 170, g - 6, 8), 'ink', { lift: 0.5 }); P(bar(bx + 70, g - 150, bx - 20, g - 6, 8), 'ink', { lift: 0.5 }); P(R(bx + 36, g - 170, 70, 26), 'metal', { lift: 0.6 }); // bipod and elevating gear
  P(bar(bx, g - 16, bx + 120, g - 330, 30), 'dark', { lift: 0.7 }); P(bar(bx + 4, g - 40, bx + 116, g - 316, 14), 'metal', { lift: 0.4 }); P(R(bx + 106, g - 346, 28, 22), 'ink', { lift: 0.4 }); // tube
  P(bar(bx - 50, g - 340, bx + 100, g - 352, 6), 'ink', { lift: 0.2 }); // sight
  P(bar(300, g - 220, 460, g - 300, 12), 'light', { lift: 0.5 }); P([[456, g - 308], [480, g - 296], [458, g - 282]], 'ink', { lift: 0.2 }); // round being loaded
  P(R(610, g - 70, 80, 70), 'rust', { lift: 0.8 }); M(R(618, g - 56, 64, 8), 'gold'); P(bar(620, g - 70, 626, g - 100, 18), 'light', { lift: 0.5 }); P(bar(650, g - 70, 656, g - 100, 18), 'light', { lift: 0.5 }); // ammo crate and rounds
  return p.svg(seed);
}

/* MRAP: tall slab-sided angular hull on a raised chassis, V-hull belly, wheel arches, small thick windows, remote weapon station */
export function mrapTall(seed, o = {}) {
  const { p, P, M, camo } = mk(seed, LAND, { palette: 'olive', ...o });
  P([[130, 326], [880, 326], [830, 366], [180, 366]], 'dark', { lift: 0.7 }); // V-hull belly, high off the ground
  const hull = [[130, 326], [130, 170], [190, 132], [520, 126], [640, 136], [780, 232], [880, 262], [884, 326]]; P(hull, 'body', { lift: 1.1 }); camo(hull, ['camoA', 'camoB'], 3, 50);
  M([[640, 140], [778, 234], [880, 264], [884, 326], [650, 326]], 'dark'); // sloped bonnet plate
  M([[560, 150], [640, 152], [700, 206], [560, 206]], 'glass'); for (let i = 0; i < 3; i++) M(R(210 + i * 108, 160, 70, 44), 'glass'); M(bar(136, 262, 880, 262, 5), 'ink'); M(bar(500, 150, 500, 326, 4), 'ink'); M(bar(330, 150, 330, 326, 4), 'ink');
  P(R(300, 86, 130, 40), 'dark', { lift: 0.9 }); M(R(312, 94, 36, 14), 'glass'); P(bar(400, 104, 540, 100, 12), 'ink', { lift: 0.5 }); // remote weapon station
  P(bar(180, 132, 170, 50, 4), 'ink', { lift: 0.3 }); P(bar(220, 132, 226, 60, 4), 'ink', { lift: 0.3 });
  [[260, 408], [760, 408]].forEach(([x, y]) => { M(spline([[x - 92, 334], [x - 84, 280], [x, 262], [x + 84, 280], [x + 92, 334]], true, 4), 'ink'); P(bar(x - 60, 322, x + 60, 322, 12), 'metal', { lift: 0.4 }); tyre(P, M, x, y - 6, 60); });
  P(ng(150, 270, 34, 34, 12), 'rubber', { lift: 0.5 });
  return p.svg(seed);
}

/* Anti-aircraft gun: low tracked chassis, open gun cradle on a ring mount, twin long barrels with jackets, radar dish and sight on masts */
export function aaGunMount(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'grey', ...o });
  trackRun(P, M, 110, 890, 330, 400, 30, 7, 366);
  P([[120, 334], [120, 280], [170, 262], [770, 262], [860, 306], [880, 334]], 'body', { lift: 1 }); M(R(150, 300, 600, 6), 'dark');
  P(R(360, 228, 260, 34), 'dark', { lift: 0.8 }); M(R(370, 240, 240, 5), 'light'); // ring mount
  P([[380, 228], [386, 150], [420, 132], [560, 132], [600, 160], [604, 228]], 'body', { lift: 1.2 }); M(R(430, 148, 90, 36), 'glass'); // open cradle
  P(bar(580, 170, 1010, 140, 18), 'metal', { lift: 0.8 }); P(bar(580, 200, 1010, 172, 18), 'metal', { lift: 0.8 }); P(bar(600, 168, 800, 150, 34), 'dark', { lift: 0.6 }); P(bar(600, 198, 800, 182, 34), 'dark', { lift: 0.6 });
  P(R(1000, 120, 26, 40), 'ink', { lift: 0.4 }); P(R(1000, 152, 26, 40), 'ink', { lift: 0.4 });
  P(R(404, 108, 44, 28), 'rust', { lift: 0.6 }); P(R(404, 76, 44, 28), 'rust', { lift: 0.6 }); // ammo drums
  P(bar(500, 132, 500, 58, 8), 'ink', { lift: 0.3 }); P(spline([[444, 56], [500, 32], [556, 56], [500, 64]], true, 4), 'light', { lift: 0.8 }); // radar dish
  P(bar(560, 132, 566, 96, 6), 'ink', { lift: 0.3 }); P(R(546, 76, 44, 26), 'dark', { lift: 0.6 }); M(R(576, 82, 10, 14), 'glass'); M(ng(240, 320, 10, 10, 8), 'accent');
  return p.svg(seed);
}

/* Laser air defence: 8x8 truck, stabilised rotating turntable, big emitter barrel with a bright aperture, separate tracking optics on a mast */
export function laserDefence(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'ghost', ...o });
  lorry(p, P, M, p.camoClip, [210, 330, 800]);
  P(R(150, 200, 520, 130), 'body', { lift: 1 }); for (let i = 0; i < 4; i++) M(R(170 + i * 120, 220, 90, 22), 'glass'); M(R(170, 290, 480, 8), 'dark'); // power/cooling module
  P(R(300, 176, 240, 28), 'dark', { lift: 0.8 }); M(R(314, 186, 212, 5), 'light'); // turntable
  P(spline([[330, 176], [340, 118], [420, 92], [500, 108], [520, 176]], true, 4), 'body', { lift: 1.3 }); M(R(360, 130, 50, 22), 'dark'); // gimbal housing
  P(bar(470, 136, 760, 100, 52), 'dark', { lift: 0.9 }); P(bar(690, 108, 840, 90, 64), 'metal', { lift: 0.8 }); P(ng(844, 88, 30, 38, 12), 'ink', { lift: 0.4 }); M(ng(846, 88, 20, 28, 10), 'glass'); M(ng(848, 88, 9, 14, 8), 'light'); // emitter + aperture
  P(bar(380, 92, 380, 40, 8), 'ink', { lift: 0.3 }); P(R(350, 18, 70, 28), 'dark', { lift: 0.7 }); M(ng(416, 32, 9, 9, 8), 'glass'); // tracking optics
  return p.svg(seed);
}

/* Infantry fighting vehicle: long raised troop compartment with firing ports and rear ramp, small autocannon turret forward */
export function ifvLong(seed, o = {}) {
  const { p, P, M, camo } = mk(seed, LAND, { palette: 'grey', ...o });
  trackRun(P, M, 100, 890, 330, 400, 32, 7, 364);
  const hull = [[110, 336], [110, 196], [170, 160], [610, 160], [740, 226], [870, 296], [890, 336]]; P(hull, 'body', { lift: 1 }); camo(hull, ['camoA', 'camoB'], 3, 50);
  for (let i = 0; i < 4; i++) M(R(200 + i * 100, 190, 54, 22), 'glass'); M(bar(200, 250, 700, 250, 5), 'dark'); P([[108, 336], [108, 200], [132, 200], [140, 336]], 'dark', { lift: 0.7 }); // firing ports, rear ramp
  P([[540, 160], [552, 116], [600, 98], [690, 98], [716, 120], [722, 160]], 'dark', { lift: 1.1 }); M(R(584, 110, 40, 14), 'glass'); // compact turret
  P(bar(710, 124, 850, 120, 14), 'metal', { lift: 0.6 }); P(R(560, 84, 50, 18), 'ink', { lift: 0.5 }); P(bar(300, 160, 290, 84, 4), 'ink', { lift: 0.3 }); M(ng(240, 320, 10, 10, 8), 'accent');
  return p.svg(seed);
}

/* Robot combat vehicle: low purpose-built chassis, no turret, sensor head on a mast, small remote weapon station */
export function robotChassis(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'ghost', ...o });
  trackRun(P, M, 120, 880, 338, 400, 22, 7, 378);
  P([[140, 346], [140, 296], [190, 270], [700, 270], [850, 318], [860, 346]], 'body', { lift: 1 }); M([[700, 274], [846, 320], [770, 324], [700, 300]], 'dark'); M(R(300, 298, 220, 8), 'glass');
  for (let i = 0; i < 4; i++) P(R(190 + i * 110, 282, 90, 20), 'dark', { lift: 0.5 });
  P(bar(660, 270, 660, 196, 12), 'ink', { lift: 0.4 }); P(R(612, 140, 150, 60), 'dark', { lift: 1 }); [[640, 170], [684, 170], [728, 170]].forEach(([x, y], i) => { M(ng(x, y, 15, 15, 10), 'glass'); M(ng(x, y, 6, 6, 6), i == 1 ? 'accent' : 'ink'); });
  P(R(250, 222, 120, 50), 'dark', { lift: 1 }); P(bar(360, 244, 470, 240, 12), 'metal', { lift: 0.5 }); M(R(262, 232, 40, 12), 'glass'); P(R(190, 240, 50, 32), 'body', { lift: 0.8 });
  P(bar(420, 270, 410, 200, 4), 'ink', { lift: 0.3 }); return p.svg(seed);
}

/* Missile launcher: 8x8 truck with the missile raised on an erector cradle (hinged at the rear, hydraulic ram under it) */
export function missileErect(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'sand', ...o });
  lorry(p, P, M, p.camoClip, [180, 290, 400, 800]);
  P(R(110, 290, 110, 44), 'dark', { lift: 0.8 }); // hinge block
  P(bar(190, 316, 610, 152, 20), 'dark', { lift: 0.7 }); P(bar(400, 330, 470, 236, 14), 'metal', { lift: 0.5 }); // cradle rail, ram
  P([[186, 282], [150, 240], [244, 262]], 'dark', { lift: 0.6 }); P([[170, 316], [140, 356], [236, 326]], 'dark', { lift: 0.6 }); // fins
  P(bar(180, 298, 620, 126, 46), 'light', { lift: 0.9 }); P([[610, 104], [630, 146], [706, 90]], 'ink', { lift: 0.4 }); M(bar(330, 266, 338, 214, 8), 'accent'); M(bar(480, 206, 488, 154, 8), 'accent');
  P(bar(300, 306, 306, 262, 10), 'dark', { lift: 0.4 }); P(bar(520, 244, 526, 192, 10), 'dark', { lift: 0.4 }); return p.svg(seed);
}

/* Long-range air defence: tracked carrier, a rank of separate round canisters on an elevated frame, radar kept on its own mast on the cab */
export function samCans(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'olive', ...o });
  trackRun(P, M, 100, 890, 330, 400, 32, 8, 364);
  P([[110, 334], [110, 266], [160, 248], [800, 248], [870, 306], [884, 334]], 'body', { lift: 1 }); M(R(130, 300, 600, 6), 'dark');
  P([[690, 250], [700, 168], [760, 146], [830, 170], [866, 250]], 'body', { lift: 1.2 }); M(R(724, 166, 84, 36), 'glass'); // cab
  P(bar(790, 150, 790, 70, 8), 'ink', { lift: 0.3 }); P([[740, 40], [820, 30], [830, 88], [750, 96]], 'dark', { lift: 0.9 }); M(R(756, 50, 54, 34), 'glass'); // radar panel on its own mast
  P(R(180, 226, 150, 26), 'dark', { lift: 0.8 }); P(bar(300, 232, 420, 150, 20), 'metal', { lift: 0.5 });
  const px = 230, py = 232, d = [0.857, -0.515], n = [0.515, 0.857], L = 470;
  for (let k = 0; k < 3; k++) { const ox = n[0] * k * 40 - 20, oy = n[1] * k * 40 - 30; P(bar(px + ox, py + oy, px + ox + d[0] * L, py + oy + d[1] * L, 36), k % 2 ? 'body' : 'metal', { lift: 0.9 }); M(ng(px + ox + d[0] * L, py + oy + d[1] * L, 12, 17, 10), 'ink'); M(ng(px + ox + d[0] * L, py + oy + d[1] * L, 6, 9, 8), 'rust'); M(bar(px + ox + d[0] * 180, py + oy + d[1] * 180, px + ox + d[0] * 188, py + oy + d[1] * 188, 38), 'dark'); }
  M(ng(240, 320, 10, 10, 8), 'accent'); return p.svg(seed);
}

export const redrawLand2 = (list) => { const swap = { railgun: railgun, spg: spgTracked, mlrs: rocketTubes, mortar: mortarCrew, mrap: mrapTall, aag: aaGunMount, lad: laserDefence, ifv: ifvLong, robot: robotChassis, tel: missileErect, sam: samCans }; return list.map((e) => (swap[e.id] ? { ...e, fn: swap[e.id] } : e)); };
