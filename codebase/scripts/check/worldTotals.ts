/** The world's books at one moment, to prove a change did not move them: output, revenue, tax, growth, people and unrest, summed over every sovereign nation and every
 *  land province. Uses only what the game already had before config/developments, so the same file measures the old tree and the new one. */
import { useWorldStore } from '@/store/worldStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { nationLedger, populationNow } from '@/sim/nationLedger';
import { growthRate, yearsElapsed } from '@/sim/growth';
import { isSovereign } from '@/sim/sovereignty';
import { useSimStore } from '@/store/simStore';
import { POLITICS } from '@/config/autonomy';

export interface Totals { nations: number; gdp: number; revenue: number; tax: number; growth: number; people: number; unrest: number; insurgent: number; provinces: number; /** Unrest where there is no war: a war of a great power moves the mean of the world by itself. */ peace?: number }

export function worldTotals(): Totals {
  const w = useWorldStore.getState();
  const years = yearsElapsed(useSimStore.getState().gameHours);
  const t: Totals = { nations: 0, gdp: 0, revenue: 0, tax: 0, growth: 0, people: 0, unrest: 0, insurgent: 0, provinces: 0 };
  let gw = 0;
  for (const id of w.nations.keys()) {
    if (!isSovereign(id)) continue;
    const l = nationLedger(id);
    if (!l) continue;
    t.nations++; t.gdp += l.gdp; t.revenue += l.revenue.total; t.tax += l.revenue.tax;
    t.growth += growthRate(id, years) * l.gdp; gw += l.gdp;
    t.people += populationNow(id);
  }
  t.growth = gw > 0 ? t.growth / gw : 0;
  let pw = 0, qw = 0, quiet = 0;
  const { warStanding } = useDiplomacyStore.getState(), war = new Map([...w.nations.keys()].map((n) => [n, warStanding(n).atWar]));
  const pol = usePoliticsStore.getState();
  for (const p of w.provinces.values()) {
    if (p.isSea || !p.nationId || !(p.data.population > 0)) continue;
    const u = pol.unrestOf(p);
    t.unrest += u * p.data.population; pw += p.data.population; t.provinces++;
    if (!war.get(p.nationId)) { quiet += u * p.data.population; qw += p.data.population; }
    if (u >= POLITICS.unrest.insurgencyThreshold) t.insurgent++;
  }
  t.unrest = pw > 0 ? t.unrest / pw : 0;
  t.peace = qw > 0 ? quiet / qw : 0;
  return t;
}
