/** The battle as the map shows it (SPEC 12 B1 to B5): both stacks as four slots with strength, the day it is on, who is on the way
 *  ("+N arrive in 2 days"), whether guns beside it are firing (the support bonus), and who may fall back. Pure reads. */
import { useUnitStore, controllerOf, mapEnemies } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { battleAt } from '@/store/landWar';
import { neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { useWorldStore } from '@/store/worldStore';
import { ROLES } from '@/config/combat';
import { LAND_STACK_CAP } from '@/store/unitStore';

export interface Slot { id: string; nation: string; type: string; strength: number; shaken: boolean }
export interface BattleView {
  pid: number; attacker: string; defender: string; days: number;
  attackers: (Slot | null)[]; defenders: (Slot | null)[];
  /** 0..1 how far the attacker has pushed: share of strength left on each side. */
  progress: number;
  arriving: { nation: string; count: number; inDays: number }[];
  support: { attacker: number; defender: number };
}

const slot = (u: Unit, now: number): Slot => ({ id: u.id, nation: u.nation, type: u.type, strength: u.strength, shaken: (u.shaken ?? 0) > now });
const four = (list: Slot[]): (Slot | null)[] => Array.from({ length: LAND_STACK_CAP }, (_, i) => list[i] ?? null);

export function battleView(pid: number): BattleView | null {
  const b = battleAt(pid);
  if (!b) return null;
  const now = useSimStore.getState().gameHours;
  const units = useUnitStore.getState().units.filter((u) => u.strength > 0 && domainOfType(u.type) === 'land');
  const here = units.filter((u) => u.location === pid && u.order?.kind !== 'MOVE');
  const side = (n: string, of: string) => n === of || (mapEnemies(n, b.attacker === of ? b.defender : b.attacker) && !mapEnemies(n, of));
  const att = here.filter((u) => side(u.nation, b.attacker)), def = here.filter((u) => side(u.nation, b.defender));
  const sumA = att.reduce((a, u) => a + u.strength, 0), sumD = def.reduce((a, u) => a + u.strength, 0);
  const arriving: BattleView['arriving'] = [];
  const by = new Map<string, number[]>();
  for (const u of units) if (u.order?.kind === 'MOVE' && u.order.path[u.order.path.length - 1] === pid) by.set(u.nation, [...(by.get(u.nation) ?? []), u.order.arrive]);
  for (const [nation, at] of by) arriving.push({ nation, count: at.length, inDays: Math.max(1, Math.ceil((Math.min(...at) - now) / 24)) });
  // guns next door on the same side as each stack
  const guns = (nation: string) => neighbours(pid).reduce((n, nb) => n + units.filter((u) => u.location === nb && u.nation === nation && ROLES[u.type]?.support && !u.order?.kind?.startsWith('MOVE') && u.strength > 0 && controllerOf(nb) === nation).length, 0);
  return {
    pid, attacker: b.attacker, defender: b.defender, days: Math.max(1, Math.round((now - b.since) / 24) + 1),
    attackers: four(att.map((u) => slot(u, now))), defenders: four(def.map((u) => slot(u, now))),
    progress: sumA + sumD > 0 ? sumA / (sumA + sumD) : 0.5,
    arriving, support: { attacker: guns(b.attacker), defender: guns(b.defender) },
  };
}

/** Where a brigade could fall back to: friendly ground next door. */
export const fallBackTo = (unitId: string): number | null => {
  const u = useUnitStore.getState().units.find((x) => x.id === unitId);
  return u ? neighbours(u.location).find((n) => controllerOf(n) === u.nation && !useWorldStore.getState().provinces.get(n)?.isSea) ?? null : null;
};
/** Our brigades that could come to a place, the quickest first. */
export function helpFor(pid: number, me: string, most = 4): { u: Unit; days: number }[] {
  const st = useUnitStore.getState();
  return st.units.filter((u) => u.nation === me && isActive(u) && !u.order && domainOfType(u.type) === 'land' && u.type !== 'SUPPORT' && u.location !== pid)
    .sort((a, b) => distanceKm(a.location, pid) - distanceKm(b.location, pid)).slice(0, 12)
    .flatMap((u) => { const r = st.routeTo(u.id, pid)?.route; return r ? [{ u, days: r.hours / 24 }] : []; }).sort((a, b) => a.days - b.days).slice(0, most);
}
