/**
 * WHAT CERTAIN BUILDINGS DO BESIDES MONEY AND MOOD (owner, 2026-12-24: "add more such feature across all domains to make everything realistic").
 * Each of these promised something on its card that nothing in the game did. Our picks; the same for every country. Only what stands, works and is ours counts.
 */
/** What a building does for its province, its neighbours or its country, beyond the figures every building has. `by`: how much one of them does; `most`: all of them together. */
export type Duty =
  /** here */ 'harm' | 'dead' | 'dike' | 'works' | 'study' | 'fight' | 'town' | 'drill' | 'settle'
  /** the whole country */ | 'fever' | 'healAll' | 'weary' | 'influence' | 'agents' | 'guard' | 'catch' | 'smugglers' | 'men' | 'food' | 'sun' | 'closer' | 'mend' | 'officers';
export interface DutyRow { key: Duty; by: number; most: number; /** Where it is felt: its province, the next ones too, or the whole country. */ wide: 'here' | 'near' | 'land'; says: string }
const du = (key: Duty, by: number, most: number, wide: DutyRow['wide'], says: string): DutyRow => ({ key, by, most, wide, says });
export const DUTIES: Readonly<Record<string, readonly DutyRow[]>> = {
  'CIV-01': [du('fever', 0.05, 0.3, 'land', 'Epidemics are 5% rarer for each hospital')],
  'CIV-04': [du('harm', 0.35, 0.35, 'here', 'Strikes and disasters do 35% less damage to buildings here')],
  'CIV-05': [du('dead', 0.5, 0.5, 'here', 'Half as many civilians die here, in strikes and in disasters')],
  'CIV-06': [du('fever', 0.04, 0.3, 'land', 'Clean water: epidemics are 4% rarer')],
  'CIV-07': [du('works', 0.2, 0.2, 'near', 'Factories here and next door work 20% faster')],
  'CIV-08': [du('healAll', 0.15, 0.3, 'land', 'The wounded return 15% sooner, everywhere'), du('fever', 0.15, 0.3, 'land', 'Epidemics are 15% rarer')],
  'CIV-09': [du('food', 0.02, 0.08, 'land', 'Water for the fields: 2% more food')],
  'CIV-10': [du('dike', 0.7, 0.7, 'here', 'Floods here do 70% less harm')],
  'GOV-07': [du('settle', 0.03, 0.03, 'near', 'Captured land here and next door comes to terms with us faster')],
  'GOV-08': [du('guard', 0.02, 0.08, 'land', 'Foreign agents are caught more often')],
  'GOV-09': [du('influence', 1, 3, 'land', '1 more Influence every turn')],
  'GOV-11': [du('smugglers', 0.15, 0.6, 'land', 'Smugglers bring 15% less to the countries we cut off')],
  'GOV-12': [du('agents', 0.2, 0.4, 'land', 'Our agents get in 20% faster'), du('guard', 0.04, 0.12, 'land', 'Foreign agents are caught more often')],
  'MIL-12': [du('town', 0.35, 0.35, 'here', 'The town takes 35% less from attacks and strikes')],
  'MIL-13': [du('fight', 0.6, 0.6, 'here', 'Our units defend this province 15% better')],
  'MIL-14': [du('men', 0.03, 0.15, 'land', '3% more people of service age come forward'), du('mend', 0.25, 0.25, 'near', 'Units here and next door refill 25% faster')],
  'MIL-17': [du('officers', 2, 6, 'land', 'New units start with more experience')],
  'MIL-15': [du('drill', 0.5, 0.5, 'near', 'Exercises here and next door cost half as much')],
  'IND-09': [du('study', 0.3, 0.3, 'here', 'Factories here work out new weapons 30% faster')],
  'IND-10': [du('food', 0.025, 0.1, 'land', 'Every farm gives 2.5% more')],
  'IND-11': [du('works', 0.3, 0.3, 'near', 'Factories here and next door work 30% faster')],
  'LIF-06': [du('fever', 0.02, 0.1, 'land', 'Epidemics are 2% rarer')],
  'LIF-07': [du('weary', 0.08, 0.32, 'land', 'The people tire of a war 8% more slowly')],
  'TRN-08': [du('closer', 300, 300, 'near', 'Troops here and next door are supplied as if they stood 300 km closer to home')],
  'PWR-09': [du('sun', 0.12, 0.36, 'land', 'Sun and wind give 12% more: nothing is lost at night')],
  'NXT-12': [du('study', 0.05, 0.15, 'land', 'All our factories work out new weapons 5% faster')],
};
/** What one's own monument can be raised for; it grows with age (docs/SPEC_DOMINATION.md 9.1). `by` on the day it opens, `most` after `years`. */
export const MONUMENT = {
  code: 'LIF-08', years: 10, most: 3,
  gifts: {
    support: { label: 'Support', says: 'The people stand behind their government', by: 1, most: 3 },
    influence: { label: 'Influence', says: 'The world knows it', by: 1, most: 3 },
    morale: { label: 'Morale', says: 'The people tire of a war more slowly', by: 0.05, most: 0.15 },
    visitors: { label: 'Visitors', says: 'Money from everybody who comes to see it', by: 0.001, most: 0.004 },
  },
} as const;
export type MonumentGift = keyof typeof MONUMENT.gifts;

/** What a monument gives of its kind at this hour: more with every year, until it is ten. */
export const monumentNow = (gift: MonumentGift, s: { doneAt: number }, t: number): number => { const g = MONUMENT.gifts[gift]; return g.by + (g.most - g.by) * Math.max(0, Math.min(1, (t - s.doneAt) / (MONUMENT.years * 8640))); };

export const WORK = {
  /** Brigades in the province of a working hospital, or the next one, get their losses back this many times as fast. */
  hospital: { code: 'CIV-01', heal: 1.5, /** How likely a fever breaks out where one stands, against anywhere else. */ fever: 0.5 },
  /** ...and a flood where a dam holds the river. */
  dam: { code: 'PWR-05', floods: 0.4 },
  /** Troops within `near` km of a supply depot are fed as if they stood `further` km closer to home. */
  depot: { code: 'TRN-06', near: 400, further: 150 },
  /** A radar station warns like a radar vehicle (config/warfare EW.radar): no surprise from the air within this, and air defence that fires better. */
  radar: { code: 'MIL-05', km: 300 },
  /** A central bank takes this share off what the state pays on its debt. A second one does nothing more. */
  bank: { code: 'GOV-05', interest: 0.1 },
  /** Grain and fuel reserves hold this many times what a supply depot does. */
  reserve: { code: 'TRN-07', depots: 3 },
  /** Police and cyber commands catch foreign agents: this much of the chance to a point of security, up to `most`. */
  guard: { perPoint: 0.04, most: 0.2 },
} as const;
