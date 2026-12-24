/**
 * One plain sentence for the Nation drawer: what is moving the growth figure and the balance
 * ("Growth -0.6%: war scar, high debt service. Budget -3.9% of output.").
 * Reads the live stores; no state of its own.
 */
import { useEconomyStore } from '@/store/economyStore';
import { nextTurnMoney } from '@/store/nextTurn';
import { useSimStore } from '@/store/simStore';
import { boostRate, boostsOf } from '@/store/boosts';
import { growthRate, yearsElapsed } from '@/sim/growth';
import { META } from '@/config/meta';
import { manpowerDrag } from '@/store/recruit';
import { populationNow } from '@/sim/nationLedger';

/** The growth rate a year: trend and cycle, less strain, plus every running boom or slump. */
export function growthNow(nation: string, hours: number = useSimStore.getState().gameHours): number {
  const g = useEconomyStore.getState().growth;
  return (g.lastTick > 0 ? g.rate : growthRate(nation, yearsElapsed(hours))) + boostRate(nation, hours);
}

export function growthWhy(nation: string): string {
  const h = useSimStore.getState().gameHours;
  const eco = useEconomyStore.getState(), l = eco.ledger;
  const rate = growthNow(nation, h);
  const why: string[] = [];
  const pts = (x: number) => `${x >= 0 ? '+' : '-'}${Math.abs(x * 100).toFixed(1)}`, boom = boostRate(nation, h), own = growthRate(nation, yearsElapsed(h)), lost = rate - boom - own;
  why.push(`the economy's own pace ${pts(own)}`);
  if (Math.abs(boom) >= 0.0005) why.push(`${boostsOf(nation, h).filter((b) => b.running).map((b) => b.label.toLowerCase()).slice(0, 3).join(' and ')} ${pts(boom)}`);
  if (Math.abs(lost) >= 0.0005) why.push(`war, sanctions and revolts ${pts(lost)}`);
  if (eco.growth.scar < 0.98) why.push('war scar');
  if (manpowerDrag(nation, populationNow(nation)) > 0.005) why.push('workers in uniform');
  if (l && l.spending.debtInterest > META.dilemmas.balanceShare * l.revenue.total) why.push('high debt service');
  // the same sum as on the header, everything that comes in and goes out next turn, but money borrowed to cover the gap does not hide the gap
  const next = nextTurnMoney(), bal = l ? (((next.total - next.bonds) * 52) / l.gdp) * 100 : 0;
  const budget = l ? ` Budget ${bal >= 0 ? 'in surplus' : 'in deficit'} by ${Math.abs(bal).toFixed(1)}% of output.` : '';
  return `Growth ${rate >= 0 ? '+' : '-'}${Math.abs(rate * 100).toFixed(1)}%: ${why.join(', ')}.${budget}`;
}
