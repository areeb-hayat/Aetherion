// Fix round 2: remaining tanks, wheeled carrier, howitzer, attack helicopter, submarines, drone warship, amphibious ship.
import { R, bar, ng, spline } from './paper.mjs';
import { mk, LAND, AIR, NAV, SUB, trackRun } from './units.mjs';
import { clipTo } from './paper.mjs';
import { tyre } from './land3.mjs';

const boot = (M, hp, y) => M(clipTo([[0, y - 12], [1060, y - 12], [1060, y + 40], [0, y + 40]], hp), 'rust');

/* MBT: continuous long barrel through a defined mantlet, wedge turret seated on the hull ring, skirts, sights */
export function mbt2(seed, o = {}) {
  const { p, P, M, camo } = mk(seed, LAND, { palette: 'olive', ...o });
  trackRun(P, M, 100, 890, 330, 400, 34, 7, 364);
  const hull = [[110, 338], [110, 270], [170, 246], [700, 246], [880, 322], [890, 338]]; P(hull, 'body', { lift: 1 }); camo(hull, ['camoA', 'camoB'], 3, 60); M([[704, 250], [870, 322], [800, 326], [690, 290]], 'dark');
  P([[170, 330], [170, 296], [860, 296], [860, 330]], 'dark', { lift: 0.5 }); for (let i = 0; i < 7; i++) M(bar(210 + i * 95, 298, 210 + i * 95, 328, 3), 'ink'); // side skirt
  P(R(340, 238, 300, 14), 'dark', { lift: 0.6 }); // turret ring
  const tu = [[330, 240], [344, 172], [410, 134], [560, 134], [640, 172], [654, 240]]; P(tu, 'body', { lift: 1.3 }); camo(tu, ['camoA', 'camoB'], 2, 50); M([[560, 138], [636, 174], [648, 236], [570, 236]], 'dark');
  P([[620, 160], [676, 156], [682, 232], [626, 238]], 'dark', { lift: 1 }); M(R(632, 172, 40, 8), 'light'); // mantlet
  P(bar(672, 196, 1040, 192, 20), 'metal', { lift: 0.8 }); P(bar(740, 194, 830, 193, 28), 'dark', { lift: 0.6 }); P(R(1026, 182, 16, 24), 'ink', { lift: 0.4 }); // barrel, bore evacuator, muzzle
  P(ng(430, 126, 26, 12, 10), 'dark', { lift: 0.8 }); P(bar(430, 118, 470, 108, 7), 'ink', { lift: 0.3 }); P(R(520, 114, 40, 20), 'glass', { lift: 0.8 }); P(bar(380, 134, 372, 60, 4), 'ink', { lift: 0.3 }); P(bar(404, 134, 400, 70, 4), 'ink', { lift: 0.3 });
  for (let i = 0; i < 3; i++) M(R(346 + i * 10, 190 + i * 0, 6, 14), 'ink');
  return p.svg(seed);
}

/* Cast-turret tank: big rounded cast dome, bulged round mantlet, smooth sloped hull, no upper boxes */
export function cast2(seed, o = {}) {
  const { p, P, M, camo } = mk(seed, LAND, { palette: 'olive', ...o });
  trackRun(P, M, 100, 890, 336, 400, 34, 7, 366);
  const hull = [[110, 342], [110, 290], [190, 258], [700, 258], [860, 322], [884, 342]]; P(hull, 'body', { lift: 1 }); camo(hull, ['camoA', 'camoB'], 3, 60); M([[704, 262], [856, 322], [780, 328]], 'dark');
  const tu = spline([[240, 258], [236, 200], [296, 140], [420, 108], [540, 126], [610, 180], [630, 258]], true, 5); P(tu, 'body', { lift: 1.4, k: 0.6 }); camo(tu, ['camoA', 'camoB'], 2, 60);
  M(spline([[262, 250], [262, 206], [320, 160], [420, 130]], false, 4), 'light'); // soft highlight along the dome
  P(ng(618, 204, 44, 48, 14), 'dark', { lift: 1 }); M(ng(630, 204, 22, 30, 10), 'ink'); // integrated round mantlet
  P(bar(640, 204, 1010, 198, 18), 'metal', { lift: 0.8 }); P(R(996, 190, 16, 24), 'ink', { lift: 0.4 });
  P(spline([[360, 112], [376, 88], [420, 84], [436, 112]], true, 4), 'dark', { lift: 0.9 }); P(bar(400, 88, 440, 74, 7), 'ink', { lift: 0.3 }); P(bar(320, 148, 316, 70, 4), 'ink', { lift: 0.3 });
  return p.svg(seed);
}

/* Unmanned-turret tank: small low remote turret, big optical ball on a mast, APS tubes on the hull */
export function futureTank2(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'ghost', ...o });
  trackRun(P, M, 100, 890, 330, 400, 32, 7, 364);
  const hull = [[110, 338], [110, 260], [170, 224], [700, 224], [880, 318], [890, 338]]; P(hull, 'body', { lift: 1 }); M([[704, 228], [872, 318], [800, 322], [690, 276]], 'dark'); M(R(180, 270, 480, 8), 'glass');
  for (let i = 0; i < 4; i++) P(bar(240 + i * 60, 226, 252 + i * 60, 190, 12), 'dark', { lift: 0.4 }); // APS tubes
  P([[420, 226], [430, 186], [490, 172], [610, 172], [640, 190], [650, 226]], 'dark', { lift: 1.1 }); M(R(520, 182, 70, 10), 'glass'); // compact turret
  P(bar(640, 192, 1020, 188, 16), 'metal', { lift: 0.7 }); P(bar(640, 212, 760, 210, 8), 'ink', { lift: 0.4 }); // gun + coax
  P(bar(340, 224, 340, 150, 8), 'ink', { lift: 0.3 }); P(ng(340, 138, 20, 20, 10), 'dark', { lift: 0.9 }); M(ng(346, 138, 9, 9, 8), 'glass'); M(ng(350, 138, 3, 3, 6), 'accent'); // optical ball
  P(R(430, 150, 60, 22), 'body', { lift: 0.8 }); M(R(438, 156, 22, 8), 'glass');
  return p.svg(seed);
}

/* Wheeled carrier: separate low cab and tall troop compartment with a seam, wheel arches, four big tyres */
export function wheeled2(seed, o = {}) {
  const { p, P, M, camo } = mk(seed, LAND, { palette: 'sand', ...o });
  P([[100, 340], [920, 340], [900, 366], [120, 366]], 'dark', { lift: 0.7 });
  const troop = [[100, 340], [100, 190], [150, 150], [520, 150], [540, 340]]; P(troop, 'body', { lift: 1.1 }); camo(troop, ['camoA', 'camoB'], 3, 50);
  const cab = [[540, 340], [540, 214], [600, 184], [720, 184], [870, 270], [920, 340]]; P(cab, 'body', { lift: 1.3 }); camo(cab, ['camoA', 'camoB'], 2, 50);
  M(bar(540, 150, 540, 340, 6), 'ink'); M([[580, 200], [716, 200], [800, 262], [580, 262]], 'glass'); for (let i = 0; i < 3; i++) M(R(180 + i * 100, 196, 50, 30), 'glass'); M(R(120, 270, 380, 8), 'dark');
  P(R(260, 112, 120, 42), 'dark', { lift: 0.9 }); P(bar(350, 128, 470, 124, 10), 'ink', { lift: 0.5 }); M(R(272, 122, 36, 14), 'glass'); P(bar(200, 150, 196, 70, 4), 'ink', { lift: 0.3 });
  [[210, 394], [340, 394], [650, 394], [790, 394]].forEach(([x, y]) => { M(spline([[x - 62, 346], [x - 56, 312], [x, 300], [x + 56, 312], [x + 62, 346]], true, 4), 'ink'); tyre(P, M, x, y - 4, 48); });
  return p.svg(seed);
}

/* Towed howitzer: split trails (both visible), breech and recoil cylinders, shield, long level barrel, big wheel */
export function howitzer2(seed, o = {}) {
  const { p, P, M } = mk(seed, LAND, { palette: 'olive', ...o });
  P(bar(480, 352, 150, 398, 16), 'dark', { lift: 0.5 }); P([[110, 388], [160, 380], [172, 414], [120, 422]], 'metal', { lift: 0.4 }); // far trail leg
  P(bar(490, 374, 110, 430, 20), 'body', { lift: 0.8 }); P([[66, 418], [124, 408], [140, 446], [76, 452]], 'metal', { lift: 0.6 }); // near trail leg + spade
  P([[420, 340], [420, 290], [520, 262], [650, 270], [660, 340]], 'body', { lift: 1.2 }); M([[434, 292], [520, 268], [640, 276], [648, 332]], 'camoA'); // carriage
  P(R(400, 230, 120, 60), 'dark', { lift: 0.9 }); M(R(412, 242, 60, 12), 'light'); P(R(380, 246, 30, 36), 'ink', { lift: 0.5 }); // breech block
  P(bar(520, 262, 1010, 244, 22), 'metal', { lift: 0.8 }); P(R(996, 224, 40, 40), 'ink', { lift: 0.4 }); M(R(1006, 230, 6, 28), 'dark'); M(R(1018, 230, 6, 28), 'dark');
  P(bar(540, 212, 840, 204, 14), 'dark', { lift: 0.6 }); P(bar(540, 296, 800, 286, 12), 'dark', { lift: 0.6 }); // recoil cylinders above and below
  P([[640, 340], [640, 120], [716, 106], [746, 340]], 'dark', { lift: 0.9 }); M([[652, 136], [706, 126], [730, 330], [660, 330]], 'camoA'); M(ng(694, 250, 10, 10, 6), 'ink');
  tyre(P, M, 560, 394, 56); P(bar(560, 340, 560, 380, 24), 'dark', { lift: 0.4 });
  return p.svg(seed);
}

/* Attack helicopter: tandem cockpits, mast and hub with thin rotor, tail boom, fin and tail rotor, stub wing with pod and missiles, chin gun, gear */
export function apache2(seed, o = {}) {
  const { p, P, M, camo } = mk(seed, AIR, { palette: 'green', ...o });
  P([[330, 292], [330, 324], [100, 312], [70, 290], [100, 282]], 'body', { lift: 1 }); // tail boom
  P([[130, 302], [70, 184], [116, 176], [176, 292]], 'dark', { lift: 0.9 }); M(ng(100, 232, 8, 8, 6), 'accent'); // fin
  P(ng(72, 226, 7, 44, 8), 'ink', { lift: 0.3 }); P(ng(72, 226, 3, 3, 6), 'metal', { lift: 0 }); P(bar(60, 296, 100, 330, 6), 'ink', { lift: 0.3 }); P(ng(100, 338, 11, 11, 8), 'rubber', { lift: 0.6 }); // tail rotor, tail wheel
  P([[420, 244], [570, 230], [584, 262], [420, 274]], 'dark', { lift: 0.8 }); M(R(440, 246, 50, 8), 'ink'); // engine nacelle
  const fus = spline([[250, 302], [300, 262], [440, 244], [630, 252], [740, 286], [800, 322], [720, 352], [430, 362], [300, 346]], true, 5); P(fus, 'body', { lift: 1.2, k: 0.6 }); camo(fus, ['camoA', 'camoB'], 3, 60);
  P(spline([[560, 256], [586, 208], [640, 204], [668, 256]], true, 4), 'glass', { lift: 0.9 }); M(bar(618, 208, 618, 256, 4), 'dark'); // rear (pilot) cockpit, raised
  P(spline([[672, 300], [690, 262], [752, 264], [790, 312]], true, 4), 'glass', { lift: 0.9 }); // front (gunner) cockpit
  P(bar(480, 244, 480, 190, 14), 'ink', { lift: 0.4 }); P(R(450, 178, 60, 16), 'dark', { lift: 0.9 }); P(bar(180, 182, 790, 170, 8), 'ink', { lift: 0.3 }); P(bar(280, 190, 700, 182, 4), 'dark', { lift: 0.2 }); // mast, hub, rotor
  P(R(440, 328, 170, 12), 'dark', { lift: 0.8 }); P(R(446, 342, 150, 28), 'metal', { lift: 0.7 }); [0, 1, 2].forEach((i) => M(bar(452 + i * 44, 346, 452 + i * 44, 366, 3), 'ink')); P(bar(580, 356, 640, 362, 7), 'ink', { lift: 0.3 }); // stub wing, rocket pod, missile
  P(bar(780, 340, 850, 372, 10), 'ink', { lift: 0.4 }); P(ng(786, 346, 14, 14, 8), 'dark', { lift: 0.7 }); // chin cannon
  P(bar(730, 346, 738, 420, 8), 'ink', { lift: 0.3 }); P(ng(738, 428, 13, 13, 8), 'rubber', { lift: 0.6 }); P(bar(430, 352, 410, 420, 8), 'ink', { lift: 0.3 }); P(ng(408, 428, 15, 15, 8), 'rubber', { lift: 0.6 }); // landing gear
  M(ng(520, 304, 10, 10, 8), 'accent');
  return p.svg(seed);
}

const subHull = (x0, x1, cy, hh, hump = 0) => { const top = [], bot = []; for (let i = 0; i <= 22; i++) { const t = i / 22, x = x0 + t * (x1 - x0), h = hh * Math.pow(Math.sin(Math.min(Math.max(t, 0.02), 0.98) * Math.PI), 0.55) * (t < 0.3 ? 0.9 + t : 1); const hb = hump * Math.exp(-Math.pow((t - 0.5) / 0.2, 2)); top.push([x, cy - h - hb]); bot.unshift([x, cy + h * 0.92]); } return spline([...top, ...bot], true, 3); };

/* Attack submarine: fine bow taper, swept fin-shaped sail with sail planes, X stern planes, shrouded prop */
export function ssn2(seed, o = {}) {
  const { p, P, M } = mk(seed, SUB, { palette: 'black', ...o });
  const cy = 360;
  P([[170, cy], [70, cy - 90], [124, cy - 94], [240, cy - 30]], 'dark', { lift: 0.8 }); P([[170, cy], [70, cy + 90], [124, cy + 94], [240, cy + 30]], 'dark', { lift: 0.8 });
  const hp = subHull(110, 1000, cy, 50); P(hp, 'body', { lift: 1.2 }); boot(M, hp, cy + 10);
  P([[510, cy - 40], [520, cy - 96], [550, cy - 106], [640, cy - 106], [664, cy - 80], [670, cy - 40]], 'body', { lift: 1.3 }); P(bar(560, cy - 62, 640, cy - 64, 8), 'dark', { lift: 0.6 }); // sail with planes
  P(bar(580, cy - 106, 576, cy - 150, 5), 'ink', { lift: 0.3 }); P(bar(618, cy - 106, 620, cy - 140, 4), 'ink', { lift: 0.3 });
  P([[108, cy - 14], [60, cy - 22], [60, cy + 22], [108, cy + 14]], 'metal', { lift: 0.4 }); P(R(48, cy - 30, 14, 60), 'ink', { lift: 0.3 }); // prop shroud
  M(bar(260, cy - 20, 940, cy - 20, 3), 'light'); return p.svg(seed);
}

/* Ballistic missile submarine: long fat hull whose back swells into a hump of missile hatches, forward sail */
export function ssbn2(seed, o = {}) {
  const { p, P, M } = mk(seed, SUB, { palette: 'navy', ...o });
  const cy = 372;
  P([[170, cy], [66, cy - 96], [124, cy - 100], [240, cy - 34]], 'dark', { lift: 0.8 }); P([[170, cy], [66, cy + 96], [124, cy + 100], [240, cy + 34]], 'dark', { lift: 0.8 });
  const hp = subHull(104, 1010, cy, 66, 26); P(hp, 'body', { lift: 1.2 }); boot(M, hp, cy + 12);
  for (let i = 0; i < 8; i++) { M(ng(290 + i * 62, cy - 86 + Math.abs(i - 3.5) * 2, 18, 5, 8), 'ink'); M(bar(262 + i * 62, cy - 84, 266 + i * 62, cy - 62, 2), 'dark'); } // hatch divisions on the hump
  P([[744, cy - 60], [752, cy - 116], [782, cy - 128], [850, cy - 128], [872, cy - 100], [876, cy - 60]], 'body', { lift: 1.3 }); P(bar(786, cy - 84, 850, cy - 86, 8), 'dark', { lift: 0.6 }); P(bar(812, cy - 128, 808, cy - 170, 5), 'ink', { lift: 0.3 });
  P([[108, cy - 16], [56, cy - 24], [56, cy + 24], [108, cy + 16]], 'metal', { lift: 0.4 }); P(R(44, cy - 34, 14, 68), 'ink', { lift: 0.3 }); return p.svg(seed);
}

/* Unmanned submarine: compact AUV, no sail, sensor dome nose, side-scan strips, cruciform fins in a ring duct */
export function uuv2(seed, o = {}) {
  const { p, P, M } = mk(seed, SUB, { palette: 'grey', ...o });
  const cy = 362;
  P([[220, cy], [150, cy - 66], [194, cy - 66], [270, cy - 22]], 'dark', { lift: 0.8 }); P([[220, cy], [150, cy + 66], [194, cy + 66], [270, cy + 22]], 'dark', { lift: 0.8 });
  const hp = subHull(150, 900, cy, 36); P(hp, 'body', { lift: 1.2 }); boot(M, hp, cy + 6);
  P(ng(870, cy, 30, 28, 12), 'glass', { lift: 0.8 }); M(ng(876, cy - 4, 10, 8, 8), 'light'); // sensor dome
  for (let i = 0; i < 3; i++) M(R(400 + i * 110, cy - 14, 80, 8), 'glass'); M(bar(340, cy + 4, 800, cy + 4, 3), 'dark'); M(R(560, cy - 40, 6, 12), 'ink'); P(bar(600, cy - 32, 600, cy - 66, 4), 'ink', { lift: 0.3 }); M(ng(600, cy - 68, 5, 5, 6), 'accent'); // payload bands, antenna
  P(spline([[150, cy - 24], [110, cy - 30], [110, cy + 30], [150, cy + 24]], true, 4), 'metal', { lift: 0.5 }); M(ng(118, cy, 4, 22, 8), 'ink'); // ducted propulsor
  return p.svg(seed);
}

/* Drone warship: low faceted trimaran-like hull, no bridge, radome sensor enclosure on a short mast, flush VLS, remote gun */
export function drone2(seed, o = {}) {
  const { p, P, M } = mk(seed, NAV, { palette: 'haze', ...o });
  const hp = [[50, 384], [140, 354], [880, 346], [1010, 330], [960, 400], [70, 400]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 392);
  P([[230, 354], [250, 322], [700, 322], [740, 350]], 'dark', { lift: 0.9 }); M(R(300, 330, 340, 6), 'glass'); // low faceted deckhouse
  for (let i = 0; i < 6; i++) M(R(300 + i * 52, 340, 34, 10), 'ink'); // flush VLS cells
  P(bar(500, 322, 500, 280, 10), 'ink', { lift: 0.3 }); P(ng(500, 262, 40, 36, 14), 'light', { lift: 1 }); M(ng(512, 252, 14, 12, 8), 'glass'); // radome sensor enclosure
  P(bar(340, 322, 340, 290, 6), 'ink', { lift: 0.3 }); P(R(318, 282, 46, 10), 'dark', { lift: 0.6 }); M(ng(340, 287, 4, 4, 6), 'accent');
  P(R(810, 324, 60, 26), 'dark', { lift: 0.8 }); P(bar(860, 332, 930, 330, 8), 'metal', { lift: 0.5 }); // remote gun
  M(R(0, 402, 1030, 12), 'light'); return p.svg(seed);
}

/* Amphibious assault ship: full-length flat deck, offset starboard island, deep hull, open stern well-deck gate, helicopters on deck */
export function lhd2(seed, o = {}) {
  const { p, P, M } = mk(seed, NAV, { palette: 'steel', ...o });
  const hp = [[30, 372], [50, 336], [950, 332], [1020, 312], [970, 404], [40, 404]]; P(hp, 'body', { lift: 1 }); boot(M, hp, 396);
  P([[34, 400], [34, 346], [150, 346], [150, 400]], 'ink', { lift: 0.5 }); M(R(48, 362, 90, 30), 'dark'); M(bar(48, 354, 138, 354, 4), 'light'); // open stern well-deck
  for (let i = 0; i < 22; i++) M(R(180 + i * 34, 362, 10, 8), 'glass');
  P([[10, 322], [1040, 308], [1040, 334], [10, 340]], 'dark', { lift: 0.9 }); M(R(24, 316, 1000, 5), 'light'); M(bar(30, 328, 1020, 322, 4), 'ink');
  const isl = [[700, 316], [706, 262], [740, 244], [830, 244], [850, 262], [856, 316]]; P(isl, 'body', { lift: 1.3 }); M(R(718, 262, 120, 10), 'glass'); P([[722, 244], [730, 196], [790, 184], [820, 196], [830, 244]], 'body', { lift: 1.4 }); M(R(740, 204, 70, 8), 'glass');
  P(bar(780, 186, 782, 110, 9), 'ink', { lift: 0.4 }); P(R(748, 98, 70, 10), 'dark', { lift: 0.8 }); P(ng(820, 126, 20, 8, 8), 'light', { lift: 0.8 }); P(bar(836, 250, 846, 214, 6), 'ink', { lift: 0.3 });
  [[260, 1], [400, 0], [540, 1]].forEach(([x, f]) => { P([[x, 316], [x + 8, 296], [x + 80, 296], [x + 100, 316]], f ? 'light' : 'dark', { lift: 0.7 }); P(bar(x + 10, 298, x + 90, 288, 6), 'ink', { lift: 0.2 }); P(bar(x + 50, 296, x + 50, 282, 6), 'ink', { lift: 0.2 }); });
  M(R(0, 402, 1040, 12), 'light'); return p.svg(seed);
}

export const redrawFix2 = (list) => { const swap = { mbt: mbt2, cast: cast2, ftank: futureTank2, apc: wheeled2, howitzer: howitzer2, apache: apache2, ssn: ssn2, ssbn: ssbn2, uuv: uuv2, dws: drone2, lhd: lhd2 }; return list.map((e) => (swap[e.id] ? { ...e, fn: swap[e.id] } : e)); };
