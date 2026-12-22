/** Fog of war and the military overlays (SPEC 9, 4.4, 3.7). Enemy units are drawn only while seen (store/landWar seenBy); here: what was
 *  last seen (ghosts), which enemy-held ground is unscouted, the reveal-all switch, supply, and the legend filter. */
import { bindsToFight } from '@/config/diplomacy';
import { create } from 'zustand';
import { useUnitStore, controllerOf, mapEnemies } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { seenBy } from '@/store/landWar';
import { pairKey } from '@/sim/diplomacy';
import { neighbours } from '@/sim/graph';
import { domainOfType } from '@/sim/units';
import { UNIT_TYPES } from '@/config/units';

export type Rel = 'own' | 'allied' | 'neutral' | 'enemy';
export type MapMode = 'normal' | 'supply';
export interface Ghost { id: string; pid: number; icon: string; day: number }
export const useFog = create<{ reveal: boolean; mode: MapMode; rel: Rel | null; ghosts: Record<string, Ghost> }>(() => ({ reveal: false, mode: 'normal', rel: null, ghosts: {} }));
export const toggleReveal = () => useFog.setState((s) => ({ reveal: !s.reveal }));
export const setMode = (mode: MapMode) => useFog.setState({ mode });
export const setRel = (rel: Rel | null) => useFog.setState((s) => ({ rel: s.rel === rel ? null : rel }));

const day = () => Math.floor(useSimStore.getState().gameHours / 24);

/** Ground we can see right now: what we hold, one province around each of our units, and where we see an enemy. */
export function seenGround(me: string): Set<number> {
  const out = new Set<number>();
  const units = useUnitStore.getState().units;
  for (const u of units) {
    if (u.nation !== me || u.strength <= 0) continue;
    out.add(u.location);
    for (const n of neighbours(u.location)) out.add(n);
  }
  const view = seenBy(me);
  for (const u of units) if (view?.has(u.id)) out.add(u.location);
  for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea && controllerOf(p.id) === me) out.add(p.id);
  return out;
}

/** Ghosts: remember each enemy land unit while it is seen; once it drops out of sight the last place stays, faded, with the day. */
export function updateGhosts(me: string): void {
  const view = seenBy(me);
  const units = useUnitStore.getState().units;
  const ghosts: Record<string, Ghost> = {};
  const old = useFog.getState().ghosts;
  const today = day();
  for (const u of units) {
    if (u.strength <= 0 || domainOfType(u.type) !== 'land' || !mapEnemies(u.nation, me)) continue;
    if (view?.has(u.id)) continue; // seen now: drawn as a real counter, no ghost
    const g = old[u.id];
    if (g) ghosts[u.id] = g; // not seen now, but was: keep the old place
  }
  // newly lost from sight: those that were seen before and are not now
  const was = lastSeen;
  for (const id of was) { if (!view?.has(id) && !ghosts[id]) { const u = units.find((x) => x.id === id); if (u && u.strength > 0) ghosts[id] = { id, pid: u.location, icon: UNIT_TYPES[u.type].icon, day: today }; } }
  lastSeen = new Set(view ?? []);
  useFog.setState({ ghosts });
}
let lastSeen = new Set<string>();
export const resetFog = () => { lastSeen = new Set(); useFog.setState({ ghosts: {} }); };

/** Enemy-held ground we have not scouted: dimmed, its garrison hidden. */
export function unscouted(me: string): number[] {
  const seen = seenGround(me);
  return [...useWorldStore.getState().provinces.values()].filter((p) => !p.isSea && !seen.has(p.id) && mapEnemies(controllerOf(p.id), me)).map((p) => p.id);
}

export function relationOf(nation: string, me: string): Rel {
  if (nation === me) return 'own';
  if (mapEnemies(nation, me)) return 'enemy';
  return bindsToFight(useDiplomacyStore.getState().treaties[pairKey(me, nation)] ?? []) ? 'allied' : 'neutral';
}

/** Supply tone for a province with our units: the worst-off unit there. 1 fed, 0 cut off. */
export function supplyAt(me: string): { pid: number; supply: number }[] {
  const by = new Map<number, number>();
  for (const u of useUnitStore.getState().units) if (u.nation === me && u.strength > 0 && domainOfType(u.type) === 'land') by.set(u.location, Math.min(by.get(u.location) ?? 1, u.supply ?? 1));
  return [...by].map(([pid, supply]) => ({ pid, supply }));
}

useSimStore.subscribe((s, p) => { if (Math.floor(s.gameHours / 24) !== Math.floor(p.gameHours / 24)) { const me = playerActor(); if (me) updateGhosts(me); } });
