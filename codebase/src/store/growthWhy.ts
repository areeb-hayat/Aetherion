/**
 * One plain sentence for the Nation drawer: what is moving the growth figure and the balance
 * ("Growth -0.6%: war scar, high debt service. Budget -3.9% of output.").
 * Reads the live stores; no state of its own.
 */
import { strainOf, useEconomyStore } from '@/store/economyStore';
import { nextTurnMoney } from '@/store/nextTurn';
import { useSimStore } from '@/store/simStore';
import { boostNow, boostRate, boostsOf } from '@/store/boosts';
import { growthRate, strainDrag, yearsElapsed } from '@/sim/growth';
import { playerActor } from '@/store/diplomacyStore';
import { META } from '@/config/meta';
import { manpowerDrag } from '@/store/recruit';
import { populationNow } from '@/sim/nationLedger';

/** The growth rate a year: trend and cycle, less strain, plus every running boom or slump. */
export function growthNow(nation: string, hours: number = useSimStore.getState().gameHours): number {
  const g = useEconomyStore.getState().growth;
  return (g.lastTick > 0 ? g.rate : growthRate(nation, yearsElapsed(hours))) + boostRate(nation, hours);
}

export interface GrowthPart { says: string; by: number }
/** Everything that moves the growth figure, each with what it does, largest first; together they are the figure. The same works opened many times is one line. */
export function growthParts(nation: string, h: number = useSimStore.getState().gameHours): GrowthPart[] {
  const own = growthRate(nation, yearsElapsed(h)), out: GrowthPart[] = [{ says: "The economy's own pace", by: own }], by = new Map<string, number>();
  for (const b of boostsOf(nation, h)) if (b.running && h > b.from) by.set(b.label, (by.get(b.label) ?? 0) + boostNow(b, h));
  const lost = growthNow(nation, h) - boostRate(nation, h) - own;
  if (nation === playerActor() && lost < -1e-6) {
    const w = strainOf(nation), raw = strainDrag(w), fit = raw > 0 ? -lost / raw : 0;
    for (const x of w.each) out.push({ says: x.says, by: -strainDrag({ wars: 0, sanctions: 0, insurgencies: 0, ...x.weighs }) * fit * (raw / Math.max(1e-9, w.each.reduce((n, y) => n + strainDrag({ wars: 0, sanctions: 0, insurgencies: 0, ...y.weighs }), 0))) });
    if (!w.each.length) out.push({ says: 'War, sanctions and revolts', by: lost });
  } else if (Math.abs(lost) > 1e-6) out.push({ says: 'War, sanctions and revolts', by: lost });
  for (const [says, x] of by) out.push({ says, by: x });
  return out.sort((a, b) => Math.abs(b.by) - Math.abs(a.by));
}

export function growthWhy(nation: string): string {
  const h = useSimStore.getState().gameHours;
  const eco = useEconomyStore.getState(), l = eco.ledger;
  const rate = growthNow(nation, h);
  const pts = (x: number) => `${x >= 0 ? '+' : '-'}${Math.abs(x * 100).toFixed(1)}`;
  const why = growthParts(nation, h).filter((p) => Math.abs(p.by) >= 0.0005).slice(0, 4).map((p) => `${p.says.replace(/^(The|War|A)\b/, (c) => c.toLowerCase())} ${pts(p.by)}`);
  if (eco.growth.scar < 0.98) why.push('war scar');
  if (manpowerDrag(nation, populationNow(nation)) > 0.005) why.push('workers in uniform');
  if (l && l.spending.debtInterest > META.dilemmas.balanceShare * l.revenue.total) why.push('high debt service');
  // the same sum as on the header, everything that comes in and goes out next turn, but money borrowed to cover the gap does not hide the gap
  const next = nextTurnMoney(), bal = l ? (((next.total - next.bonds) * 52) / l.gdp) * 100 : 0;
  const budget = l ? ` Budget ${bal >= 0 ? 'in surplus' : 'in deficit'} by ${Math.abs(bal).toFixed(1)}% of output.` : '';
  return `Growth ${rate >= 0 ? '+' : '-'}${Math.abs(rate * 100).toFixed(1)}%: ${why.join(', ')}.${budget}`;
}
