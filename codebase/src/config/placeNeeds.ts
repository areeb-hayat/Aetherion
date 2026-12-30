/**
 * WHAT PLACES LACK, AND ASK FOR (docs/SPEC_DOMINATION.md 14.1; owner, 2026-12-29: "like multan asks for this and it would be something they are missing ... they are actually helping us build the country").
 * Every province is looked at for these; the worst lack, weighed by how many live with it, asks first. How each is measured: store/placeNeeds.
 */
import type { GroupId } from '@/config/home';
import type { PaintedName } from '@/ui/icons/Painted';

export type LackId = 'hospital' | 'school' | 'university' | 'water' | 'power' | 'food' | 'homes' | 'work' | 'road' | 'police' | 'flood' | 'shelter' | 'repair' | 'air' | 'tongue' | 'shrine';
export interface LackDef {
  /** After "Multan asks for", and as a short name. */ asks: string; short: string; icon: PaintedName; group: GroupId;
  /** The buildings that end it, the one asked for first; none: something else ends it. */ codes: readonly string[];
  /** Something smaller that helps as well: what we may offer instead. */ instead?: { code: string; label: string };
  /** How much it weighs beside the others. */ weight: number;
}
export const LACKS: Record<LackId, LackDef> = {
  hospital: { asks: 'a hospital', short: 'A hospital', icon: 'sickness', group: 'faithful', codes: ['CIV-01'], instead: { code: 'CIV-06', label: 'Waterworks' }, weight: 0.8 },
  school: { asks: 'a school', short: 'A school', icon: 'research', group: 'thinkers', codes: ['LIF-01'], instead: { code: 'LIF-06', label: 'A sports park' }, weight: 0.84 },
  university: { asks: 'a university', short: 'A university', icon: 'research', group: 'thinkers', codes: ['CIV-02'], instead: { code: 'LIF-01', label: 'A school' }, weight: 0.62 },
  water: { asks: 'clean water', short: 'Waterworks', icon: 'rains', group: 'workers', codes: ['CIV-06', 'CIV-09'], instead: { code: 'LIF-06', label: 'A sports park' }, weight: 0.78 },
  power: { asks: 'a power station', short: 'A power station', icon: 'POWER', group: 'business', codes: ['PWR-07', 'PWR-08', 'PWR-01', 'PWR-03', 'PWR-04', 'PWR-02', 'PWR-05'], instead: { code: 'PWR-03', label: 'A solar farm' }, weight: 1.3 },
  food: { asks: 'a farm', short: 'A farm', icon: 'FOOD', group: 'farmers', codes: ['RES-04', 'RES-05', 'RES-13', 'RES-06'], instead: { code: 'LIF-02', label: 'A market' }, weight: 1.3 },
  homes: { asks: 'homes', short: 'Housing blocks', icon: 'people', group: 'workers', codes: ['SOC-05', 'SOC-02', 'SOC-04', 'SOC-01'], instead: { code: 'SOC-01', label: 'A village' }, weight: 0.9 },
  work: { asks: 'work: a factory', short: 'A factory', icon: 'machines', group: 'workers', codes: ['IND-01', 'IND-02', 'IND-03', 'IND-08', 'IND-05', 'IND-06', 'IND-07', 'IND-09', 'IND-10', 'IND-11'], instead: { code: 'LIF-02', label: 'A market' }, weight: 1 },
  road: { asks: 'a road', short: 'A road', icon: 'rail', group: 'business', codes: [], instead: { code: 'LIF-02', label: 'A market' }, weight: 1 },
  police: { asks: 'a police station', short: 'A police station', icon: 'police', group: 'state', codes: ['GOV-03'], instead: { code: 'GOV-07', label: 'A courthouse' }, weight: 1.25 },
  flood: { asks: 'a river wall', short: 'A river wall', icon: 'flood', group: 'farmers', codes: ['CIV-10', 'PWR-05'], instead: { code: 'CIV-04', label: 'A fire and rescue station' }, weight: 1.1 },
  shelter: { asks: 'shelters', short: 'Civil shelters', icon: 'siren', group: 'state', codes: ['CIV-05'], instead: { code: 'CIV-04', label: 'A fire and rescue station' }, weight: 1.2 },
  repair: { asks: 'repairs', short: 'The repairs', icon: 'dig', group: 'business', codes: [], weight: 1.3 },
  // of a people or a faith that is not the country's own: no building, an act for them there (config/peoples)
  tongue: { asks: 'schools in its own language', short: 'Schools in their language', icon: 'talk', group: 'thinkers', codes: [], weight: 0.95 },
  shrine: { asks: 'care for its holy places', short: 'Care for their holy places', icon: 'faith', group: 'faithful', codes: [], weight: 0.85 },
  air: { asks: 'cleaner air', short: 'Something green', icon: 'sickness', group: 'faithful', codes: ['LIF-06', 'PWR-04', 'PWR-03', 'IND-02'], instead: { code: 'CIV-01', label: 'A hospital' }, weight: 0.7 },
};
export const LACK_IDS = Object.keys(LACKS) as LackId[];

export const PLEA = {
  /** On the table at once; turns between two new ones; the first comes after so many; promised at once, with what the groups were promised. */
  open: 3, every: 4, first: 3,
  /** A lack asks from here on (0 to 1), and so many turns after it was last heard of in that place. */
  from: 0.35, again: 60,
  /** Turns an unanswered request stands. */
  stands: 13,
  /** The time a promise has: what the building takes, half as much again, and so many turns. */
  slack: 1.5, spare: 8, roadTurns: 26, repairTurns: 16,
  /** Support in the whole country: for the word, for keeping it, for breaking it, for an answer never given; and what the other offer counts against the real thing. */
  given: 0.4, kept: 2.5, broken: -2.5, lapsed: -0.8, instead: 0.6,
  /** What the place itself remembers, -1 to 1, and for how many years; what its neighbours take over of a broken word. */
  place: { kept: 1, met: 0.6, broken: -1, refused: -0.35, believed: -0.12, lapsed: -0.45 }, years: 4, beside: 0.35,
  /** What a full memory is worth there: points of unrest, and growth in points a year. */
  calm: 9, grows: 0.7,
} as const;
export type NoId = 'money' | 'others' | 'war';
export const NOES: Record<NoId, { label: string; yes: string; no: string }> = {
  money: { label: 'There is no money', yes: 'They have seen the books. They believe it.', no: 'They know what is in the treasury.' },
  others: { label: 'Others need it more', yes: 'There are places worse off, and they know it.', no: 'Nobody needs it more than they do, and they know it.' },
  war: { label: 'We are at war', yes: 'They have sons at the front. They will wait.', no: 'There is no war.' },
};
