/** How well a province's people live, for the look of the towns on the map. Nothing here changes a figure of the game: it reads what the province makes (store/provinceLife), what has been built
 *  there, and how many live from it. */
import { outputScale } from '@/sim/developments';
import { baseInfra, tierLift, mergeLevels } from '@/sim/infrastructure';
import { perCapitaFor } from '@/sim/economy';
import { devIndex } from '@/config/economy';
import { developmentIndex } from '@/store/buildings';
import { useEconomyStore } from '@/store/economyStore';
import { madeIn, peopleOf } from '@/store/provinceLife';
import { useWorldStore } from '@/store/worldStore';
export { peopleTimes } from '@/store/provinceLife';

export const TOWN_LIFE = {
  /** Dollars a head a year from which a town counts as getting by, and as rich. */
  poor: 5000, rich: 20000,
} as const;

/** What a province makes a year today: its share of the country, and what has been built in it. */
export function outputOfProvince(pid: number): number {
  const p = useWorldStore.getState().provinces.get(pid); if (!p?.nationId || p.isSea || !(p.data.population > 0)) return 0;
  const base = baseInfra(p, devIndex(perCapitaFor(p.nationId))), dev = developmentIndex().provinces.get(pid);
  const built = useEconomyStore.getState().built[pid], made = madeIn(pid);
  return made * (1 + (dev ? dev.gdp + dev.level : 0)) + (built ? tierLift(p, base, mergeLevels(base, built), made * outputScale(perCapitaFor(p.nationId))).gdp : 0);
}
/** Dollars a head a year in a province today. */
export const incomeOf = (pid: number): number => { const n = peopleOf(pid); return n > 0 ? outputOfProvince(pid) / n : 0; };

/** From 0 (poor) over 1 (getting by) to 2 (rich): the two marks above lie halfway between, and a town in between has some houses of each. In steps of an eighth. */
export const wealthFrom = (income: number): number => (income > 0 ? Math.round(8 * Math.min(2, Math.max(0, 0.5 + Math.log(income / TOWN_LIFE.poor) / Math.log(TOWN_LIFE.rich / TOWN_LIFE.poor)))) / 8 : 0);
export const wealthOf = (pid: number): number => wealthFrom(incomeOf(pid));
