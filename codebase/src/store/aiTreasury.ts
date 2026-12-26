/**
 * ============================================================================
 *  DAISY DOCTRINE — THE AI'S TREASURIES  (slice E1)
 * ============================================================================
 *  Every AI nation holds money like the player: it opens with the same reserves the ledger gives anyone, takes in its surplus and a set-aside of its
 *  revenue, pays the monthly upkeep of what it raised this campaign, and PAYS for what it builds, raises and repairs. It is settled lazily, a month at a
 *  time, the first time a nation is asked (no daily pass over the world), from last month's ledger: the same books the player reads.
 *  Saved with the campaign ('aetherion-ai-treasury').
 */
import { running } from '@/sim/bits';
import { effectsOf } from '@/sim/buildingChannel';
import { tradeKeptOf } from '@/sim/tradeChannel';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { AI_TREASURY } from '@/config/aiTreasury';
import { openingLedger, nationLedger } from '@/sim/nationLedger';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { isActive } from '@/sim/units';
import { useMarket } from '@/store/stockTrade';

interface Entry { m: number; at: number }
interface State { money: Record<string, Entry>; reset: () => void }

export const useAiTreasury = create<State>()(
  persist(
    (set) => ({ money: {}, reset: () => set({ money: {} }) }),
    { name: 'aetherion-ai-treasury', version: 1, storage: deferredStorage<Partial<State>>(), partialize: (s) => ({ money: s.money }) },
  ),
);
export const resetAiTreasury = () => useAiTreasury.getState().reset();

/** Write down what a nation holds. Hundreds of payments fall in one run of the world's work: they share one copy of the books. */
let own: unknown = null, ownRun = 0;
function put(nation: string, e: Entry): void {
  const { money } = useAiTreasury.getState();
  if (running.id && ownRun === running.id && own === money) { money[nation] = e; return useAiTreasury.setState({ money }); }
  own = { ...money, [nation]: e }; ownRun = running.id;
  useAiTreasury.setState({ money: own as State['money'] });
}

/** A year of what an AI nation's raised units cost to keep (only those raised this campaign carry an upkeep: the starting forces are in its defence budget). */
function raisedUpkeep(nation: string): number {
  let n = 0;
  for (const u of useUnitStore.getState().units) if (u.nation === nation && u.upkeep !== undefined && isActive(u)) n += u.upkeep;
  return n;
}

/** What is left of a year: what it sells abroad first fills the hole in its budget; a hole of its own is covered by bonds, but dearer imports come out of its reserves. */
export const aiSurplus = (balance: number, trade: number): number => Math.max(Math.min(0, trade), balance + trade);

/** A year of what an AI nation takes in: its budget's income, and what its landmarks and wonders bring it, as ours do us. `known` is that last part. */
export function aiIncome(nation: string): { revenue: number; known: number; balance: number } {
  const l = nationLedger(nation), fx = effectsOf(nation), known = fx.visitors * tradeKeptOf(nation) + (l && l.gdp > 0 ? (fx.known * l.revenue.tax) / l.gdp : 0);
  return { revenue: (l?.revenue.total ?? 0) + known, known, balance: (l?.balance ?? 0) + known };
}
/** Bring a nation's money up to the last whole month and return it. */
function settle(nation: string): Entry {
  const hours = useSimStore.getState().gameHours;
  const held = useAiTreasury.getState().money[nation];
  let e: Entry = held ?? { m: openingLedger(nation)?.treasury ?? 0, at: 0 };
  const months = Math.floor((hours - e.at) / AI_TREASURY.monthHours);
  if (months > 0) {
    const { revenue, balance } = aiIncome(nation);
    const net = useMarket.getState().tradeNet[nation] ?? 0;
    const perYear = aiSurplus(balance, net) + AI_TREASURY.setAsideShare * revenue - raisedUpkeep(nation);
    const m = Math.min(AI_TREASURY.capYears * revenue, Math.max(0, e.m + (perYear * months) / 12));
    e = { m, at: e.at + months * AI_TREASURY.monthHours };
  }
  if (e !== held) put(nation, e);
  return e;
}

/** What an AI nation holds now. */
export const aiMoney = (nation: string): number => settle(nation).m;

/** Money comes in (a deal with the player). The yearly ceiling still trims it at the next month. */
export function aiReceive(nation: string, amount: number): void {
  const e = settle(nation);
  if (amount > 0) put(nation, { ...e, m: e.m + amount });
}

/** Pay `amount`; false (and nothing paid) when the treasury is short. */
export function aiPay(nation: string, amount: number): boolean {
  const e = settle(nation);
  if (amount > e.m) return false;
  put(nation, { ...e, m: e.m - amount });
  return true;
}
