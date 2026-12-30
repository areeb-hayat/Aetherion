/**
 * "What is holding you back / what is carrying you": the Nation drawer's one short list. Every line is a measured cause in plain
 * words with its size, read from the live books; nothing here is a new rule (A3 of docs/DARTH_PROMPT_2.md). Sizes are shares of a
 * year's revenue or output, or months, so they can be compared at a glance.
 */
import { GROUP_NAME } from '@/config/grid';
import { useGrid } from '@/store/grid';
import type { PaintedName } from '@/ui/icons/Painted';
import { useEconomyStore } from '@/store/economyStore';
import { nextTurnMoney } from '@/store/nextTurn';
import { turnWord } from '@/lib/turnText';
import { useSimStore } from '@/store/simStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { boostsOf } from '@/store/boosts';
import { manpowerDrag, raisedPersonnel } from '@/store/recruit';
import { effectsOf } from '@/sim/buildingChannel';
import { cloutMilitancy } from '@/sim/pops';
import { popsFor } from '@/sim/popsView';
import { familyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { populationNow } from '@/sim/nationLedger';
import { META } from '@/config/meta';

export interface Factor { icon: PaintedName; label: string; says: string; size: number }
export interface BalanceView { holding: Factor[]; carrying: Factor[] }

const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;

export function balanceOf(nation: string): BalanceView {
  const h = useSimStore.getState().gameHours;
  const l = useEconomyStore.getState().ledger;
  const holding: Factor[] = [], carrying: Factor[] = [];
  if (!l || l.id !== nation) return { holding, carrying };
  const treasury = useSimStore.getState().treasury;
  // the treasury lives off everything that comes in; the deficit is what is left without the money borrowed
  const next = nextTurnMoney(), monthly = Math.abs(next.total) < 1e5 ? 0 : (next.total * 52) / 12, year = (next.total - next.bonds) * 52;
  const mil = l.spending.military / Math.max(1, l.revenue.total);
  if (mil > 0.3) holding.push({ icon: 'soldiers', label: 'Army upkeep', says: `The armed forces take ${pct(mil)} of revenue${monthly < 0 && treasury > 0 && treasury / -monthly < 60 ? `; at this balance the treasury is empty in ${turnWord(Math.max(1, Math.round(treasury / -monthly)) * 30)}` : ''}.`, size: mil });
  const ds = l.spending.debtInterest / Math.max(1, l.revenue.total);
  if (ds > META.dilemmas.balanceShare) holding.push({ icon: 'debt', label: 'Debt service', says: `Interest takes ${pct(ds)} of revenue.`, size: ds });
  if (year < 0) {
    const gap = -year / l.gdp;
    holding.push({ icon: 'crash', label: 'The deficit', says: `The budget is ${pct(gap, 1)} of output in the red${treasury > 0 && monthly < 0 && treasury / -monthly < 60 ? `; ${turnWord(Math.max(1, Math.round(treasury / -monthly)) * 30)} of treasury left` : ''}.`, size: gap });
  } else carrying.push({ icon: 'money', label: 'A surplus', says: `The budget is ${pct(year / l.gdp, 1)} of output in the black.`, size: year / l.gdp });
  const drag = manpowerDrag(nation, populationNow(nation));
  if (drag > 0.002) holding.push({ icon: 'recruit', label: 'Workers in uniform', says: `${Math.round(raisedPersonnel(nation) / 1000)}k people raised for the army would have made ${pct(drag, 1)} of output.`, size: drag });
  const anger = cloutMilitancy(popsFor(nation, h), familyOf(governmentFor(nation)));
  if (anger > 25) holding.push({ icon: 'protest', label: 'Angry classes', says: 'The classes that count at the polls are angry; elections and coups lean on it.', size: anger / 100 });
  const wars = Object.keys(useDiplomacyStore.getState().wars).filter((k) => k.split('|').includes(playerActor() ?? nation)).length;
  if (wars) holding.push({ icon: 'war', label: wars > 1 ? `${wars} wars` : 'A war', says: 'War drags the economy and wears on the government.', size: 0.03 * wars });
  if (useEconomyStore.getState().growth.scar < 0.97) holding.push({ icon: 'strike', label: 'War scar', says: 'An earlier war still holds output down.', size: 1 - useEconomyStore.getState().growth.scar });
  const fx = effectsOf(nation);
  if (fx.powerRatio < 0.98) holding.push({ icon: 'blackout', label: 'Power cuts', says: `We make ${pct(fx.powerRatio)} of the Power we need; ${GROUP_NAME[useGrid.getState().cut].toLowerCase()} go without first.`, size: 1 - fx.powerRatio });
  const legit = useRegimeStore.getState().factsFor(nation, h);
  if (legit.yearsInPower > 3) holding.push({ icon: 'vote', label: 'Time in office', says: `${legit.yearsInPower.toFixed(1)} years in power: voters tire of a government for no better reason.`, size: 0.02 });
  for (const b of boostsOf(nation, h)) if (b.running) (b.perYear > 0 ? carrying : holding).push({ icon: 'growth', label: b.label, says: `${b.perYear > 0 ? 'Adds' : 'Costs'} ${Math.abs(b.perYear * 100).toFixed(1)} points of growth a year.`, size: Math.abs(b.perYear) });
  if (fx.gdp > 0) carrying.push({ icon: 'build', label: 'What we have built', says: `Buildings add ${pct(fx.gdp / l.gdp, 1)} to output.`, size: fx.gdp / l.gdp });
  const key = (f: Factor) => -f.size;
  return { holding: holding.sort((a, b) => key(a) - key(b)).slice(0, 5), carrying: carrying.sort((a, b) => key(a) - key(b)).slice(0, 5) };
}
