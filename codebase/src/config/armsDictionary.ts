/**
 * THE ARMS DICTIONARY (D3; docs/SPEC_ARMS.md). One table for what the arms track reads. A1: the four made stocks and the works that make them. The plants, the
 * missiles and how units age are added by their slices. Page: docs/ARMS_DICTIONARY.md (`node scripts/combat-dict.mjs`). Checks: scripts/check/armsChecks.ts.
 *
 * Time is turns. A unit of a stock is what the works below make a few of a turn; it stands for nothing else.
 * What civil industry makes and uses of steel, aluminium, electronics and chemicals never passes through the state's depot: only what the works on the map make does.
 */
import type { Bag } from './stockpiles';

export type MadeStock = 'STEEL' | 'ALLOY' | 'CHIPS' | 'BLAST';
export const MADE: readonly MadeStock[] = ['STEEL', 'ALLOY', 'CHIPS', 'BLAST'];
const made: ReadonlySet<string> = new Set(MADE);
export const isMade = (id: string): id is MadeStock => made.has(id);

/** What one works makes a turn, and burns for it. Short of anything it burns, it makes that much less. Electronics are the dearest to make and the most wanted. */
export const WORKS: Record<MadeStock, { code: string; makes: number; burns: Bag }> = {
  STEEL: { code: 'IND-01', makes: 10, burns: { METAL: 10, POWER: 4 } },
  ALLOY: { code: 'IND-02', makes: 8, burns: { METAL: 8, POWER: 6 } },
  CHIPS: { code: 'IND-03', makes: 4, burns: { RARE: 4, POWER: 2 } },
  BLAST: { code: 'IND-04', makes: 10, burns: { OIL: 3, POWER: 3 } },
};
export const WORKS_BY_CODE = new Map(MADE.map((id) => [WORKS[id].code, id]));

/** A country starts with one works of each kind for every step its output passes (dollars a year). The smallest have none and buy. */
export const START_WORKS = [0.25e12, 2e12, 8e12];
/** Zones that must stay free in a province after a starting works takes one. */
export const START_ROOM = 3;
/** Of each made stock: what every depot holds at the start, however small the country (a first base or two), and the least a depot can hold. */
export const MADE_DEPOT = { opening: 20, least: 300 };

/** The market price of what is made is the price of what goes into it, times this for the work. Ammunition is priced off its metal alone. */
export const WORK_MARKUP = 1.6;

/** Steel in the big things a state builds, on top of materials. The steelworks itself needs none, so nobody is locked out. */
export const STEEL_IN: Record<string, number> = {
  'MIL-03': 6, 'MIL-04': 3, 'MIL-06': 3, 'MIL-08': 5, 'IND-02': 4, 'IND-03': 3, 'IND-04': 4, 'PWR-02': 20, 'PWR-05': 12,
  'BASE-ACADEMY': 2, 'BASE-AIR': 5, 'BASE-NAVAL': 10,
};
