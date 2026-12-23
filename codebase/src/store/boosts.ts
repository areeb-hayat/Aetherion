/**
 * Booms and slumps the government can cause (play test: a boom could not be achieved and a crisis could not happen).
 * A boost lifts or cuts a nation's growth by `perYear` (log points) over a window; its effect on output eases in over 60 days
 * and the gain or loss stays when the window ends (it is a level shift, not a loan). Closed form, saved with the campaign.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { growthPace } from '@/sim/growth';
import { deferredStorage } from '@/lib/deferredStorage';

export interface Boost { id: number; nation: string; label: string; perYear: number; from: number; years: number }
interface State { list: Boost[]; seq: number }
export const useBoosts = create<State>()(persist(() => ({ list: [], seq: 0 } as State), { name: 'aetherion-boosts', version: 1, storage: deferredStorage() as never }));
export const resetBoosts = () => useBoosts.setState({ list: [], seq: 0 });

const YEAR = 8766;
const RAMP = 60 * 24;

export function addBoost(nation: string, label: string, perYear: number, years: number, from: number): void {
  const s = useBoosts.getState();
  useBoosts.setState({ list: [...s.list, { id: s.seq, nation, label, perYear, from, years }], seq: s.seq + 1 });
}

/* The list only grows (a boost's gain stays), and every ledger reads it: indexed by nation, rebuilt when the list changes. */
let indexed: Boost[] | null = null;
let byNation = new Map<string, Boost[]>();
function of(nation: string): Boost[] {
  const { list } = useBoosts.getState();
  if (list !== indexed) {
    indexed = list;
    byNation = new Map();
    for (const b of list) {
      const own = byNation.get(b.nation);
      if (own) own.push(b);
      else byNation.set(b.nation, [b]);
    }
  }
  return byNation.get(nation) ?? [];
}

/** Growth factor from every boost of `nation` as of `hours`. 1 when there are none. */
export function boostFactor(nation: string, hours: number): number {
  let x = 0;
  for (const b of of(nation)) {
    if (hours <= b.from) continue;
    // in a shorter campaign it comes sooner and is over sooner; the gain is the same
    const t = Math.min((hours - b.from) * growthPace(), b.years * YEAR);
    const ease = Math.min(1, ((hours - b.from) * growthPace()) / RAMP);
    x += b.perYear * (t / YEAR) * ease;
  }
  return Math.exp(x);
}

/** The growth the boosts add right now (a rate a year): what voters and the Nation drawer see of a boom or a slump. */
export function boostRate(nation: string, hours: number): number {
  let r = 0;
  for (const b of of(nation)) if (hours > b.from && hours < b.from + (b.years * YEAR) / growthPace()) r += growthPace() * b.perYear * Math.min(1, ((hours - b.from) * growthPace()) / RAMP);
  return r;
}

/** Boosts running now for a nation (for the screen: a boom or slump badge). */
export function boostsOf(nation: string, hours: number): (Boost & { running: boolean; effect: number })[] {
  return of(nation).map((b) => ({ ...b, running: hours < b.from + (b.years * YEAR) / growthPace(), effect: Math.exp(b.perYear * Math.min(b.years, (Math.max(0, hours - b.from) * growthPace()) / YEAR)) - 1 }));
}
