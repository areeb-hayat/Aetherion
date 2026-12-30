/** How our brigades in enemy land are fed, for their sheet and for the map (docs/SPEC_DOMINATION.md 5.1). Reads only; the rules are store/landWar's. */
import { snowIn } from '@/sim/seasons';
import { useSimStore } from '@/store/simStore';
import { SUPPLY } from '@/config/combatDictionary';
import { SUPPLY as WAR } from '@/config/combat';
import { specOf } from '@/config/unitSpecs';
import { amountGoods } from '@/lib/amount';
import { turnsText } from '@/lib/turnText';
import { needsFuel } from '@/sim/marchFuel';
import { neighbours } from '@/sim/graph';
import { domainOfType, type Unit } from '@/sim/units';
import { abroadBag } from '@/sim/zoneMove';
import { coBelligerents, controllerOf, cutOff, unitsOf } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

const least = (u: Unit) => Math.min(u.food ?? SUPPLY.carries, needsFuel(u.type, u.model) ? u.fuel ?? SUPPLY.carries : Infinity);
/** "Food for 3 turns, oil for 2": how a brigade is fed, or null where there is nothing to say. `bad`: it needs help. */
export function fedWords(u: Unit): { text: string; bad: boolean } | null {
  if (domainOfType(u.type) !== 'land') return null;
  const starving = u.cutDays ?? 0, turns = (n: number) => turnsText(Math.max(1, Math.round(n)));
  if (starving > 0) return { bad: true, text: `Nothing to eat. It surrenders in ${turns((WAR.surrenderDays - starving) / 7)}.` };
  if (cutOff(u) || u.food !== undefined || u.fuel !== undefined) {
    const food = u.food ?? SUPPLY.carries, oil = u.fuel ?? SUPPLY.carries, dry = needsFuel(u.type, u.model) ? (oil <= 0 ? ', no oil: it cannot move' : `, oil for ${turns(oil)}`) : '';
    return { bad: true, text: `${cutOff(u) ? 'Cut off' : 'The stores at home are empty'}. Food for ${turns(food)}${dry}.` };
  }
  if (u.away === undefined) return null;
  const b = abroadBag(specOf(u)?.mob ?? 'foot', u.strength, u.away, snowIn(u.location, useSimStore.getState().gameHours));
  return { bad: false, text: `Supplied from home: ${amountGoods('OIL', b.OIL)} and ${amountGoods('FOOD', b.FOOD)} a turn.` };
}

export interface SupplyWay { pid: number; pts: (readonly number[])[]; cut: boolean; says: string }
/** The way home of every province where brigades of ours stand on enemy ground: over ground our side holds, or, cut, straight to the nearest ground of ours. */
export function supplyWays(me: string): SupplyWay[] {
  const W = useWorldStore.getState().provinces, by = new Map<number, Unit[]>(), at = (p: number) => W.get(p)!.centroid, side = (p: number) => { const h = controllerOf(p); return h === me || coBelligerents(h, me); }, home = (p: number) => W.get(p)?.nationId === me && controllerOf(p) === me;
  for (const u of unitsOf(me)) if (domainOfType(u.type) === 'land' && u.strength > 0 && (u.away !== undefined || cutOff(u))) (by.get(u.location) ?? by.set(u.location, []).get(u.location)!).push(u);
  return [...by].map(([pid, list]) => {
    const cut = list.every(cutOff), from = new Map<number, number>([[pid, -1]]), queue = [pid]; let end = -1;
    for (let i = 0; i < queue.length && end < 0 && i < 4000; i++) for (const q of neighbours(queue[i])) {
      if (from.has(q) || W.get(q)?.isSea || (!cut && !side(q))) continue; from.set(q, queue[i]); if (home(q)) { end = q; break; } queue.push(q);
    }
    const pts: (readonly number[])[] = []; if (end >= 0) { if (cut) pts.push(at(end), at(pid)); else for (let p = end; p !== -1; p = from.get(p)!) pts.push(at(p)); }
    const worst = Math.min(...list.map(least));
    return { pid, pts, cut, says: cut ? `Cut off, ${worst > 0 ? turnsText(Math.max(1, Math.round(worst))) + ' left' : 'nothing left'}` : '' };
  }).filter((w) => w.pts.length > 1);
}
