/** The battle as the map shows it (SPEC 12 B1 to B5): both stacks as four slots with strength, the day it is on, who is on the way
 *  ("+N arrive in 2 days"), whether guns beside it are firing (the support bonus), and who may fall back. Pure reads. */
import { seaRoleOf } from '@/config/unitJobs';
import { useUnitStore, controllerOf, gunsQuiet, hoursTo, mapEnemies, marchLeft } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { siegeAt } from '@/store/siegeWar';
import { useSimStore } from '@/store/simStore';
import { battleAt, battlePids } from '@/store/landWar';
import { neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { useWorldStore } from '@/store/worldStore';
import { ROLES } from '@/config/combat';
import { ZONE_CAP } from '@/config/combatDictionary';
import { NAVAL } from '@/config/naval';
import { isSea, plotCourse } from '@/sim/naval';
import { useBlockades } from '@/store/blockades';
import { limpHome, seaOdds } from '@/store/navalWar';
import { worth } from '@/store/assault';
import { aimOf, mainZone, standsOn } from '@/store/zonePlace';
import { seen } from '@/store/hurt';
import { effectOf } from '@/sim/terrain';

export interface Slot { id: string; nation: string; type: string; strength: number; shaken: boolean }
export interface BattleView {
  pid: number; attacker: string; defender: string; days: number;
  attackers: (Slot | null)[]; defenders: (Slot | null)[];
  /** 0..1 how far the attacker has pushed: share of strength left on each side. */
  progress: number;
  /** Nobody has fired yet: it is fought when the turn ends. */
  coming: boolean;
  arriving: { nation: string; count: number; inDays: number }[];
  support: { attacker: number; defender: number };
}

const slot = (u: Unit, now: number): Slot => ({ id: u.id, nation: u.nation, type: u.type, strength: seen(u), shaken: (u.shaken ?? 0) > now });
const four = (list: Slot[]): (Slot | null)[] => Array.from({ length: Math.max(ZONE_CAP, Math.min(12, list.length)) }, (_, i) => list[i] ?? null);

/** Who would fight whom in a province, and for which zone, where one side has been told to attack and nobody has fired yet. Settled when the turn ends. */
function meeting(pid: number): { attacker: string; defender: string; zone: number } | null {
  const here = useUnitStore.getState().units.filter((u) => u.location === pid && u.strength > 0 && domainOfType(u.type) === 'land' && isActive(u) && u.posture !== 'WITHDRAW');
  const me = playerActor(), main = mainZone(pid);
  for (const u of here.filter((x) => aimOf(x) !== undefined).sort((a, b) => Number(b.nation === me) - Number(a.nation === me) || Number(aimOf(b) === main) - Number(aimOf(a) === main) || (a.id < b.id ? -1 : 1))) {
    const zone = aimOf(u)!, foe = here.find((x) => standsOn(x, zone) && mapEnemies(x.nation, u.nation) && !gunsQuiet(x.nation, u.nation));
    if (foe) return { attacker: u.nation, defender: foe.nation, zone };
  }
  return null;
}
/** The fight between fleets in a sea cell: going on, or about to begin when the turn ends because both sides' ships are there. The nation that came last is not known at sea: ours is told first. */
export interface SeaFight { cell: number; attacker: string; defender: string; since: number; coming: boolean }
export function seaFights(): SeaFight[] {
  const me = playerActor(); if (!me) return [];
  const { units } = useUnitStore.getState(), { battles } = useBlockades.getState(); if (seaKept.units === units && seaKept.battles === battles) return seaKept.list;
  const cells = new Map<number, Unit[]>(), out: SeaFight[] = [];
  for (const u of units) if (u.strength > 0 && domainOfType(u.type) === 'naval' && isActive(u) && isSea(u.location)) (cells.get(u.location) ?? cells.set(u.location, []).get(u.location)!).push(u);
  for (const [cell, here] of cells) {
    const mine = here.some((u) => u.nation === me); if (!mine) continue;
    const foe = here.filter((u) => mapEnemies(u.nation, me) && !gunsQuiet(u.nation, me)).sort((a, b) => b.strength - a.strength)[0]; if (!foe) continue;
    const since = battles[[cell, ...[me, foe.nation].sort()].join('|')];
    out.push({ cell, attacker: me, defender: foe.nation, since: since ?? useSimStore.getState().gameHours, coming: since === undefined });
  }
  seaKept = { units, battles, list: out };
  return out;
}
let seaKept: { units: unknown; battles: unknown; list: SeaFight[] } = { units: null, battles: null, list: [] };
/** Places where a battle of ours begins when the turn ends. */
export function comingFights(): number[] {
  const me = playerActor(); if (!me) return [];
  const { units } = useUnitStore.getState(), going = new Set(battlePids()), out: number[] = [];
  if (kept.units === units && kept.fights === going.size) return kept.list;
  const mine = new Set<number>(), theirs = new Set<number>();
  for (const u of units) if (u.strength > 0 && domainOfType(u.type) === 'land') (u.nation === me ? mine : theirs).add(u.location);
  for (const pid of mine) if (theirs.has(pid) && !going.has(pid) && !siegeAt(pid) && meeting(pid)) out.push(pid);
  kept = { units, fights: going.size, list: out };
  return out;
}
let kept: { units: unknown; fights: number; list: number[] } = { units: null, fights: -1, list: [] };
/** The fight in a province: the one going on, or the one that begins when the turn ends. */
export function fightAt(pid: number): { attacker: string; defender: string; since: number; zone?: number; coming?: true } | undefined {
  if (isSea(pid)) { const s = seaFights().find((x) => x.cell === pid); return s && { attacker: s.attacker, defender: s.defender, since: s.since, ...(s.coming ? { coming: true as const } : {}) }; }
  const b = battleAt(pid); if (b) return b;
  const m = comingFights().includes(pid) ? meeting(pid) : null;
  return m ? { ...m, since: useSimStore.getState().gameHours, coming: true } : undefined;
}

export function battleView(pid: number): BattleView | null {
  const b = fightAt(pid);
  if (!b) return null;
  const now = useSimStore.getState().gameHours;
  const kind = isSea(pid) ? 'naval' : 'land', units = useUnitStore.getState().units.filter((u) => u.strength > 0 && domainOfType(u.type) === kind);
  const here = units.filter((u) => u.location === pid);
  const side = (n: string, of: string) => n === of || (mapEnemies(n, b.attacker === of ? b.defender : b.attacker) && !mapEnemies(n, of));
  const z = b.zone, round = z !== undefined && siegeAt(pid)?.zone === z, att = here.filter((u) => side(u.nation, b.attacker) && (z === undefined || round || aimOf(u) === z || !!ROLES[u.type]?.support)), def = here.filter((u) => side(u.nation, b.defender) && (z === undefined || standsOn(u, z)));
  // by what they can really do to each other, not by heads: a full brigade of theirs may be worth two of ours
  const odds = kind === 'naval' ? seaOdds(att, def) : 0, sumA = kind === 'naval' ? odds : att.reduce((a, u) => a + worth(u, 'attack'), 0), sumD = kind === 'naval' ? 1 : def.reduce((a, u) => a + worth(u, 'defence'), 0) * (effectOf(pid, 'defence') || 1);
  const arriving: BattleView['arriving'] = [];
  const by = new Map<string, number[]>();
  for (const u of units) if ((u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL') && u.location !== pid && u.order.path[u.order.path.length - 1] === pid) by.set(u.nation, [...(by.get(u.nation) ?? []), u.order.arrive]);
  for (const [nation, at] of by) arriving.push({ nation, count: at.length, inDays: Math.max(1, Math.ceil((Math.min(...at) - now) / 24)) });
  // guns next door on the same side as each stack
  const guns = (nation: string) => neighbours(pid).reduce((n, nb) => n + units.filter((u) => u.location === nb && u.nation === nation && ROLES[u.type]?.support && !u.order?.kind?.startsWith('MOVE') && u.strength > 0 && controllerOf(nb) === nation).length, 0);
  return {
    pid, coming: !!(b as { coming?: true }).coming, attacker: b.attacker, defender: b.defender, days: Math.max(1, Math.round((now - b.since) / 24) + 1),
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
/** Our warships that could come to a sea cell, the quickest first. */
export function shipsFor(cell: number, me: string, most = 4): { u: Unit; days: number }[] {
  return useUnitStore.getState().units.filter((u) => u.nation === me && isActive(u) && !u.order && domainOfType(u.type) === 'naval' && (seaRoleOf(u)?.antiShip ?? 0) > 0.2 && u.location !== cell && u.strength >= NAVAL.damagedAt)
    .sort((a, b) => distanceKm(a.location, cell) - distanceKm(b.location, cell)).slice(0, 8)
    .flatMap((u) => { const c = plotCourse(u, cell); return c ? [{ u, days: Math.max(0, c.hours - marchLeft(u)) / 24 }] : []; }).sort((a, b) => a.days - b.days).slice(0, most);
}
/** The nearest port of ours a ship can make for. */
export const portFor = (u: Unit): number | null => { const home = limpHome(u, useSimStore.getState().gameHours); return home?.order?.kind === 'SAIL' ? home.order.path.at(-1)! : null; };
/** Our brigades that could come to a place, the quickest first. */
export function helpFor(pid: number, me: string, most = 4): { u: Unit; days: number }[] {
  const st = useUnitStore.getState();
  return st.units.filter((u) => u.nation === me && isActive(u) && !u.order && domainOfType(u.type) === 'land' && u.location !== pid)
    .sort((a, b) => distanceKm(a.location, pid) - distanceKm(b.location, pid)).slice(0, 12)
    .flatMap((u) => { const r = st.routeTo(u.id, pid)?.route; return r ? [{ u, days: Math.max(0, hoursTo(u, r.path) - marchLeft(u)) / 24 }] : []; }).sort((a, b) => a.days - b.days).slice(0, most);
}
