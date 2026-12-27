/**
 * What a shortage of stock does, for the systems that feel it (brief 3, step 3): units on the march, orders, builds, the economy.
 * store/stockpiles publishes the share of each nation's need that went unmet last turn; nothing here imports a store, so anything
 * can read it (the same shape as sim/damageChannel). Absent = all met.
 */
import { STOCK_RULES, type StockId } from '@/config/stockpiles';
import { statecraft } from '@/sim/statecraftChannel';

let unmet: Readonly<Record<string, Partial<Record<StockId, number>>>> = {};
export function publishUnmet(m: Readonly<Record<string, Partial<Record<StockId, number>>>>) {
  unmet = m;
}
/** What lies in a country's depots (store/stockpiles sets it), for the stores that load before the depots do. */
export const depot = { of: (_nation: string, _id: StockId): number => 0 };
/** Whether a country is close enough to sell us uranium (store/dealCase knows how close we are). */
export const uraniumFriend = { is: (_seller: string): boolean => true };
/** The share (0..1) of `nation`'s need for `id` that went unmet last turn. */
export const unmetOf = (nation: string, id: StockId): number => unmet[nation]?.[id] ?? 0;
export const isShort = (nation: string, id: StockId): boolean => 1 - unmetOf(nation, id) < STOCK_RULES.shortBelow;

const B = STOCK_RULES.bite;
/** Output (and so tax) multiplier: a blackout costs `powerOutput` at its worst. */
export const powerMult = (nation: string): number => 1 - B.powerOutput * unmetOf(nation, 'POWER');
/** How fast units move: 1 when there is oil, down to `slowFloor` when there is none. */
export const oilPace = (nation: string): number => Math.max(B.slowFloor, 1 - B.oilSlow * unmetOf(nation, 'OIL'));
/** Why `nation` cannot fly or sail today, or null. */
export const oilRefusal = (nation: string): string | null => (unmetOf(nation, 'OIL') > B.refuseAbove ? 'No oil: the depots are dry, sorties and sailing are refused' : null);
/** How fast builds and recruiting go: 1 when there is metal and rare materials, 0 when either has run out. */
export const buildPace = (nation: string): number => Math.max(0, 1 - B.buildSlow * Math.max(unmetOf(nation, 'METAL'), unmetOf(nation, 'RARE')));
/** The days a build of `days` will really take while things are as short as now: what is promised must be what comes. */
export const realDays = (nation: string, days: number): number => days / Math.max(0.1, 1 - (1 - buildPace(nation) > 1 - STOCK_RULES.shortBelow ? 1 - buildPace(nation) : 0));
/** Why building goes slowly now, in a sentence, or null. */
export const slowWhy = (nation: string): string | null => {
  const p = buildPace(nation), metal = unmetOf(nation, 'METAL') >= unmetOf(nation, 'RARE');
  return 1 - p <= 1 - STOCK_RULES.shortBelow ? null : `Short of ${metal ? 'metal' : 'rare earths'}: building ${p < 0.1 ? 'almost stands still' : `goes at ${Math.round(p * 100)}% of its pace`}.`;
};
/** Why `nation` cannot raise a unit today, or null. */
export const recruitRefusal = (nation: string): string | null => {
  const limit = statecraft().armsLimit(nation); // a peace treaty can cap an army (S7)
  if (limit) return limit;
  const m = Math.max(unmetOf(nation, 'METAL'), unmetOf(nation, 'RARE'));
  return m > B.refuseAbove ? `No ${unmetOf(nation, 'METAL') >= unmetOf(nation, 'RARE') ? 'materials' : 'rare materials'}: recruiting is paused` : null;
};
