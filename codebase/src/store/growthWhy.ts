/**
 * One plain sentence for the Nation drawer: what is moving the growth figure and the balance
 * ("Growth -0.6%: war scar, high debt service. Budget -3.9% of output.").
 * Reads the live stores; no state of its own.
 */
import { useEconomyStore } from '@/store/economyStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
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
  for (const b of boostsOf(nation, h)) if (b.running) why.push(`${b.label.toLowerCase()} ${b.perYear > 0 ? '+' : '-'}${Math.abs(b.perYear * 100).toFixed(1)}`);
  const actor = playerActor() ?? nation;
  const wars = Object.keys(useDiplomacyStore.getState().wars).filter((k) => k.split('|').includes(actor)).length;
  if (wars) why.push(wars > 1 ? `${wars} wars` : 'a war');
  if (eco.growth.scar < 0.98) why.push('war scar');
  if (manpowerDrag(nation, populationNow(nation)) > 0.005) why.push('workers in uniform');
  if (l && l.spending.debtInterest > META.dilemmas.balanceShare * l.revenue.total) why.push('high debt service');
  if (!why.length) why.push(rate < 0.01 ? 'a dip in the business cycle' : 'the long-run trend');
  const bal = l ? (l.balance / l.gdp) * 100 : 0;
  const budget = l ? ` Budget ${bal >= 0 ? 'in surplus' : 'in deficit'} by ${Math.abs(bal).toFixed(1)}% of output.` : '';
  return `Growth ${rate >= 0 ? '+' : '-'}${Math.abs(rate * 100).toFixed(1)}%: ${why.join(', ')}.${budget}`;
}
