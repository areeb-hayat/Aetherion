/**
 * What we know of the enemy's brigades (SPEC_SHIP 7). There is no fog: enemy land has its usual colours and looks empty, and a brigade
 * of theirs is on the map only when we see it (sim/detection). Where some may stand that we do not see, a place says "at least".
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { controllerOf, fightsNow, mapEnemies, useUnitStore } from '@/store/unitStore';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { seenBy } from '@/store/landWar';
import { bindsToFight } from '@/config/diplomacy';
import { UNIT_TYPES } from '@/config/units';
import { domainOfType, type Unit } from '@/sim/units';
import { neighbours } from '@/sim/graph';
import { jobOf } from '@/config/unitJobs';
import { pairKey } from '@/sim/diplomacy';

export type Rel = 'own' | 'allied' | 'neutral' | 'enemy';
export function relationOf(nation: string, me: string): Rel {
  if (nation === me) return 'own';
  if (mapEnemies(nation, me)) return 'enemy';
  return bindsToFight(useDiplomacyStore.getState().treaties[pairKey(me, nation)] ?? []) ? 'allied' : 'neutral';
}

let standing: { units: readonly Unit[]; me: string; at: Set<number> } | null = null;
function weStandOn(me: string): Set<number> {
  const { units } = useUnitStore.getState();
  if (standing?.units !== units || standing.me !== me) standing = { units, me, at: new Set(units.filter((u) => u.nation === me && u.strength > 0 && domainOfType(u.type) === 'land').flatMap((u) => (jobOf(u)?.scout ? [u.location, ...neighbours(u.location)] : [u.location]))) };
  return standing.at;
}
/** Ground where nothing of theirs can hide from us: ours, or beside our land or our brigades. */
export function inView(pid: number, me: string): boolean {
  if (controllerOf(pid) === me) return true;
  const ours = weStandOn(me);
  if (ours.has(pid)) return true;
  for (const n of neighbours(pid)) if (ours.has(n) || controllerOf(n) === me) return true;
  return false;
}
/** Do we see this unit of theirs now? */
export function weSee(u: Unit, me: string): boolean {
  const { domain } = UNIT_TYPES[u.type];
  if (domain === 'naval') return u.type !== 'SUBMARINE' && !!useWorldStore.getState().provinces.get(u.location)?.isSea; // ships at sea are seen, submarines never
  return domain === 'land' && (!!seenBy(me)?.has(u.id) || inView(u.location, me));
}

/** When we last had each enemy province in view, by hour; kept with the campaign. */
export const useSightings = create<{ at: Record<number, number> }>()(persist(() => ({ at: {} }), { name: 'aetherion-sightings', version: 1, storage: deferredStorage<{ at: Record<number, number> }>() }));
export const resetSightings = (): void => useSightings.setState({ at: {} });
/** Once a turn: note what of the enemy's land is in view. */
export function noteSightings(): void {
  const me = playerActor(); if (!me || !fightsNow(me)) return;
  const h = useSimStore.getState().gameHours, at = { ...useSightings.getState().at };
  for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea && mapEnemies(controllerOf(p.id), me) && inView(p.id, me)) at[p.id] = h;
  useSightings.setState({ at });
}
/** Turns since a province was last in our view, or null when it never was. */
export const seenAgo = (pid: number): number | null => { const h = useSightings.getState().at[pid]; return h === undefined ? null : Math.max(1, Math.round((useSimStore.getState().gameHours - h) / 168)); };

/** A country's brigades and the provinces it holds, counted once a day. */
let counted = { day: -1, by: new Map<string, number>() };
function holds(nation: string): number {
  const day = Math.floor(useSimStore.getState().gameHours / 24);
  if (day !== counted.day) { counted = { day, by: new Map() }; for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea) { const c = controllerOf(p.id); counted.by.set(c, (counted.by.get(c) ?? 0) + 1); } }
  return Math.max(1, counted.by.get(nation) ?? 1);
}
/** Enemy armies stand thicker near the front than their average over the country. A modelling choice, used only for what we cannot see. */
const NEAR_FRONT = 3;

export interface Known { /** Their brigades we see there. */ seen: Unit[]; /** Those we see next door, who can come. */ near: Unit[]; /** All of the place is in our view, so `seen` is everything. */ sure: boolean; /** About how many more may stand there or next door unseen, by the size of their army and country (nobody's place is given away). */ hidden: number }
export function knownAt(pid: number, me: string): Known {
  const { units } = useUnitStore.getState(), beside = new Set<number>(neighbours(pid)), foe = controllerOf(pid);
  const seen: Unit[] = [], near: Unit[] = []; let unseen = 0;
  for (const u of units) {
    if (u.strength <= 0 || domainOfType(u.type) !== 'land' || !mapEnemies(u.nation, me)) continue;
    if (!weSee(u, me)) { if (u.nation === foe) unseen++; } else if (u.location === pid) seen.push(u); else if (beside.has(u.location)) near.push(u);
  }
  let dark = inView(pid, me) ? 0 : 1; for (const n of beside) if (controllerOf(n) === foe && !inView(n, me)) dark++;
  return { seen, near, sure: inView(pid, me), hidden: Math.min(unseen, (unseen / holds(foe)) * NEAR_FRONT * dark) };
}
/** "3 brigades", "at least 2 brigades", "none seen". */
export function strengthSays(pid: number, me: string): string {
  const k = knownAt(pid, me), n = k.seen.length, b = (q: number) => `${q} ${q === 1 ? 'brigade' : 'brigades'}`;
  return k.sure ? (n ? b(n) : 'no brigade') : n ? `at least ${b(n)}` : 'none seen';
}
