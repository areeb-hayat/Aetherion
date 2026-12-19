/**
 * PAPER ART — developments and units drawn in the terrain's own language: flat cut paper, one ink outline, one hard
 * shadow (the same offset the contour steps cast, config/mapArt CONTOUR.side), colours only from config/tokens `theme`.
 * No gradients, no iso extrusion, no glow. A building is a few flat cards (front + a darker side strip); a unit is a
 * paper standee: a card with the unit's silhouette, a base strip on the ground and a cast shadow.
 *
 * Model space: origin = ground centre, x right, y DOWN (screen), a drawing is about 90 wide and at most ~64 tall.
 * Everything is plain data (Shape[]), so the same drawing serves the map (WorksLayer), the cards and the build menu.
 */
import { theme } from '@/config/tokens';
import { UNIT_ICON_BODY } from '@/ui/kit/unitIcons';

/** Map ink: the dark outline colour, the same in both themes (the map's borders stay dark at night). */
export const INK = theme.day.ink;
/** The hard shadow every drawing casts on the ground (right and down, like the contour steps). */
export const SHADOW = { dx: 3, dy: 4, opacity: 0.2 };

const T = theme.day;
/** Paper tones: the theme palette only. */
export const TONE = {
  P: T.panel, S: T.hair, T: T.header, G: T.action, E: T.good, R: T.war, L: T.info, D: T.muted, K: T.ink,
} as const;
export type Tone = keyof typeof TONE;

const mix = (hex: string, k: number): string => {
  const a = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), b = [1, 3, 5].map((i) => parseInt(INK.slice(i, i + 2), 16));
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
};
const lift = (hex: string, k: number): string => {
  const a = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${a.map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('')}`;
};

export type Pt = [number, number];
/** One flat card. `c` a tone; `k` > 0 darkens it toward ink (a side face), < 0 lightens; `ns` casts no shadow (flat ground sheets). */
export interface Shape { p: Pt[]; c: Tone; k?: number; ns?: boolean; dash?: boolean; open?: boolean }

export const R = (x0: number, y0: number, x1: number, y1: number, c: Tone, k?: number, ns?: boolean): Shape => ({ p: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], c, k, ns });
export const Pg = (p: Pt[], c: Tone, k?: number, ns?: boolean): Shape => ({ p, c, k, ns });
/** A box standing on y1: front card plus a darker strip for its right side (y0 is the top). */
export const B = (x0: number, y0: number, x1: number, y1: number, c: Tone, side = 3): Shape[] => [
  { p: [[x1, y0 - side * 0.6], [x1 + side, y0 - side * 0.6 - side * 0.5], [x1 + side, y1 - side * 0.5], [x1, y1]], c, k: 0.3 },
  R(x0, y0, x1, y1, c),
];
/** A gabled roof over x0..x1 sitting at y. */
export const roof = (x0: number, x1: number, y: number, rise: number, c: Tone): Shape => Pg([[x0 - 2, y], [(x0 + x1) / 2, y - rise], [x1 + 2, y]], c, 0.12);
const sh = (...a: (Shape | Shape[])[]): Shape[] => a.flat();
/** A flat striped field. */
const field = (x0: number, y0: number, x1: number, y1: number, a: Tone, b: Tone, n = 6): Shape[] => Array.from({ length: n }, (_, i) => R(x0, y0 + ((y1 - y0) * i) / n, x1, y0 + ((y1 - y0) * (i + 1)) / n, i % 2 ? b : a, 0, true));
/** A ground sheet: the tinted patch a development sits on. */
const patch = (c: Tone = 'T'): Shape => Pg([[-46, 2], [-38, -12], [38, -12], [46, 2], [38, 14], [-38, 14]], c, -0.35, true);
const tree = (x: number, y: number, s = 1): Shape[] => [R(x - 1.2, y - 4 * s, x + 1.2, y, 'D', 0.2), Pg([[x - 6 * s, y - 3 * s], [x, y - 17 * s], [x + 6 * s, y - 3 * s]], 'E', 0.1)];
const tank = (x: number, w: number, h: number, c: Tone = 'S'): Shape[] => sh(B(x, -h, x + w, -2, c), R(x - 1, -h - 3, x + w + 1, -h, c, 0.2));
const chimney = (x: number, h: number): Shape[] => sh(B(x, -h, x + 8, -2, 'T'), R(x - 1, -h, x + 9, -h + 5, 'R'));
const tower = (x: number, y: number, h: number, c: Tone = 'D'): Shape => Pg([[x - 8, y], [x - 1.2, y - h], [x + 1.2, y - h], [x + 8, y]], c, 0.15);
const crates = (x: number, y: number, c: Tone): Shape[] => sh(B(x, y - 12, x + 12, y, c, 2));

/** Developments by name. A name not listed falls back by its family below. */
const DRAW: Record<string, () => Shape[]> = {
  'Oil field': () => sh(patch('S'), tower(-24, -2, 50), R(-33, -26, -15, -23, 'D'), R(-30, -14, -18, -11, 'D'), R(-26, -52, -22, -48, 'R'), tank(2, 20, 22), tank(14, 16, 16, 'T'), R(-8, 2, 38, 5, 'D', 0, true)),
  'Gas works': () => sh(patch('S'), tank(-36, 22, 30), tank(-10, 22, 30), R(-40, 4, 30, 8, 'G', 0, true), B(22, -24, 38, -2, 'T'), roof(22, 38, -24, 8, 'R')),
  'Coal mine': () => mine('K'), 'Iron mine': () => mine('R'), 'Gold mine': () => mine('G'), 'Uranium mine': () => mine('E'),
  'Wheat farm': () => farm('G', 'T'), Plantation: () => farm('E', 'S'), 'Rice paddies': () => sh(field(-44, -10, 44, 14, 'L', 'E', 6), hut(-40)),
  Ranch: () => sh(field(-44, -6, 44, 14, 'E', 'S', 4), barn(-40), fence(-6, 40), R(6, -9, 18, -3, 'P'), R(20, -7, 30, -2, 'T')),
  'Fishing harbour': () => sh(patch('L'), R(-44, 0, 44, 8, 'L', 0, true), hut(-38), R(-8, -4, 8, 4, 'D'), boat(12, 'R'), boat(-12, 'G')),
  Sawmill: () => sh(patch('T'), ...[[-38, 4], [-28, 8], [-20, 2]].map(([x, y]) => tree(x, y)), B(-4, -22, 28, -2, 'D'), R(-6, -26, 30, -22, 'R'), R(-6, 2, 24, 5, 'T', 0, true), R(-4, 6, 22, 11, 'S', 0.2), R(-2, 11, 24, 16, 'T', 0.1)),
  Industry: () => sh(patch('S'), B(-40, -20, 24, -2, 'S'), [0, 1, 2, 3].map((i) => Pg([[-40 + i * 16, -20], [-40 + i * 16, -32], [-24 + i * 16, -20]], 'R', 0.05)), R(-38, -14, -30, -8, 'L'), R(-24, -14, -16, -8, 'L'), chimney(30, 50), chimney(34, 38)),
  'Rail hub': () => sh(R(-46, 6, 46, 9, 'D', 0, true), R(-46, 11, 46, 14, 'D', 0, true), B(-40, -18, 24, -2, 'T'), R(-42, -22, 26, -17, 'R'), B(16, -42, 30, -22, 'P'), roof(16, 30, -42, 8, 'D'), R(-34, -12, -24, -2, 'D'), R(-18, -12, -8, -2, 'D')),
  Fortification: () => fort(),
  Port: () => sh(patch('L'), R(-46, 2, 46, 9, 'S', 0, true), crates(-40, -2, 'R'), crates(-26, -2, 'G'), crates(-40, -14, 'L'), crane(14), B(-8, -14, 4, -2, 'T')),
  'River port': () => sh(patch('L'), R(-46, 2, 46, 8, 'S', 0, true), crane(-10), crates(14, -2, 'G'), boat(22, 'R')),
  Airfield: () => sh(Pg([[-46, 8], [40, -4], [46, -4], [-40, 12]], 'D', 0, true), Pg([[-30, 8], [-22, 6.7], [-22, 7.7], [-30, 9]], 'P', 0, true), B(-32, -20, -6, -2, 'S'), roof(-32, -6, -20, 10, 'T'), B(16, -38, 24, -2, 'P'), R(12, -46, 28, -38, 'L')),
  'City district': () => sh(B(-30, -26, -12, -2, 'S'), B(-8, -40, 10, -2, 'P'), B(14, -30, 32, -2, 'T'), R(-4, -34, 6, -30, 'L'), R(-26, -20, -16, -16, 'L'), R(18, -24, 28, -20, 'L')),
  Dam: () => sh(R(-40, -50, 40, -26, 'L', 0, true), Pg([[-46, -2], [-40, -26], [40, -26], [46, -2]], 'S', 0.1), R(-26, -22, -18, -10, 'D'), R(-6, -22, 2, -10, 'D'), R(14, -22, 22, -10, 'D')),
  'Naval yard': () => sh(patch('L'), R(-46, 2, 46, 10, 'L', 0.1, true), Pg([[-34, -4], [30, -4], [22, 6], [-26, 6]], 'D', 0.05), B(-24, -14, -8, -4, 'S'), R(-12, -22, -9, -4, 'T'), crane(22, 'G'), B(-44, -20, -34, -2, 'T')),
  'Offshore rig': () => sh(R(-46, -8, 46, 14, 'L', 0, true), ...[-24, -8, 8, 24].map((x) => R(x - 2, -26, x + 2, 8, 'D', 0.2)), B(-30, -34, 30, -24, 'T'), tower(-8, -34, 24), R(14, -42, 26, -34, 'S'), R(14, -34, 26, -30, 'R')),
  'Offshore wind farm': () => sh(R(-46, -8, 46, 14, 'L', 0, true), turbine(-26), turbine(0), turbine(26)),
  'Wind farm': () => sh(patch('E'), turbine(-26), turbine(0), turbine(26)),
  'Solar farm': () => sh(patch('S'), ...[-2, 6, 14].flatMap((y, i) => [Pg([[-40, y], [38, y], [42, y - 8], [-36, y - 8]], 'L', i * 0.05), R(-40, y, 38, y + 2, 'D', 0.4)])),
  Hospital: () => sh(patch('T'), B(-34, -26, 34, -2, 'P'), R(-5, -22, 5, -8, 'R'), R(-10, -17, 10, -13, 'R'), ...[-26, -16, 12, 22].map((x) => R(x, -20, x + 5, -14, 'L'))),
  Stadium: () => sh(patch('E'), Pg([[-40, -4], [-30, -22], [30, -22], [40, -4], [30, 8], [-30, 8]], 'S', 0.05), Pg([[-30, -2], [-22, -14], [22, -14], [30, -2], [22, 4], [-22, 4]], 'E', 0.1), R(-34, -26, -30, -22, 'D'), R(30, -26, 34, -22, 'D')),
  'Place of worship': () => sh(patch('T'), B(-26, -20, 26, -2, 'P'), roof(-26, 26, -20, 12, 'D'), B(12, -46, 24, -20, 'S'), Pg([[10, -46], [18, -60], [26, -46]], 'R', 0.1), R(16, -42, 20, -34, 'D')),
  Market: () => sh(patch('T'), ...[-34, -12, 10].flatMap((x, i) => [R(x, -6, x + 3, -2, 'D'), R(x + 16, -6, x + 19, -2, 'D'), Pg([[x - 2, -14], [x + 21, -14], [x + 19, -6], [x, -6]], (['R', 'G', 'L'] as Tone[])[i])])),
  Prison: () => sh(patch('S'), B(-36, -16, 36, -2, 'S'), R(-38, -20, 38, -16, 'D'), B(-46, -40, -34, -2, 'T'), B(34, -40, 46, -2, 'T'), R(-48, -44, -32, -40, 'D'), R(32, -44, 48, -40, 'D'), ...[-20, -8, 4, 16].map((x) => R(x, -12, x + 6, -6, 'K', 0.4))),
  'Data centre': () => sh(patch('S'), B(-34, -28, 34, -2, 'D'), ...[-26, -14, -2, 10, 22].map((x) => R(x, -24, x + 8, -6, 'L', 0.2)), R(-36, -32, 36, -28, 'S'), R(24, -44, 30, -32, 'K')),
  'Radar station': () => sh(patch('S'), B(-30, -14, -4, -2, 'T'), R(14, -34, 17, -2, 'D'), Pg([[2, -40], [32, -40], [17, -28]], 'P', 0.05), R(14, -42, 20, -38, 'R')),
  'Air defence site': () => sh(patch('S'), B(-34, -12, -8, -2, 'T'), ...[4, 20].map((x) => Pg([[x - 2, -4], [x + 14, -30], [x + 18, -26], [x + 6, -2]], 'D', 0.1)), ...[4, 20].map((x) => Pg([[x + 14, -30], [x + 21, -36], [x + 18, -26]], 'R'))),
  'Missile silo': () => sh(patch('S'), Pg([[-30, 2], [-18, -10], [18, -10], [30, 2], [18, 12], [-18, 12]], 'D', 0.1), Pg([[-12, 2], [-6, -4], [6, -4], [12, 2], [6, 8], [-6, 8]], 'K'), Pg([[-3, -4], [0, -40], [3, -4]], 'P'), Pg([[-3, -34], [0, -46], [3, -34]], 'R')),
  Spaceport: () => sh(patch('S'), B(-8, -52, 6, -2, 'P'), Pg([[-8, -52], [-1, -64], [6, -52]], 'R', 0.05), R(14, -50, 18, -2, 'D'), R(8, -46, 14, -42, 'D'), R(-26, -14, -14, -2, 'T')),
  'Refugee camp': () => sh(patch('T'), ...[-32, -12, 8, 26].flatMap((x, i) => [Pg([[x, -2], [x + 8, -16 - (i % 2) * 4], [x + 16, -2]], (['P', 'S', 'P', 'T'] as Tone[])[i], 0.05), R(x + 6, -8, x + 10, -2, 'D')])),
  Barracks: () => sh(patch('S'), B(-38, -14, -6, -2, 'T'), roof(-38, -6, -14, 7, 'D'), B(2, -12, 34, -2, 'T'), roof(2, 34, -12, 7, 'D'), R(38, -42, 40, -2, 'K'), Pg([[40, -42], [50, -38], [40, -34]], 'R')),
};
const GROUPS: [RegExp, () => Shape[]][] = [
  [/power|plant|reactor|fusion|hydrogen|refinery|carbon/i, () => plant()],
  [/barracks|depot|camp|silo|air defence|radar|cyber|ground station|spaceport|drone/i, () => post()],
  [/parliament|palace|police|prison|bank|school|university|hospital|stadium|worship|market|airport|data|arcology|farm|maglev|tunnel|bridge|road|highway/i, () => hall()],
  [/village|suburb|informal|skyline/i, () => town(2)],
];
function mine(ore: Tone): Shape[] {
  return sh(patch('S'), Pg([[-30, -2], [-24, -46], [-18, -2]], 'D', 0.1), Pg([[-22, -2], [-16, -46], [-10, -2]], 'D', 0.2), R(-30, -26, -12, -23, 'D'), R(-28, -52, -14, -44, 'S'), Pg([[2, 2], [20, -26], [40, 2]], ore, 0.05), Pg([[-2, 8], [10, -6], [24, 8]], ore, 0.2), B(-6, -16, 8, -2, 'T'), R(-8, -19, 10, -15, 'R'));
}
function farm(a: Tone, b: Tone): Shape[] {
  return sh(field(-44, -6, 44, 16, a, b, 7), barn(-42), tank(-10, 10, 30), R(-11, -35, 1, -30, 'D'), R(4, -8, 20, -3, 'P', 0, true));
}
const barn = (x: number): Shape[] => sh(B(x, -22, x + 26, -2, 'R'), roof(x, x + 26, -22, 12, 'D'), R(x + 9, -13, x + 17, -2, 'D'));
const hut = (x: number): Shape[] => sh(B(x, -14, x + 14, -2, 'T'), roof(x, x + 14, -14, 8, 'D'));
const fence = (x0: number, x1: number): Shape[] => sh(R(x0, 12, x1, 13.4, 'D', 0, true), ...Array.from({ length: 6 }, (_, i) => R(x0 + (i * (x1 - x0)) / 5 - 0.7, 8, x0 + (i * (x1 - x0)) / 5 + 0.7, 13.4, 'D', 0, true)));
const boat = (x: number, c: Tone): Shape[] => sh(Pg([[x - 12, 0], [x + 12, 0], [x + 7, 7], [x - 8, 7]], c, 0.1), R(x - 1, -12, x + 1, 0, 'D'), Pg([[x + 1, -12], [x + 9, -2], [x + 1, -2]], 'P', 0));
const crane = (x: number, c: Tone = 'G'): Shape[] => sh(R(x - 1.5, -44, x + 1.5, 2, c), R(x - 22, -46, x + 6, -42, c), R(x - 21, -42, x - 19, -30, 'D'), R(x - 24, -31, x - 16, -26, 'D'));
const turbine = (x: number): Shape[] => sh(Pg([[x - 2.2, 4], [x - 1, -40], [x + 1, -40], [x + 2.2, 4]], 'P'), Pg([[x, -41], [x - 3, -58], [x + 1.4, -56]], 'P'), Pg([[x, -41], [x + 14, -33], [x + 12, -30]], 'P'), Pg([[x, -41], [x - 12, -31], [x - 9, -29]], 'P'), R(x - 2, -43, x + 2, -39, 'D'));
function fort(): Shape[] {
  const crenel = Array.from({ length: 8 }, (_, i) => R(-36 + i * 10, -22, -32 + i * 10, -18, 'S'));
  return sh(patch('S'), B(-38, -18, 38, -2, 'S'), crenel, B(-46, -32, -32, -2, 'T'), B(32, -32, 46, -2, 'T'), R(-48, -36, -30, -32, 'D'), R(30, -36, 48, -32, 'D'), R(-6, -14, 6, -2, 'D'), R(0, -46, 1.6, -36, 'K'), Pg([[1.6, -46], [12, -42], [1.6, -38]], 'R'));
}
function plant(): Shape[] {
  const cooling = (x: number) => Pg([[x - 12, -2], [x - 7, -22], [x - 9, -40], [x + 9, -40], [x + 7, -22], [x + 12, -2]], 'P', 0.05);
  return sh(patch('S'), cooling(-24), cooling(4), B(16, -22, 40, -2, 'S'), R(14, -26, 42, -22, 'T'), chimney(30, 46));
}
function post(): Shape[] {
  return sh(patch('S'), B(-38, -14, -8, -2, 'T'), roof(-38, -8, -14, 8, 'D'), B(0, -10, 36, -2, 'S'), R(-1, -13, 37, -10, 'D'), R(10, -36, 12, -13, 'K'), Pg([[12, -36], [26, -33], [12, -30]], 'R'));
}
function hall(): Shape[] {
  return sh(patch('T'), B(-34, -22, 34, -2, 'P'), R(-38, -27, 38, -22, 'T'), Pg([[-12, -27], [0, -40], [12, -27]], 'D', 0.1), ...Array.from({ length: 6 }, (_, i) => R(-28 + i * 10, -20, -24 + i * 10, -4, 'S', 0.25)));
}
function town(tier: number, seed = 1): Shape[] {
  const out: Shape[] = [patch('T')];
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const n = Math.min(11, 3 + Math.round(tier * 1.1));
  const rows = tier >= 2 ? 2 : 1;
  // back row first (higher on the sheet, a little darker), then the front row over it
  for (let row = 0; row < rows; row++) {
    const cnt = Math.max(2, Math.round(n / rows) + (row ? 0 : 1));
    let x = -40 + rnd() * 4;
    const slot = 80 / cnt;
    for (let i = 0; i < cnt; i++) {
      const w = slot * (0.7 + rnd() * 0.3), base = row ? -10 : 5;
      const h = 9 + tier * (1.3 + rnd() * 2.3) * (row ? 1.25 : 0.9);
      const tall = h > 26;
      const c: Tone = tall && rnd() > 0.45 ? 'L' : (['P', 'S', 'T', 'P', 'S'] as Tone[])[Math.floor(rnd() * 5)];
      out.push(...B(x, base - h, x + w, base, c, 2.5));
      if (!tall) out.push(roof(x, x + w, base - h, 5 + rnd() * 4, rnd() > 0.4 ? 'R' : 'D'));
      else out.push(R(x + 2, base - h + 3, x + w - 2, base - h + 5, 'K', 0.5), R(x + 2, base - h + 9, x + w - 2, base - h + 11, 'K', 0.5));
      if (h > 14 && !tall) out.push(R(x + w / 2 - 1.6, base - 7, x + w / 2 + 1.6, base, 'D', 0.2));
      x += slot;
    }
  }
  return out;
}

/** Everything a name draws as; the fallbacks keep every building in the game on the map. */
export function shapesOf(name: string, seed = 1, tier = 2): Shape[] {
  if (name === 'CITY') return town(tier, seed);
  const f = DRAW[name];
  if (f) return f();
  for (const [re, g] of GROUPS) if (re.test(name)) return g();
  return hall();
}

/** Construction and war stages wrap a drawing. */
export type Stage = '' | '1' | '2' | 'X' | 'R';
export const STAGES: Stage[] = ['', '1', '2', 'X', 'R'];

const fillOf = (s: Shape, stage: Stage) => {
  let c: string = TONE[s.c];
  if (s.k) c = s.k > 0 ? mix(c, s.k) : lift(c, -s.k);
  if (stage === 'X') c = mix(c, 0.35); // pillaged: sooty
  return c;
};
const pts = (p: Pt[]) => `M${p.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L')}Z`;

/** One drawing: hard shadow, then flat cards with one ink outline. */
export function Paper({ shapes, stage = '' }: { shapes: Shape[]; stage?: Stage }) {
  if (stage === '1') {
    // site cleared: bare ground, stakes and a dashed outline
    return (
      <g>
        <path d={pts(patch('T').p)} fill={TONE.T} fillOpacity={0.7} stroke={INK} strokeWidth={0.8} strokeDasharray="4 3" />
        {[-34, -12, 12, 34].map((x) => <path key={x} d={pts([[x - 1, 4], [x - 1, -8], [x + 1, -8], [x + 1, 4]])} fill={TONE.G} stroke={INK} strokeWidth={0.8} />)}
      </g>
    );
  }
  const solid = shapes.filter((s) => !s.ns);
  // going up: the drawing rises out of its patch, the top cut off by a scaffold line
  const up = stage === '2';
  return (
    <g>
      <g transform={`translate(${SHADOW.dx} ${SHADOW.dy})`} fill={INK} opacity={SHADOW.opacity}>{solid.map((s, i) => <path key={i} d={pts(s.p)} />)}</g>
      <g clipPath={up ? 'url(#paper-half)' : undefined} opacity={stage === 'X' ? 0.85 : 1}>
        {shapes.map((s, i) => <path key={i} d={pts(s.p)} fill={fillOf(s, stage)} stroke={INK} strokeWidth={s.ns ? 0.7 : 1} strokeLinejoin="miter" strokeMiterlimit={2} />)}
      </g>
      {up && <path d="M-44 -30h88M-34 -30v32M0 -30v32M34 -30v32" fill="none" stroke={INK} strokeWidth={1} strokeDasharray="5 3" />}
      {stage === 'X' && <path d="M-22 -34l44 40M22 -34l-44 40" stroke={TONE.R} strokeWidth={5} fill="none" strokeLinecap="butt" />}
      {stage === 'R' && <path d="M-44 -4l88 -14M-44 4l88 -14" stroke={TONE.G} strokeWidth={4} fill="none" strokeDasharray="8 6" />}
    </g>
  );
}
/** The clip used by the going-up stage: the lower half of a drawing only. Mount once in the svg. */
export const PaperDefs = () => (
  <clipPath id="paper-half"><rect x={-60} y={-24} width={120} height={60} /></clipPath>
);

/** A development by name, for a menu tile or card (a small svg). */
export function DevGlyph({ name, size = 72, stage = '' }: { name: string; size?: number; stage?: Stage }) {
  return (
    <svg width={size} height={size * 0.78} viewBox="-52 -62 108 84" aria-hidden className="paper-art">
      <defs><PaperDefs /></defs>
      <Paper shapes={shapesOf(name)} stage={stage} />
    </svg>
  );
}

// -- equipment: coloured, faceted side views of the real machines (low-poly, flat regions, ink outline) -------------------
/** A faceted equipment drawing: `c` is the force colour (own blue, enemy rust, ...); shapes use k for light and shadow facets. */
type Equip = (c: Tone) => Shape[];
const wheels = (xs: number[], y = -4, r = 3.4): Shape[] => xs.flatMap((x) => [Pg([[x - r, y], [x - r * 0.4, y - r * 1.6], [x + r * 0.4, y - r * 1.6], [x + r, y], [x + r * 0.4, y + r * 0.6], [x - r * 0.4, y + r * 0.6]], 'K', 0.1)]);
const track = (x0: number, x1: number): Shape[] => [Pg([[x0, -1], [x1, -1], [x1 + 3, -6], [x1 - 1, -9], [x0 + 1, -9], [x0 - 3, -6]], 'K', 0.05), ...[0, 1, 2, 3, 4].map((i) => R(x0 + 3 + ((x1 - x0 - 6) * i) / 4 - 1.6, -7, x0 + 3 + ((x1 - x0 - 6) * i) / 4 + 1.6, -2.4, 'D', 0.1))];
const EQUIP: Record<string, Equip> = {
  '⬭': (c) => [...track(-24, 24), Pg([[-24, -9], [24, -9], [20, -17], [-22, -17]], c, 0.15), Pg([[-22, -17], [20, -17], [15, -20], [-17, -20]], c, -0.3), Pg([[-10, -20], [10, -20], [7, -28], [-7, -28]], c), Pg([[-7, -28], [7, -28], [9, -31], [-5, -31]], c, -0.35), R(8, -26.5, 34, -23.5, 'K', 0.1), R(32, -27.5, 36, -22.5, 'K'), R(-4, -34, 3, -31, c, 0.3)],
  '⊠̸': (c) => [...wheels([-17, -9, -1, 8, 17], -4, 3.6), Pg([[-24, -6], [26, -6], [26, -15], [14, -20], [-24, -20]], c, 0.12), Pg([[-24, -20], [14, -20], [10, -23], [-22, -23]], c, -0.3), Pg([[14, -20], [26, -15], [26, -9], [14, -9]], c, 0.3), R(-20, -17, -8, -13, 'L', 0.2), R(-5, -17, 7, -13, 'L', 0.2), Pg([[-6, -23], [8, -23], [5, -30], [-3, -30]], c), R(5, -28, 26, -26, 'K', 0.1)],
  '●': (c) => [...track(-24, 18), Pg([[-24, -9], [18, -9], [16, -17], [-22, -17]], c, 0.15), Pg([[-22, -17], [16, -17], [12, -20], [-18, -20]], c, -0.3), Pg([[-14, -20], [4, -20], [2, -28], [-12, -28]], c), Pg([[0, -24], [30, -35], [32, -32], [2, -20]], 'K', 0.1), Pg([[28, -35], [34, -37], [34, -33], [31, -32]], 'K'), Pg([[-24, -17], [-30, -9], [-24, -9]], c, 0.4)],
  '✈F': (c) => [Pg([[-28, -14], [10, -16], [30, -12], [10, -9], [-28, -10]], c, 0.05), Pg([[-28, -14], [10, -16], [30, -12], [-28, -12]], c, -0.3), Pg([[-12, -12], [8, -12], [-6, -1], [-14, -1]], c, 0.3), Pg([[-28, -14], [-34, -26], [-26, -26], [-18, -15]], c, 0.2), Pg([[2, -16], [12, -16], [14, -20], [6, -21]], 'L', 0.1), R(-30, -11, -26, -8, 'K'), Pg([[-12, -12], [-4, -12], [-12, -5]], c, 0.5)],
  '✈H': (c) => [R(-26, -29, 26, -27.5, 'K', 0.1), R(-1.5, -28, 1.5, -24, 'K'), Pg([[-12, -24], [12, -24], [18, -17], [10, -9], [-12, -9], [-16, -17]], c, 0.05), Pg([[-12, -24], [12, -24], [18, -17], [-16, -17]], c, -0.3), Pg([[-12, -17], [-40, -22], [-40, -19], [-12, -13]], c, 0.25), Pg([[-40, -27], [-37, -27], [-37, -17], [-40, -19]], c, 0.3), Pg([[8, -22], [16, -18], [8, -16]], 'L', 0.1), R(-14, -6, 16, -4.5, 'K'), R(-6, -9, -4, -4.5, 'K'), R(6, -9, 8, -4.5, 'K')],
  DD: (c) => [Pg([[-34, -9], [24, -9], [34, -15], [-30, -15]], c, 0.15), Pg([[-34, -9], [-30, -2], [20, -2], [24, -9]], c, 0.4), Pg([[-34, -15], [34, -15], [30, -17], [-30, -17]], c, -0.3), Pg([[-12, -17], [14, -17], [10, -26], [-8, -26]], c), Pg([[-8, -26], [10, -26], [7, -29], [-5, -29]], c, -0.3), R(-1, -42, 1.4, -29, 'K'), R(-6, -37, 6, -35.5, 'K'), Pg([[18, -17], [28, -17], [26, -22], [20, -22]], c, 0.2), R(24, -21, 34, -19.5, 'K'), Pg([[-28, -17], [-18, -17], [-20, -22], [-26, -22]], c, 0.2)],
};
EQUIP['✈A'] = EQUIP['✈F']; EQUIP['✈B'] = EQUIP['✈F']; EQUIP['⊠'] = EQUIP['⊠̸'];
export const hasEquip = (glyph: string) => glyph in EQUIP;

// -- units -------------------------------------------------------------------------------------------------------------

export type Side = 'own' | 'enemy' | 'held' | 'allied';
export const SIDE_TONE: Record<Side, Tone> = { own: 'L', enemy: 'R', held: 'D', allied: 'E' };

export interface StandeeProps { glyph: string; side?: Side; count?: number; strength?: number; picked?: boolean; label?: string; w?: number }

/**
 * A unit as a paper standee on the ground: shadow, base strip, card, silhouette. Origin = where it stands.
 * The card is `w` wide (34 at scale 1); picked, it is lifted and turns gold.
 */
export function Standee({ glyph, side = 'own', count = 1, strength, picked, label, w = 34 }: StandeeProps) {
  if (EQUIP[glyph]) {
    // a real machine standing on the ground: its force colour on the hull, a thin base strip, one hard shadow
    const s = w / 34, hullTone = SIDE_TONE[side];
    const shapes = EQUIP[glyph](hullTone);
    return (
      <g transform={`scale(${s})`}>
        <path d={pts([[-26, 0], [26, 0], [37, 6], [-15, 6]])} fill={INK} opacity={SHADOW.opacity} />
        <g transform={`translate(${SHADOW.dx} ${SHADOW.dy - 1})`} fill={INK} opacity={SHADOW.opacity}>{shapes.map((q, i) => <path key={i} d={pts(q.p)} />)}</g>
        {shapes.map((q, i) => <path key={i} d={pts(q.p)} fill={picked && q.c === hullTone ? TONE.G : fillOf(q, '')} stroke={INK} strokeWidth={picked ? 1.6 : 1} strokeLinejoin="miter" strokeMiterlimit={2} />)}
        <path d={pts([[-24, 1.5], [24, 1.5], [24, 4.5], [-24, 4.5]])} fill={mix(TONE[hullTone], 0.2)} stroke={INK} strokeWidth={1} />
        {count > 1 && <g transform="translate(26 -26)"><path d={pts([[-9, -2], [9, -2], [9, 12], [-9, 12]])} fill={TONE.P} stroke={INK} strokeWidth={1.2} /><text y={9.4} textAnchor="middle" fontSize={11} fontWeight={700} fill={INK}>{count}</text></g>}
        {label && <text y={-46} textAnchor="middle" fontSize={11} fontWeight={700} fill={INK} stroke={TONE.P} strokeWidth={3} paintOrder="stroke">{label}</text>}
      </g>
    );
  }
  const half = w / 2, h = w, lift_ = picked ? 5 : 0;
  const tone = TONE[SIDE_TONE[side]];
  const body = picked ? TONE.G : tone;
  const iconColor = picked ? INK : TONE.P;
  const icon = UNIT_ICON_BODY[glyph];
  const ic = w * 0.78;
  return (
    <g>
      <path d={pts([[-half, 0], [half, 0], [half + 11 + lift_, 7 + lift_ * 0.6], [-half + 11 + lift_, 7 + lift_ * 0.6]])} fill={INK} opacity={SHADOW.opacity} />
      <path d={pts([[-half - 2, 0], [half + 2, 0], [half + 2, -4], [-half - 2, -4]])} fill={mix(body, 0.35)} stroke={INK} strokeWidth={1} strokeLinejoin="miter" />
      <g transform={`translate(0 ${-lift_})`}>
        <path d={pts([[-half, -4], [half, -4], [half, -4 - h], [-half, -4 - h]])} fill={body} stroke={INK} strokeWidth={picked ? 2 : 1.2} strokeLinejoin="miter" />
        <path d={pts([[half, -4], [half + 3, -6], [half + 3, -4 - h - 2], [half, -4 - h]])} fill={mix(body, 0.3)} stroke={INK} strokeWidth={1} strokeLinejoin="miter" />
        {icon ? <g transform={`translate(${-ic / 2} ${-4 - h + (h - ic) / 2 - (strength !== undefined ? 1.5 : 0)}) scale(${ic / 512})`} color={iconColor} dangerouslySetInnerHTML={{ __html: icon }} />
          : <text y={-4 - h / 2 + 4} textAnchor="middle" fontSize={w * 0.34} fontWeight={700} fill={iconColor}>{glyph}</text>}
        {strength !== undefined && (
          <g>
            <path d={pts([[-half + 4, -8], [half - 4, -8], [half - 4, -11], [-half + 4, -11]])} fill={INK} opacity={0.35} />
            <path d={pts([[-half + 4, -8], [-half + 4 + (w - 8) * Math.max(0, Math.min(1, strength)), -8], [-half + 4 + (w - 8) * Math.max(0, Math.min(1, strength)), -11], [-half + 4, -11]])} fill={iconColor} />
          </g>
        )}
        {count > 1 && (
          <g transform={`translate(${half - 2} ${-4 - h + 2})`}>
            <path d={pts([[-9, -2], [9, -2], [9, 12], [-9, 12]])} fill={TONE.P} stroke={INK} strokeWidth={1.2} />
            <text y={9.4} textAnchor="middle" fontSize={11} fontWeight={700} fill={INK}>{count}</text>
          </g>
        )}
      </g>
      {label && <text y={-4 - h - 6 - lift_} textAnchor="middle" fontSize={11} fontWeight={700} fill={INK} stroke={TONE.P} strokeWidth={3} paintOrder="stroke">{label}</text>}
    </g>
  );
}

/** A standee as its own small svg, for DOM counters. */
export function StandeeSvg(p: StandeeProps & { scale?: number }) {
  const s = p.scale ?? 1, w = p.w ?? 34;
  return (
    <svg width={(w + 30) * s} height={(w + 20) * s} viewBox={`${-w / 2 - 8} ${-w - 12} ${w + 30} ${w + 20}`} aria-hidden className="paper-art" style={{ overflow: 'visible' }}>
      <Standee {...p} />
    </svg>
  );
}
