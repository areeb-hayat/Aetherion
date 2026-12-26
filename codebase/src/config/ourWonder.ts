/** Our own wonder (docs/SPEC_REALISM.md 18.7): one great landmark in a city of ours, once in a long time, for years and much money. The models: features/living/landmarks/ours. */
import type { LandmarkKind } from '@/config/landmarks';
import type { LandmarkModel } from '@/features/living/landmarks';

export type WonderForm = 'tower' | 'hall' | 'monument' | 'prayer';
interface Shape { piece: LandmarkModel; /** What it is called until we name it. */ noun: string; says: string }
/** Houses of prayer in the order of the faiths of the living map: mosque, church, temple, stupa, pagoda. */
const PRAYER: readonly Shape[] = [
  { piece: 'ourMosque', noun: 'Great Mosque', says: 'Four minarets that the whole city sees.' }, { piece: 'ourCathedral', noun: 'Cathedral', says: 'Two spires and a dome of green copper.' },
  { piece: 'ourTemple', noun: 'Great Temple', says: 'Five towers of carved stone.' }, { piece: 'ourStupa', noun: 'Golden Stupa', says: 'Gold that shines from a day away.' }, { piece: 'ourPagoda', noun: 'Great Pagoda', says: 'Seven roofs, one above the other.' },
];
export const WONDER_FORMS: Record<WonderForm, { label: string; kind: LandmarkKind; shape: (faith: number) => Shape }> = {
  tower: { label: 'A tower', kind: 'economic', shape: () => ({ piece: 'ourTower', noun: 'Tower', says: 'It turns as it climbs, with a hall of light at the top.' }) },
  hall: { label: 'A great hall', kind: 'cultural', shape: () => ({ piece: 'ourHall', noun: 'Hall', says: 'Music and pictures under a dome of glass.' }) },
  monument: { label: 'A monument', kind: 'cultural', shape: () => ({ piece: 'ourMonument', noun: 'Monument', says: 'Three blades of stone over a flame that never goes out.' }) },
  prayer: { label: 'A house of prayer', kind: 'religious', shape: (faith) => PRAYER[faith] ?? PRAYER[1] },
};
export const WONDER_FORM_IDS = Object.keys(WONDER_FORMS) as WonderForm[];
export const OUR_WONDER = {
  /** Years from the last stone of one to the drawings of the next. */ apart: 10,
  /** A city needs this many people to carry one. */ people: 2e5,
  nameLength: 32,
} as const;
