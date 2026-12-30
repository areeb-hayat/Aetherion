/** Everything built has health (docs/SPEC_DOMINATION.md 4.1): from 1 (whole) to 0 (a ruin). How much one blow takes goes by how strong the thing is; one table for all of it. */
export const HEALTH = {
  /** Under this it stands still. */
  stops: 0.5,
  /** At or under this nothing of it is left. */
  gone: 0.02,
  /** Each level makes it so much stronger. */
  perLevel: 0.25,
  /** What a blow takes that nobody has weighed (a raid, saboteurs), before its strength. */
  blow: 0.7,
  /** Left alone for so many days it mends by so much a turn, without money. */
  quietDays: 21, mendsBy: 0.015,
  /** A turn of enemy troops on the zone, for a brigade at full strength, before its strength. */
  troops: 0.45,
  /** Putting it right, as a share of building it new, for all of its health. */
  cost: 0.6, days: 0.7,
} as const;
const STRONG: Readonly<Record<string, number>> = { 'MIL-03': 4, 'MIL-10': 3, 'MIL-11': 5, 'MIL-08': 2, 'MIL-07': 1.6, 'MIL-04': 1.3, 'MIL-09': 1.5, 'MIL-13': 5, 'MIL-12': 2, 'MIL-17': 1.3, 'MIL-18': 2.5, 'MIL-19': 3, 'MIL-16': 1.6, 'CIV-10': 2.5, 'CIV-05': 2.5, 'PWR-02': 2.5, 'NXT-01': 2, 'PWR-05': 5, AIR_BASE: 1.5, NAVAL_YARD: 1.8, ACADEMY: 1.3 };
const SOFT = /^(LIF|SOC|CIV|GOV)-/;
/** How strong it is: a farm or a school 0.8, a works 1, a factory or station 1.4, a bunker, a silo or a dam 3 to 5. */
export const strongOf = (code: string | null, level = 1): number => (STRONG[code ?? ''] ?? (!code || SOFT.test(code) || /^RES-(0[4-9]|1[3-8]|24)$/.test(code) ? 0.8 : /^(IND|PWR|MIL)-/.test(code) ? 1.4 : 1)) * (1 + HEALTH.perLevel * (Math.max(1, level) - 1));
