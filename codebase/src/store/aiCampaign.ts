/**
 * How the other countries plan a war (S11, spec 8; numbers in config/aiDictionary AI_CAMPAIGN). The land war asks here what to go for, whom to leave
 * in the cities, when to pull back and how to relieve a siege; the sea and the air ask what the army is after. Each country sees what its own fog
 * lets it see (landWar.seenBy). Only the objective of each war is kept between weeks, and it is saved.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { AI_AIR, AI_CAMPAIGN } from '@/config/aiDictionary';
import { WAR_RULES } from '@/config/war';
import { ROLES } from '@/config/combat';
import { AIRLIFT_KM } from '@/config/models';
import { breakoutOdds } from '@/sim/siege';
import { distanceKm } from '@/sim/movement';
import { landmass, neighbours } from '@/sim/graph';
import { capitalProvinceOf } from '@/sim/territory';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { temperOf } from '@/store/aiTemper';
import { centreWeightOf, frontierWith, seenBy, valueOf } from '@/store/landWar';
import { pairKey } from '@/sim/diplomacy';
import { mainZone } from '@/store/zonePlace';
import { breakOut, cityZone, offerCorridor, siegeAt, useSieges, type Siege } from '@/store/siegeWar';
import { useSimStore } from '@/store/simStore';
import { useStatecraft } from '@/store/statecraft';
import { controllerOf, coBelligerents, mapEnemies, usableBases, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

const C = AI_CAMPAIGN;
interface Objective { pid: number; /** Hour it last got nearer, and how many provinces were left then. */ at: number; left: number }
interface State { goals: Record<string, Objective> }
export const useAiCampaign = create<State>()(persist((): State => ({ goals: {} }), { name: 'aetherion-ai-campaign', version: 1, storage: deferredStorage() as never }));
export const resetAiCampaign = (): void => useAiCampaign.setState({ goals: {} });
const now = () => useSimStore.getState().gameHours;
const isLand = (pid: number) => !!useWorldStore.getState().provinces.get(pid) && !useWorldStore.getState().provinces.get(pid)!.isSea;

/** Provinces away over ground `foe` holds, from `from`, up to `deep`. */
function spread(from: readonly number[], foe: string, deep: number): Map<number, number> {
  const out = new Map(from.map((p) => [p, 0]));
  let ring = [...from];
  for (let d = 1; d <= deep && ring.length; d++) {
    const next: number[] = [];
    for (const p of ring) for (const q of neighbours(p)) if (!out.has(q) && isLand(q) && controllerOf(q) === foe) { out.set(q, d); next.push(q); }
    ring = next;
  }
  return out;
}

/** What `side` is after in this war, and how far every province of the enemy is from it. `edge`: the enemy ground next to ours. */
export function objectiveOf(side: string, foe: string, edge: readonly number[]): { pid: number; away: Map<number, number> } | null {
  const k = `${side}>${foe}`, goals = useAiCampaign.getState().goals, h = now(), deep = C.deep + 2;
  const old = goals[k];
  if (old && controllerOf(old.pid) === foe) {
    const away = spread([old.pid], foe, deep), left = Math.min(...edge.map((p) => away.get(p) ?? 99));
    const better = left < old.left;
    if (better) useAiCampaign.setState((s) => ({ goals: { ...s.goals, [k]: { ...old, at: h, left } } }));
    if (left < 99 && (better || h - old.at < C.staleDays * 24)) return { pid: old.pid, away };
  }
  const aims = new Set(useStatecraft.getState().aims[pairKey(side, foe)]?.demands.flatMap((d) => (d.id === 'CEDE_LAND' ? d.pids ?? [] : [])) ?? []);
  let best = -1, most = -1, far = 0;
  for (const [pid, d] of spread(edge, foe, C.deep)) {
    if (old?.pid === pid) continue; // it led nowhere: something else this time
    const v = (valueOf(pid) * (aims.has(pid) ? 1 + C.aim : 1)) / (1 + 0.25 * d);
    if (v > most || (v === most && pid < best)) { best = pid; most = v; far = d; }
  }
  if (best < 0) return null;
  useAiCampaign.setState((s) => ({ goals: { ...s.goals, [k]: { pid: best, at: h, left: far } } }));
  return { pid: best, away: spread([best], foe, deep) };
}
/** The province each of its armies is after now (the air war strikes for it first). */
export const goalsOf = (side: string): number[] => Object.entries(useAiCampaign.getState().goals).filter(([k]) => k.startsWith(`${side}>`)).map(([, g]) => g.pid);
/** Days since the army last got nearer to what it is after; 0 with no objective. */
export const stuckFor = (side: string, foe: string): number => { const g = useAiCampaign.getState().goals[`${side}>${foe}`]; return g ? (now() - g.at) / 24 : 0; };

/** How much more a target is worth to the plan than its own value: on the way to the objective, or the last way out for the troops beside it. `held`: enemy brigades seen there. */
export function planWorth(target: number, foe: string, away: ReadonlyMap<number, number> | null, held: (pid: number) => number): number {
  const d = away?.get(target);
  let v = d === undefined ? 0 : C.way * (1 - d / (C.deep + 3));
  for (const nb of neighbours(target)) {
    if (held(nb) < 2 || controllerOf(nb) !== foe) continue;
    if (![...neighbours(nb)].some((q) => q !== target && isLand(q) && controllerOf(q) === foe)) { v += C.cutsOff; break; }
  }
  return v;
}
/** The attackers, one from every side it can be reached from first (a flank is worth fire, sim/battle), then the nearest. */
export function fromAllSides(near: readonly Unit[], target: number): Unit[] {
  const beside = new Set(neighbours(target)), seen = new Set<number>(), first: Unit[] = [], rest: Unit[] = [];
  for (const u of near) if (beside.has(u.location) && !seen.has(u.location)) { seen.add(u.location); first.push(u); } else rest.push(u);
  return [...first, ...rest];
}

/* ---- cities, sieges ---------------------------------------------------------------------------------------------------------------- */

const holds = (u: Unit) => domainOfType(u.type) === 'land' && !!ROLES[u.type]?.holds && u.strength > 0 && isActive(u);
let posted: { units: readonly Unit[] | null; ids: Set<string> } = { units: null, ids: new Set() };
/** One brigade in every town worth holding stays there while the enemy is next door; the others, and all of them further back, go where they are needed. */
export function inCity(u: Unit): boolean {
  if (u.zone === undefined || u.zone !== mainZone(u.location)) return false;
  const { units } = useUnitStore.getState();
  if (posted.units !== units) {
    const first = new Map<string, string>();
    for (const x of units) if (x.zone !== undefined && holds(x) && x.zone === mainZone(x.location) && centreWeightOf(x.location) >= C.garrison.stays) { const k = `${x.nation}|${x.location}`, id = first.get(k); if (id === undefined || x.id < id) first.set(k, x.id); }
    posted = { units, ids: new Set(first.values()) };
  }
  return posted.ids.has(u.id) && (u.location === capitalProvinceOf(u.nation) || [...neighbours(u.location)].some((q) => mapEnemies(controllerOf(q), u.nation)));
}

/** Weekly: a brigade or two in every city worth holding near the front. Those already in the province take post; where there are none, the nearest marches in. */
export function garrisonCities(side: string, foe: string): void {
  const front = frontierWith(side, foe);
  if (!front.length) return;
  const near = new Set(front);
  for (const p of front) for (const q of neighbours(p)) if (controllerOf(q) === side) near.add(q);
  const cities = [...near].filter((p) => centreWeightOf(p) >= C.garrison.weight && cityZone(p)).sort((a, b) => centreWeightOf(b) - centreWeightOf(a) || a - b).slice(0, C.garrison.orders * 2);
  const units = useUnitStore.getState().units, mine = units.filter((u) => u.nation === side && holds(u)), post = new Map<string, number>(), capital = capitalProvinceOf(side);
  let orders = C.garrison.orders;
  for (const pid of cities) {
    const z = cityZone(pid)!, want = centreWeightOf(pid) >= 0.5 ? C.garrison.most : 1, here = mine.filter((u) => u.location === pid && !u.order);
    let have = here.filter((u) => u.zone === z.id).length;
    // the last brigade in the province stays in the field only if there is another for the city
    for (const u of here.filter((x) => x.zone !== z.id).sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1))) { if (have >= want) break; post.set(u.id, z.id); have++; }
    if (have || orders <= 0 || mine.some((u) => u.order?.kind === 'MOVE' && u.order.path[u.order.path.length - 1] === pid)) continue;
    const from = mine.filter((u) => !u.order && !near.has(u.location) && controllerOf(u.location) === side && u.location !== capital && landmass(u.location) === landmass(pid) && distanceKm(u.location, pid) <= C.relief.reachKm)
      .sort((a, b) => distanceKm(a.location, pid) - distanceKm(b.location, pid) || (a.id < b.id ? -1 : 1))[0];
    if (from && useUnitStore.getState().order(from.id, pid)) orders--;
  }
  if (post.size) useUnitStore.setState((s) => ({ units: s.units.map((u) => (post.has(u.id) ? { ...u, zone: post.get(u.id) } : u)), rev: s.rev + 1 }));
}

const fire = (l: readonly Unit[], what: 'attack' | 'defence') => l.reduce((n, u) => n + u.strength * (ROLES[u.type]?.[what] ?? 0), 0);
/** Is the relief of this city of ours strong enough to go in, all at once? Until then nobody marches in alone. */
export function reliefReady(side: string, s: Siege): boolean {
  const units = useUnitStore.getState().units, view = seenBy(side);
  const ring = units.filter((u) => u.location === s.pid && holds(u) && mapEnemies(u.nation, side) && (!view || view.has(u.id)));
  const ready = units.filter((u) => u.nation === side && holds(u) && !u.order && u.location !== s.pid && landmass(u.location) === landmass(s.pid) && distanceKm(u.location, s.pid) <= C.relief.reachKm);
  return fire(ready, 'attack') >= C.relief.ratio * fire(ring, 'defence');
}
/** Does the staff of a surrounded garrison have it cut its way out, with these round it on so many zones? Not while there is food and it is strong enough to beat them off where it stands: that would hand them the town. */
export const cutsOut = (inside: readonly Unit[], ring: readonly Unit[], stacks: number, starving = false): boolean => { const odds = breakoutOdds(fire(inside, 'attack'), fire(ring, 'defence'), stacks); return starving ? odds >= C.relief.breakout / 2 : odds >= C.relief.breakout && fire(ring, 'attack') > fire(inside, 'defence') * WAR_RULES.defenderEdge; };
/** Weekly, every siege somebody else than the player is in: the garrison cuts its way out while it can, transports come within reach, the kinder besieger lets civilians go. */
export function siegeWeek(me: string | null): void {
  for (const s of Object.values(useSieges.getState().sieges)) {
    const units = useUnitStore.getState().units;
    if (s.by !== me && !s.corridor && temperOf(s.by).warm >= 0.55) offerCorridor(s.pid, true, s.by);
    if (s.holder === me || !s.manned || s.road) continue;
    const inside = units.filter((u) => u.location === s.pid && u.zone === s.zone && holds(u) && (u.nation === s.holder || coBelligerents(u.nation, s.holder)));
    const ring = units.filter((u) => u.location === s.pid && holds(u) && mapEnemies(u.nation, s.holder));
    if (cutsOut(inside, ring, new Set(ring.map((u) => u.zone ?? -1)).size, !s.sea && s.stores <= 0) && !reliefReady(s.holder, s)) breakOut(s.pid, s.holder);
    if (!s.sea) airlift(s, units);
  }
}
/** Transports fly to the air base of ours nearest the city: from there they feed it (sim/siege airliftShare). */
function airlift(s: Siege, units: readonly Unit[]): void {
  const fleet = units.filter((u) => u.type === 'TRANSPORT' && u.nation === s.holder && isActive(u) && !u.order), near = fleet.filter((u) => distanceKm(u.location, s.pid) <= AIRLIFT_KM).length;
  const base = usableBases(s.holder, 'AIR_BASE').filter((b) => distanceKm(b.province, s.pid) <= AIRLIFT_KM && b.province !== s.pid && !siegeAt(b.province)).sort((a, b) => distanceKm(a.province, s.pid) - distanceKm(b.province, s.pid) || a.province - b.province);
  let need = AI_AIR.airlift - near;
  for (const u of fleet.filter((x) => distanceKm(x.location, s.pid) > AIRLIFT_KM)) { if (need <= 0) return; if (base.some((b) => useUnitStore.getState().rebase(u.id, b.province, true).ok)) need--; }
}
