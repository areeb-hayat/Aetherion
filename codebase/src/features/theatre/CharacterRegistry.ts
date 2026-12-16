/** A person's look, dealt once from their seed, sex, age and culture. Same
 *  person, same face, every time. Each trait has its own random stream, so a
 *  change to one pool leaves the others as they were. */
import { CULTURES, HAIR_COLORS, SKIN, type CultureId, type Dress, type HairColor, type Headwear } from './faces/cultures';
import { BROWS, EYES, FACES, HAIR_F, HAIR_M, MOUTHS, NOSES, type Beard, type BrowSet, type EyeSet, type FaceShape, type Glasses, type HairStyle, type MouthSet, type Moustache, type NoseSet, type Scar } from './faces/library';
import { hashString, rng } from './seed';
import type { Personality } from './types';

export interface Look {
  female: boolean;
  face: FaceShape;
  skin: string;
  skinShade: string;
  hair: string;
  hairShade: string;
  hairStyle: HairStyle;
  eyes: EyeSet;
  eye: string;
  brows: BrowSet;
  nose: NoseSet;
  mouth: MouthSet;
  moustache: Moustache;
  beard: Beard;
  glasses: Glasses;
  scar: Scar;
  lines: 0 | 1 | 2 | 3;
  /** what they wear on their head off duty, and in place of a uniform cap */
  headwear: Headwear;
  /** regional dress instead of a suit, for civil offices */
  dress: Dress | null;
  /** half shoulder width */
  build: number;
  culture: CultureId;
}

function weighted<T>(r: () => number, list: [T, number][]): T {
  let n = r() * list.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of list) if ((n -= w) <= 0) return v;
  return list[list.length - 1][0];
}
const even = <T,>(r: () => number, list: readonly T[]) => list[Math.floor(r() * list.length) % list.length];

const FAMILY: Record<string, HairColor[]> = { black: ['black', 'black', 'blueBlack'], brown: ['darkBrown', 'brown', 'lightBrown'], blond: ['blond', 'ash'], red: ['ginger', 'auburn'] };

export function lookOf(p: Personality): Look {
  const stream = (k: string) => rng(hashString(`${p.lookSeed}:${k}`));
  const female = p.sex === 'f';
  const culture = p.cultureId ?? 'northAmerican';
  const cu = CULTURES[culture];

  const sr = stream('skin');
  const [skin, skinShade] = SKIN[cu.skin[0] + Math.min(cu.skin[1] - cu.skin[0], Math.floor((p.tone ?? sr()) * (cu.skin[1] - cu.skin[0] + 1)))];
  const texture = weighted(stream('texture'), cu.texture);
  const pool = (female ? HAIR_F : HAIR_M).filter((h) => h.textures.includes(texture));
  // balding runs with age; keep it rare in the young
  const hr = stream('hair');
  let hairStyle = even(hr, pool);
  if (!female && p.age < 40) for (let i = 0; i < 4 && (hairStyle.top === 'none' || hairStyle.line === 'recede'); i++) hairStyle = even(hr, pool);

  // in uniform, long hair is worn up
  if (female && (p.department === 'military' || p.department === 'interior') && ['shoulder', 'long'].includes(hairStyle.side)) {
    hairStyle = even(hr, pool.filter((h) => h.side !== 'shoulder' && h.side !== 'long'));
  }

  const greying = p.age + stream('grey')() * 14;
  const [hair, hairShade] = greying > 77 ? ['#d6d3cc', '#aeaaa2'] : greying > 71 ? ['#b9b6b0', '#928f89'] : greying > 63 ? ['#6f6b66', '#514e4a'] : HAIR_COLORS[p.hairTone ? even(stream('colour'), FAMILY[p.hairTone] ?? FAMILY.brown) : weighted(stream('colour'), cu.hair)];

  const er = stream('eyes');
  const eyes = weighted(er, EYES.map((e) => [e, e.lid === 'mono' ? cu.mono : 1] as [EyeSet, number]));

  const fr = stream('facial');
  const beard: Beard = !female && fr() < cu.beard ? even(fr, ['stubble', 'short', 'full', 'long', 'goatee', 'circle', 'chinstrap', 'soulpatch', 'short', 'full'] as const) : 'none';
  const moustache: Moustache = !female && beard !== 'long' && fr() < 0.3 ? even(fr, ['chevron', 'pencil', 'handlebar', 'walrus', 'thin', 'horseshoe'] as const) : beard === 'full' || beard === 'long' ? 'chevron' : 'none';

  const gr = stream('glasses');
  const glasses: Glasses = gr() < (p.age > 55 ? 0.36 : 0.18) ? even(gr, ['square', 'round', 'hex', 'halfRim', 'browline', 'small', 'aviator'] as const) : 'none';
  const cr = stream('scar');
  const scar: Scar = cr() < (p.department === 'military' ? 0.2 : 0.09) ? even(cr, ['brow', 'cheek', 'chin', 'lip', 'mole', 'mole'] as const) : 'none';

  const headwear = weighted(stream('head'), female ? cu.headF : cu.headM);
  const dr = stream('dress')();
  const dress = cu.dress && dr < (female ? cu.dress.f : cu.dress.m) ? cu.dress.kind : null;

  const br = stream('brows')();
  const brows = BROWS[Math.floor(br * BROWS.length)];

  return {
    female, culture, skin, skinShade, hair, hairShade, hairStyle, eyes, beard, moustache, glasses, scar, headwear, dress,
    face: even(stream('face'), FACES),
    eye: weighted(stream('iris'), cu.eyes),
    brows: female ? { ...brows, thick: brows.thick * 0.5 } : brows,
    nose: even(stream('nose'), NOSES),
    mouth: even(stream('mouth'), MOUTHS),
    lines: p.age > 68 ? 3 : p.age > 58 ? 2 : p.age > 46 ? 1 : 0,
    build: (female ? 104 : 126) + Math.floor(stream('build')() * 22),
  };
}
