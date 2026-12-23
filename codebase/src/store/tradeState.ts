/**
 * Trade as a weapon: what is on record (slice S8). Sanctions themselves stay in the diplomacy store; here is which sectors they are aimed at, bans on arms
 * and technology sales, closed borders, smugglers' doors that are shut, duties promised away, and the picture of the sea the last turn left (what each
 * country's ships still carry). The picture is saved, so a reloaded game trades the same way. store/tradeTurn writes it; everybody reads it here.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { SECTOR_ORDER, SECTORS, type Sector } from '@/config/tradeRules';
import type { StockId } from '@/config/stockpiles';
import type { TradeCategory } from '@/sim/trade';
import { dirKey } from '@/sim/diplomacy';
import { publishSanctionAims, publishTradeKept } from '@/sim/tradeChannel';
import { useDiplomacyStore } from '@/store/diplomacyStore';

/** Somebody's ships hold a gate (sim/lanes) against a country, or against everyone ('*'). */
export interface HeldGate { gate: number; against: string; by: string; share: number }
export interface Picture {
  /** Share of its sea trade each country's ships still carry; absent: all of it. */
  open: Record<string, number>;
  /** Share its merchant ships lose on the open sea, and the share of what is stopped that smugglers bring through. */
  raid: Record<string, number>;
  leak: Record<string, number>;
  gates: HeldGate[];
  /** Share of all its trade that still moves, sanctions, wars, blockades and closed borders counted: its books read this. */
  kept: Record<string, number>;
}
interface State {
  /** "A>B": what A's sanctions on B are aimed at. Absent: everything. */
  sectors: Record<string, Sector[]>;
  /** "A>B": A sells B no arms and no technology. */
  controls: Record<string, true>;
  /** "A>B": A has closed its border to B. */
  borders: Record<string, true>;
  /** "A>B": A lets no aircraft of B cross it. */
  skies: Record<string, true>;
  /** "A>B": A has promised to levy no duty on B's goods until this hour. */
  pledges: Record<string, number>;
  /** "A>B": goods for A may not pass through B until this hour. */
  doors: Record<string, number>;
  /** Countries whose own government has stopped the smugglers. */
  honest: Record<string, true>;
  picture: Picture;
  turn: number;
  /** A mark of everything the pattern of trade was last formed from: another mark, and it is formed again. */
  sign: number;
  /** The last hour a warning about something was given, so it is not given every turn. */
  told: Record<string, number>;
  rev: number;
}
const clear = (): Picture => ({ open: {}, raid: {}, leak: {}, gates: [], kept: {} });
const fresh = (): State => ({ sectors: {}, controls: {}, borders: {}, skies: {}, pledges: {}, doors: {}, honest: {}, picture: clear(), turn: -1, sign: 0, told: {}, rev: 0 });
export const useTradeState = create<State>()(persist(fresh, { name: 'aetherion-trade', version: 1, storage: deferredStorage() as never }));
export const resetTradeState = (): void => useTradeState.setState((s) => ({ ...fresh(), rev: s.rev + 1 }));
export const T = (): State => useTradeState.getState();
export const setTrade = (f: (s: State) => Partial<State>): void => useTradeState.setState((s) => ({ ...f(s), rev: s.rev + 1 }));

// the books of every nation read what the last turn left, also after a game is loaded
let told: Picture | null = null, aimed: State['sectors'] | null = null;
const tell = (s: State) => {
  if (s.picture !== told) { told = s.picture; publishTradeKept(new Map(Object.entries(s.picture.kept))); }
  if (s.sectors !== aimed) { aimed = s.sectors; publishSanctionAims(Object.fromEntries(Object.entries(s.sectors).map(([k, l]) => [k, l.reduce((n, x) => n + SECTORS[x].weight, 0)]))); }
};
tell(T());
useTradeState.subscribe(tell);

/* ---- what is barred ---------------------------------------------------------------------------------------------------- */

/** What A's sanctions on B are aimed at: nothing, or a list. */
export function sanctionedSectors(a: string, b: string): readonly Sector[] {
  const k = dirKey(a, b);
  return (useDiplomacyStore.getState().sanctions[k] ?? []).includes('SANCTIONS') ? T().sectors[k] ?? SECTOR_ORDER : NONE;
}
const NONE: readonly Sector[] = [];
/** The share of full sanctions a list of sectors comes to. */
export const weightOfSectors = (l: readonly Sector[]): number => l.reduce((n, s) => n + SECTORS[s].weight, 0);
export const sectorOfStock = (id: StockId): Sector => SECTOR_ORDER.find((s) => SECTORS[s].stocks.includes(id))!;
export const sectorOfCategory = (c: TradeCategory): Sector => SECTOR_ORDER.find((s) => SECTORS[s].category === c)!;
/** Are loans and stakes between the two stopped, by either? */
export const moneyBarred = (a: string, b: string): boolean => {
  const s = useDiplomacyStore.getState().sanctions;
  return (s[dirKey(a, b)] ?? []).includes('EMBARGO') || (s[dirKey(b, a)] ?? []).includes('EMBARGO') || sanctionedSectors(a, b).includes('MONEY') || sanctionedSectors(b, a).includes('MONEY');
};
export const armsBanned = (seller: string, buyer: string): boolean => !!T().controls[dirKey(seller, buyer)];
/** Has the first shut its sky to the second? */
export const skyClosed = (over: string, to: string): boolean => !!T().skies[dirKey(over, to)];
export const borderClosed = (a: string, b: string): boolean => { const l = T().borders; return !!l[dirKey(a, b)] || !!l[dirKey(b, a)]; };
