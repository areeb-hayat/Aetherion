/** The face part pools. A face is one pick from each, by seed. Add rows freely:
 *  more rows, more people. (Adding rows does re-deal existing seeds.) */

/** Half widths and heights: crown, cheek, jaw corner, chin. */
export interface FaceShape { w: number; crown: number; cheekY: number; jaw: number; jawY: number; chinW: number; chin: number }
const f = (w: number, crown: number, cheekY: number, jaw: number, jawY: number, chinW: number, chin: number): FaceShape => ({ w, crown, cheekY, jaw, jawY, chinW, chin });
export const FACES: FaceShape[] = [
  f(56, 20, 174, 44, 218, 22, 242), f(50, 18, 180, 34, 222, 15, 254), f(57, 22, 162, 30, 214, 11, 248),
  f(61, 24, 172, 47, 216, 24, 238), f(53, 16, 176, 38, 220, 12, 250), f(58, 26, 184, 50, 222, 30, 240),
  f(54, 28, 170, 40, 210, 18, 236), f(49, 22, 172, 36, 214, 20, 248), f(60, 18, 190, 49, 226, 20, 244),
  f(55, 24, 158, 36, 208, 14, 244), f(52, 20, 186, 42, 226, 24, 252), f(62, 28, 180, 44, 212, 18, 236),
  f(55, 14, 168, 45, 222, 14, 246), f(51, 26, 164, 32, 216, 9, 250), f(58, 20, 178, 40, 208, 28, 240),
  f(53, 22, 182, 46, 224, 28, 246), f(59, 16, 166, 38, 224, 16, 252),
];

export type Lid = 'open' | 'hooded' | 'mono' | 'round' | 'narrow';
export interface EyeSet { w: number; h: number; tilt: number; gap: number; lid: Lid }
const e = (w: number, h: number, tilt: number, gap: number, lid: Lid): EyeSet => ({ w, h, tilt, gap, lid });
export const EYES: EyeSet[] = [
  e(14, 7.5, 0, 25, 'open'), e(13, 8.5, 0, 25, 'round'), e(15, 6.5, 2, 26, 'narrow'), e(14, 7.5, -3, 25, 'hooded'),
  e(13, 7, 4, 24, 'mono'), e(14, 6.5, 6, 26, 'mono'), e(12, 7.5, 0, 22, 'open'), e(15, 8, 1, 28, 'open'),
  e(12, 9, -2, 25, 'round'), e(16, 7, 3, 27, 'open'), e(13, 6, 0, 24, 'narrow'), e(14, 8, -5, 26, 'open'),
  e(14, 7, 2, 25, 'hooded'), e(13, 7.5, 3, 27, 'mono'), e(15, 7.5, -1, 23, 'hooded'), e(12, 6.5, 5, 25, 'narrow'),
  e(14, 9, 2, 25, 'round'),
];

export interface BrowSet { thick: number; arch: number; tilt: number; len: number }
const b = (thick: number, arch: number, tilt: number, len: number): BrowSet => ({ thick, arch, tilt, len });
export const BROWS: BrowSet[] = [
  b(8, 4, 0, 34), b(10, 1, 0, 36), b(6, 7, -1, 34), b(12, 3, 2, 34), b(7, 0, 0, 30), b(9, 6, 2, 36),
  b(5, 5, 0, 32), b(11, 0, -3, 38), b(8, 2, 4, 34), b(6, 2, -4, 36), b(13, 1, 0, 32), b(7, 8, 1, 30),
  b(9, 3, -2, 34), b(5, 1, 2, 36), b(10, 5, -1, 28), b(8, 0, 5, 38),
];

export interface NoseSet { w: number; tip: number; bridge: 'straight' | 'hook' | 'button' | 'broad' | 'long' }
const n = (w: number, tip: number, bridge: NoseSet['bridge']): NoseSet => ({ w, tip, bridge });
export const NOSES: NoseSet[] = [
  n(11, 190, 'straight'), n(14, 188, 'broad'), n(9, 194, 'long'), n(9, 182, 'button'), n(12, 192, 'hook'),
  n(16, 190, 'broad'), n(8, 188, 'straight'), n(13, 196, 'long'), n(11, 184, 'button'), n(10, 196, 'hook'),
  n(15, 184, 'broad'), n(12, 186, 'straight'),
];

export interface MouthSet { w: number; full: number; corner: number }
const m = (w: number, full: number, corner: number): MouthSet => ({ w, full, corner });
export const MOUTHS: MouthSet[] = [
  m(1, 1, 0), m(0.82, 1.3, 0), m(1.18, 0.85, 0), m(0.95, 1.45, 0), m(1.05, 0.7, -2), m(0.9, 0.9, 2),
  m(1.12, 1.25, 1), m(0.8, 0.8, 0), m(1, 1.2, -3), m(1.15, 1, 3), m(0.9, 1.15, 0), m(1.05, 1.4, -1),
];

export type Beard = 'none' | 'stubble' | 'short' | 'full' | 'long' | 'goatee' | 'circle' | 'chinstrap' | 'soulpatch';
export type Moustache = 'none' | 'chevron' | 'pencil' | 'handlebar' | 'walrus' | 'thin' | 'horseshoe';
export type Glasses = 'none' | 'square' | 'round' | 'hex' | 'halfRim' | 'browline' | 'small' | 'aviator';
export type Scar = 'none' | 'brow' | 'cheek' | 'chin' | 'lip' | 'mole';

export type Texture = 'straight' | 'wavy' | 'curly' | 'coily';

/** A hairstyle is a crown profile, a hairline, how far the sides fall and any
 *  gathered hair. */
export interface HairStyle {
  id: string;
  top: 'none' | 'buzz' | 'flat' | 'round' | 'tall' | 'afro' | 'curls' | 'spikes';
  vol: number;
  line: 'straight' | 'peak' | 'partL' | 'partR' | 'middle' | 'swept' | 'fringe' | 'recede' | 'sweep' | 'ring';
  side: 'none' | 'short' | 'ear' | 'jaw' | 'shoulder' | 'long';
  extra?: 'bunHigh' | 'bunLow' | 'tail' | 'highTail' | 'braids' | 'locs' | 'knot' | 'rows';
  textures: Texture[];
}
const ALL: Texture[] = ['straight', 'wavy', 'curly', 'coily'];
const SW: Texture[] = ['straight', 'wavy'];
const WC: Texture[] = ['wavy', 'curly'];
const CC: Texture[] = ['curly', 'coily'];
const h = (id: string, top: HairStyle['top'], vol: number, line: HairStyle['line'], side: HairStyle['side'], textures: Texture[], extra?: HairStyle['extra']): HairStyle => ({ id, top, vol, line, side, textures, extra });

export const HAIR_M: HairStyle[] = [
  h('bald', 'none', 0, 'straight', 'none', ALL), h('horseshoe', 'none', 0, 'ring', 'ear', ALL),
  h('shaved', 'buzz', 4, 'straight', 'short', ALL), h('buzz-peak', 'buzz', 5, 'peak', 'short', ALL),
  h('crew', 'flat', 12, 'straight', 'short', ['straight', 'wavy', 'coily']), h('flat-top', 'flat', 26, 'straight', 'short', ['coily', 'straight']),
  h('part-left', 'round', 16, 'partL', 'short', SW), h('part-right', 'round', 16, 'partR', 'short', SW),
  h('slick-back', 'round', 10, 'peak', 'short', SW), h('quiff', 'tall', 28, 'sweep', 'short', SW),
  h('pompadour', 'tall', 40, 'peak', 'short', SW), h('ivy', 'round', 8, 'partL', 'short', SW),
  h('receding', 'round', 8, 'recede', 'short', ALL), h('thinning', 'buzz', 8, 'recede', 'ear', ALL),
  h('crop-fringe', 'flat', 12, 'fringe', 'short', SW), h('curtains', 'round', 18, 'middle', 'ear', SW),
  h('shag', 'spikes', 18, 'fringe', 'ear', WC), h('medium-wavy', 'curls', 16, 'sweep', 'jaw', WC),
  h('tied-back', 'round', 8, 'peak', 'ear', SW, 'bunLow'), h('topknot', 'buzz', 8, 'straight', 'short', ALL, 'knot'),
  h('afro-short', 'afro', 16, 'straight', 'short', CC), h('afro-round', 'afro', 34, 'straight', 'ear', ['coily']),
  h('curls-short', 'curls', 14, 'straight', 'short', CC), h('curls-tall', 'curls', 30, 'fringe', 'short', CC),
  h('twists', 'spikes', 14, 'straight', 'short', ['coily']), h('locs', 'round', 18, 'straight', 'ear', CC, 'locs'),
  h('rows', 'buzz', 7, 'straight', 'short', ['coily'], 'rows'), h('spiky', 'spikes', 22, 'peak', 'short', ['straight']),
  h('bowl', 'round', 14, 'fringe', 'ear', ['straight']),
];

export const HAIR_F: HairStyle[] = [
  h('shaved', 'buzz', 4, 'straight', 'none', CC), h('pixie', 'round', 14, 'sweep', 'short', ALL),
  h('pixie-part', 'round', 16, 'partL', 'ear', SW), h('bob', 'round', 18, 'partR', 'jaw', SW),
  h('bob-fringe', 'round', 18, 'fringe', 'jaw', SW), h('bob-middle', 'round', 16, 'middle', 'jaw', SW),
  h('lob', 'round', 18, 'partL', 'shoulder', SW), h('shoulder', 'round', 16, 'middle', 'shoulder', SW),
  h('waves', 'curls', 16, 'partR', 'shoulder', WC), h('long', 'round', 14, 'partL', 'long', SW),
  h('long-middle', 'round', 12, 'middle', 'long', SW), h('long-waves', 'curls', 18, 'middle', 'long', WC),
  h('long-fringe', 'round', 16, 'fringe', 'long', SW), h('high-bun', 'round', 10, 'straight', 'none', ALL, 'bunHigh'),
  h('low-bun', 'round', 14, 'middle', 'short', ALL, 'bunLow'), h('chignon', 'round', 20, 'sweep', 'short', SW, 'bunLow'),
  h('ponytail', 'round', 14, 'partL', 'short', ALL, 'tail'), h('high-tail', 'round', 14, 'peak', 'none', ALL, 'highTail'),
  h('two-braids', 'round', 12, 'middle', 'short', ALL, 'braids'), h('box-braids', 'round', 16, 'middle', 'ear', ['coily'], 'locs'),
  h('rows-bun', 'buzz', 7, 'straight', 'none', ['coily'], 'bunHigh'), h('afro-short', 'afro', 16, 'straight', 'short', CC),
  h('afro-round', 'afro', 36, 'straight', 'ear', ['coily']), h('curly-bob', 'curls', 24, 'partL', 'jaw', CC),
  h('curly-long', 'curls', 26, 'middle', 'long', CC), h('crown-updo', 'tall', 28, 'middle', 'short', ALL),
  h('swept-back', 'round', 18, 'peak', 'ear', SW), h('top-knot', 'round', 8, 'straight', 'short', ALL, 'knot'),
  h('side-fringe', 'round', 18, 'sweep', 'shoulder', SW),
];
