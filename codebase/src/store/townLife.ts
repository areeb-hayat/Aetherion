/** How many people a province's towns hold today and how well they live, for the look of the towns on the map. Nothing here changes a figure of the game: it reads
 *  the country's income a head as it grows, what war has cost it, what has been built in the province, and how big its town is. */
import { baseInfra, infraEffects, mergeLevels } from '@/sim/infrastructure';
import { perCapitaFor, provinceGdp } from '@/sim/economy';
import { devIndex } from '@/config/economy';
import { growthMultiplier } from '@/sim/nationLedger';
import { populationFactor, yearsElapsed } from '@/sim/growth';
import { cityPeople, zonesOf } from '@/sim/zones';
import { developmentIndex } from '@/store/buildings';
import { useEconomyStore } from '@/store/economyStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';

export const TOWN_LIFE = {
  /** Dollars a head a year from which a town counts as getting by, and as rich. */
  poor: 5000, rich: 20000,
  /** A town twice the size earns about a tenth more a head: the known rule for cities all over the world (output goes with people to the power 1.15). */
  bigger: 0.15,
  /** The smallest place counted as a town of its own. */
  least: 10_000,
} as const;

const place = (id: number) => useWorldStore.getState().provinces.get(id);
/** The people of a province's biggest town, never more than the province holds. */
const townOf = (pid: number) => { const most = Math.max(0, ...zonesOf(pid).map(cityPeople)); return Math.max(TOWN_LIFE.least, Math.min(most, place(pid)?.data.population ?? 0)); };

// what the size of its towns does to the average head of each country, so that the country as a whole stays as rich as it is
let usual: { world: unknown; rev: number; by: Map<string, number> } | null = null;
function usualOf(nation: string): number {
  const w = useWorldStore.getState();
  if (!usual || usual.world !== w.provinces || usual.rev !== w.sovereigntyRev) {
    const sums = new Map<string, [number, number]>();
    for (const p of w.provinces.values()) { const n = p.data.population; if (p.isSea || !p.nationId || !(n > 0)) continue; const s = sums.get(p.nationId) ?? [0, 0]; s[0] += n * townOf(p.id) ** TOWN_LIFE.bigger; s[1] += n; sums.set(p.nationId, s); }
    usual = { world: w.provinces, rev: w.sovereigntyRev, by: new Map([...sums].map(([k, [a, b]]) => [k, a / b])) };
  }
  return usual.by.get(nation) ?? 1;
}

/** How many times its opening number of people a province holds today: births, and those its new work has drawn in. */
export function peopleTimes(pid: number): number {
  const p = place(pid), n = p?.data.population ?? 0; if (!p?.nationId || !(n > 0)) return 1;
  return populationFactor(p.nationId, yearsElapsed(useSimStore.getState().gameHours)) + (developmentIndex().provinces.get(pid)?.migrants ?? 0) / n;
}

/** Dollars a head a year in a province today. */
export function incomeOf(pid: number): number {
  const p = place(pid), n = p?.data.population ?? 0; if (!p?.nationId || !(n > 0)) return 0;
  const base = baseInfra(p, devIndex(perCapitaFor(p.nationId))), dev = developmentIndex().provinces.get(pid);
  const built = infraEffects(mergeLevels(base, useEconomyStore.getState().built[pid])).gdpMult / infraEffects(base).gdpMult;
  const scar = p.nationId === useSessionStore.getState().playerNation ? useEconomyStore.getState().growth.scar : 1; // what war and sanctions have cost us
  const made = provinceGdp(p.nationId, n, p.data.economy.resourceOutput, growthMultiplier(p.nationId, scar)) * built * (1 + (dev ? dev.gdp + dev.level : 0));
  return (made / n) * (townOf(pid) ** TOWN_LIFE.bigger / usualOf(p.nationId));
}

/** From 0 (poor) over 1 (getting by) to 2 (rich): the two marks above lie halfway between, and a town in between has some houses of each. In steps of an eighth. */
export const wealthFrom = (income: number): number => (income > 0 ? Math.round(8 * Math.min(2, Math.max(0, 0.5 + Math.log(income / TOWN_LIFE.poor) / Math.log(TOWN_LIFE.rich / TOWN_LIFE.poor)))) / 8 : 0);
export const wealthOf = (pid: number): number => wealthFrom(incomeOf(pid));
