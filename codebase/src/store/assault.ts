/**
 * A COMBINED ASSAULT (play test 3: brigades ordered one by one walked into a defended district alone, lost half their
 * strength in five days and fell back; nine months of war took nothing).
 *
 * assaultPlan(ids, target)  - what it would take: the staging district, how long, the odds in plain words.
 * launchAssault(ids, target) - every brigade is timed to ARRIVE ON THE SAME DAY (the near ones leave later), so no one
 *   walks in alone and no one waits at the border for the enemy to bring up reserves.
 * Groups are saved with the campaign (aetherion-assaults).
 */
import { create } from 'zustand';
import { turnWord } from '@/lib/turnText';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { useUnitStore, controllerOf, mapEnemies } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { holdInput } from '@/store/landWar';
import { captureDays } from '@/sim/hold';
import { effectOf } from '@/sim/terrain';
import { AMPHIBIOUS } from '@/config/naval';
import { domainOfType, unitName, isActive, domainWeight, fightPower, type Unit } from '@/sim/units';
import { forcesOf } from '@/sim/military';
import { neighbours } from '@/sim/graph';
import { ROLES } from '@/config/combat';

export const ASSAULT = {
  /** Days past the slowest brigade's arrival at the staging district that the rest will wait. */
  patienceDays: 3,
  /** The share of the enemy's brigades next door that will have joined the defence by the time we go in. */
  reserveShare: 0.7,
  /** Our power over theirs, by verdict. */
  strong: 2.2,
  fair: 1.3,
  thin: 0.8,
};

export const ODDS = { strong: 'Good odds', fair: 'Even odds', thin: 'Poor odds', hopeless: 'Hopeless' } as const;

export interface AssaultPlan {
  ok: boolean; reason?: string;
  staging?: number; target: number; brigades: number;
  /** Days for the slowest brigade to reach the staging district. */
  etaDays?: number;
  ours: number; theirs: number; ratio: number;
  /** About how many days the district takes once the assault goes in (hold model, with this many brigades). */
  daysToTake: number;
  verdict: 'strong' | 'fair' | 'thin' | 'hopeless';
  says: string;
}
export interface AssaultGroup { id: string; units: { id: string; departAt: number }[]; staging: number; target: number; from: number; arriveAt: number; sent: string[] }
interface State { list: AssaultGroup[]; seq: number }
export const useAssaults = create<State>()(persist(() => ({ list: [], seq: 0 } as State), { name: 'aetherion-assaults', version: 1, storage: deferredStorage() as never }));
export const resetAssaults = () => useAssaults.setState({ list: [], seq: 0 });

/** A brigade's worth at the front: the same figure the battle model uses (its share of its nation's land power), times what its role does. */
const perCache = new Map<string, number>();
let perDay = -1;
function worth(u: Unit, key: 'attack' | 'defence'): number {
  const day = Math.floor(useSimStore.getState().gameHours / 24);
  if (day !== perDay) { perDay = day; perCache.clear(); }
  let p = perCache.get(u.nation);
  if (p === undefined) { const w = domainWeight(useUnitStore.getState().units, u.nation, 'land'); p = w > 0 ? forcesOf(u.nation).land / w : 0; perCache.set(u.nation, p); }
  const role = (ROLES as Record<string, { attack: number; defence: number; support?: boolean }>)[u.type];
  const r = role ? (key === 'defence' ? role.defence + (role.support ? 0.5 * role.attack : 0) : role.attack) : 0.8;
  return fightPower(u, p, 1) * r;
}

function choose(ids: string[]) {
  const me = playerActor();
  return useUnitStore.getState().units.filter((u) => ids.includes(u.id) && u.nation === me && domainOfType(u.type) === 'land' && isActive(u));
}

/** What an assault on `target` by these brigades would be. */
export function assaultPlan(ids: string[], target: number, /** They come over the water or out of the sky: no road is asked for, and a beach costs them. */ over?: 'sea' | 'air'): AssaultPlan {
  const me = playerActor() ?? '';
  const bad = (reason: string): AssaultPlan => ({ ok: false, reason, target, brigades: 0, ours: 0, theirs: 0, ratio: 0, daysToTake: 0, verdict: 'hopeless', says: reason });
  const mine = choose(ids);
  if (!mine.length) return bad('No brigade of ours can march');
  const p = useWorldStore.getState().provinces.get(target);
  if (!p || p.isSea) return bad('Not land');
  if (!mapEnemies(controllerOf(target), me)) return bad('That province is not held by an enemy at war with us');
  const st = useUnitStore.getState();
  const defenders = st.units.filter((u) => u.location === target && domainOfType(u.type) === 'land' && mapEnemies(u.nation, me) && u.strength > 0);
  const terrain = effectOf(target, 'defence') || 1;
  // what can be rushed in: enemy brigades in the neighbouring districts arrive within days (play test: 8 brigades met 6, then 10)
  const near = new Set<number>(neighbours(target));
  const reserves = st.units.filter((u) => near.has(u.location) && domainOfType(u.type) === 'land' && mapEnemies(u.nation, me) && u.strength > 0);
  const garrison = holdInput(target, mine.length, false);
  const days = captureDays(garrison);
  const ours = mine.reduce((a, u) => a + worth(u, 'attack'), 0) * (over === 'sea' && defenders.length ? 1 - AMPHIBIOUS.assaultPenalty : 1);
  const theirs = (defenders.reduce((a, u) => a + worth(u, 'defence'), 0) + ASSAULT.reserveShare * reserves.reduce((a, u) => a + worth(u, 'defence'), 0)) * terrain + 0.35 * Math.min(1, days / 20);
  const ratio = ours / Math.max(0.2, theirs);
  // staging: the last district of ours before the enemy's, along the slowest brigade's route
  let staging = -1; let eta = 0;
  for (const u of over ? [] : mine) {
    if (neighbours(u.location).includes(target)) { eta = Math.max(eta, 0); if (staging < 0) staging = u.location; continue; }
    const r = st.routeTo(u.id, target).route;
    if (!r) return bad(`${unitName(u)} has no way there`);
    const path = r.path as number[];
    let s = path[0];
    for (const q of path) { if (q === target) break; if (controllerOf(q) === me) s = q; else break; }
    if (staging < 0) staging = s;
    eta = Math.max(eta, (r.hours ?? 0) / 24);
  }
  const verdict = ratio >= ASSAULT.strong ? 'strong' : ratio >= ASSAULT.fair ? 'fair' : ratio >= ASSAULT.thin ? 'thin' : 'hopeless';
  const says = verdict === 'strong' ? `${mine.length === 1 ? 'One brigade' : `${mine.length} brigades`} should take it in about ${turnWord(days)}.`
    : verdict === 'fair' ? 'An even fight: expect losses. More brigades, or artillery, would help.'
      : verdict === 'thin' ? 'Too few: they will be thrown back. Bring more or soften it up with strikes first.' : 'These would be destroyed.';
  return { ok: true, staging, target, brigades: mine.length, etaDays: eta, ours, theirs, ratio, daysToTake: days, verdict, says };
}

/** Every brigade marches so that they ALL ARRIVE ON THE SAME DAY: the near ones leave later, the far ones now (waiting at the border only gives the enemy time to bring up reserves). */
export function launchAssault(ids: string[], target: number): { ok: boolean; reason?: string; plan?: AssaultPlan } {
  const plan = assaultPlan(ids, target);
  if (!plan.ok) return { ok: false, reason: plan.reason, plan };
  const mine = choose(ids);
  const st = useUnitStore.getState();
  const now = useSimStore.getState().gameHours;
  const legs = mine.map((u) => ({ id: u.id, hours: neighbours(u.location).includes(target) ? 12 : (st.routeTo(u.id, target).route?.hours ?? 0) })).filter((l) => l.hours > 0);
  if (!legs.length) return { ok: false, reason: 'No brigade could be ordered', plan };
  const slowest = Math.max(...legs.map((l) => l.hours));
  const s = useAssaults.getState();
  const list = s.list.filter((g) => g.target !== target);
  useAssaults.setState({ list: [...list, { id: `as${s.seq}`, units: legs.map((l) => ({ id: l.id, departAt: now + (slowest - l.hours) })), staging: plan.staging ?? -1, target, from: now, arriveAt: now + slowest, sent: [] }], seq: s.seq + 1 });
  tickAssaults(now);
  return { ok: true, plan };
}

/** Daily: send each brigade at its own departure time. */
export function tickAssaults(now: number): void {
  const s = useAssaults.getState();
  if (!s.list.length) return;
  const me = playerActor() ?? '';
  const st = useUnitStore.getState();
  const keep: AssaultGroup[] = [];
  for (const g of s.list) {
    if (!mapEnemies(controllerOf(g.target), me)) continue;
    const sent = [...g.sent];
    for (const u of g.units) {
      if (sent.includes(u.id) || now < u.departAt) continue;
      const live = st.units.find((x) => x.id === u.id);
      // a full province makes the brigade wait its turn: reinforcements go in as room opens up
      const r = live && live.strength > 0 && !live.order ? st.move(u.id, g.target) : null;
      if (r && !r.ok && /^Full/.test(r.reason ?? '')) continue;
      sent.push(u.id);
    }
    if (sent.length < g.units.length) keep.push({ ...g, sent });
  }
  useAssaults.setState({ list: keep });
}
