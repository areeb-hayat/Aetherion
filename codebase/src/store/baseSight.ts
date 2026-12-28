/** What we know of the bases of others (docs/SPEC_CLEAR_PLAY.md 6): that a base is there is known; what stands on it only once somebody of ours has seen it, and as it was then. */
import { noteSightings } from '@/store/sight';
import { agentsSee } from '@/store/agentState';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SCOUT } from '@/config/scout';
import { DETECTION } from '@/config/combat';
import { SPACE } from '@/config/warfare';
import { TURN_DAYS } from '@/config/stockpiles';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { SAM_RANGE_KM } from '@/config/air';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate } from '@/lib/format';
import { idFraction } from '@/sim/detection';
import { yearsElapsed } from '@/sim/growth';
import { coverage } from '@/sim/intelligence';
import { liveTies } from '@/sim/intelView';
import { distanceKm } from '@/sim/movement';
import { unit as seeded } from '@/sim/people';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { canFly, inReach } from '@/store/airWar';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { samKm, workingShields } from '@/store/shields';
import { inView, resetSightings } from '@/store/sight';
import { useSimStore } from '@/store/simStore';
import { onStatecraftTurn } from '@/store/statecraft';
import { controllerOf, mapEnemies, useUnitStore } from '@/store/unitStore';
import { overflightBlocker, satelliteSeen } from '@/store/warfare';
import { basesIn, holderOf, plannedUnits, resetWorldBases, unitsOn, worldBases, type WorldBase } from '@/store/worldBases';
import { useWorldStore } from '@/store/worldStore';

const TURN_H = TURN_DAYS * 24, now = () => useSimStore.getState().gameHours, turnOf = (h: number) => Math.floor(h / TURN_H + 1e-6), nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
export type How = 'ground' | 'radar' | 'flight' | 'orbit' | 'agents';
export interface Seen { at: number; how: How; n: [UnitType, number][] }
interface State { /** By base: what stood on it when it was last seen. */ seen: Record<string, Seen>; /** Turn of the last look round. */ looked: number; /** Squadrons that have flown to look, by turn. */ flew: Record<string, number>; /** Where our flights have been, and when. */ over: { pid: number; at: number }[] }
const fresh = (): State => ({ seen: {}, looked: -1, flew: {}, over: [] });
export const useBaseSight = create<State>()(persist(fresh, { name: 'aetherion-basesight', version: 1, storage: deferredStorage<State>() }));
export const resetBaseSight = (): void => { useBaseSight.setState(fresh(), true); resetWorldBases(); resetSightings(); };
export const baseKey = (b: Pick<WorldBase, 'province' | 'kind'>): string => `${b.province}:${b.kind}`;

/** Everything of ours that looks beyond our own ground today. */
function eyes(me: string) {
  const { units } = useUnitStore.getState(), h = now(), radar: { at: number; km: number }[] = [], drones: number[] = [], years = yearsElapsed(h), ties = liveTies(), sat = satelliteSeen(units, me), per = new Map<string, { orbit: number; agents: number }>();
  for (const u of units) {
    if (u.nation !== me || u.strength <= 0 || !isActive(u)) continue;
    if (domainOfType(u.type) === 'naval' && u.type !== 'SUBMARINE') radar.push({ at: u.location, km: DETECTION.shipRadiusKm }); else if (SAM_RANGE_KM[u.type]) radar.push({ at: u.location, km: DETECTION.radarRadiusKm });
    if (u.type === 'DRONE_ISR' && u.order?.kind === 'MISSION' && u.order.mission === 'PATROL') drones.push(u.order.target);
  }
  for (const s of workingShields(me)) if (s.effectiveness > 0.3) radar.push({ at: s.pid, km: DETECTION.radarRadiusKm });
  for (const o of useBaseSight.getState().over) if (turnOf(o.at) === turnOf(h)) drones.push(o.pid);
  const one = [...new Map(radar.map((r) => [`${r.at}|${r.km}`, r])).values()]; // (ships that lie together see the same)
  const of = (n: string) => { let v = per.get(n); if (!v) per.set(n, (v = { orbit: Math.min(SPACE.seenCap, coverage(me, n, 'GEOINT', years, ties) + sat), agents: agentsSee(me, n) ?? coverage(me, n, 'HUMINT', years, ties) * DETECTION.spyShare })); return v; };
  return { radar: one.map((r) => ({ ...r, lat: latOf(r.at) })), drones: drones.map((at) => ({ at, km: DETECTION.isrRadiusKm, lat: latOf(at) })), of };
}
/** Is any of these within its reach of a place? The difference in latitude alone rules most of them out. */
const latOf = (pid: number) => useWorldStore.getState().provinces.get(pid)?.centroid[1] ?? 0;
const anyNear = (l: readonly { at: number; km: number; lat: number }[], pid: number): boolean => { const lat = latOf(pid); return l.some((r) => Math.abs(r.lat - lat) * 110 <= r.km && distanceKm(r.at, pid) <= r.km); };
/** How we see a base today, or null. Radar finds aircraft and ships, not a camp. */
function howSeen(b: WorldBase, me: string, e: ReturnType<typeof eyes>): How | null {
  if (inView(b.province, me)) return 'ground';
  if (anyNear(e.drones, b.province)) return 'flight';
  if (b.kind !== 'ACADEMY' && anyNear(e.radar, b.province)) return 'radar';
  const k = baseKey(b), c = e.of(holderOf(b));
  if (idFraction(`${k}|orbit`) < c.orbit) return 'orbit';
  return idFraction(`${k}|spy`) < c.agents ? 'agents' : null;
}
function countOf(b: WorldBase): [UnitType, number][] { const m = new Map<UnitType, number>(); for (const u of unitsOn(b)) if (u.type !== 'SUBMARINE') m.set(u.type, (m.get(u.type) ?? 0) + 1); return [...m].sort((a, c) => c[1] - a[1] || (a[0] < c[0] ? -1 : 1)); }

/** The look round: once a turn, and again when something has flown there. */
export function look(): void {
  const me = playerActor(); if (!me) return;
  const e = eyes(me), h = now(), seen = { ...useBaseSight.getState().seen };
  for (const list of worldBases().values()) for (const b of list) { if (holderOf(b) === me) continue; const how = howSeen(b, me, e); if (how) seen[baseKey(b)] = { at: h, how, n: countOf(b) }; }
  useBaseSight.setState((s) => ({ seen, looked: turnOf(h), over: s.over.filter((o) => turnOf(o.at) >= turnOf(h) - 1), flew: Object.fromEntries(Object.entries(s.flew).filter(([, t]) => t >= turnOf(h))) }));
}
/** The first page of a turn looks round if the turn has not. */
export const lookIfDue = (): void => { if (useBaseSight.getState().looked !== turnOf(now())) look(); };
export const seenOn = (b: Pick<WorldBase, 'province' | 'kind'>): Seen | null => useBaseSight.getState().seen[baseKey(b)] ?? null;
export const seenTurns = (s: Seen): number => Math.max(0, turnOf(now()) - turnOf(s.at));

const many = (w: string) => (/y$/.test(w) ? w.replace(/y$/, 'ies') : `${w}s`), low = (w: string) => (/^[A-Z]{2}/.test(w) ? w : w.replace(/^./, (c) => c.toLowerCase()));
export const typeWords = (t: UnitType, n: number): string => { const w = low(UNIT_TYPES[t].label); return `${n} ${n === 1 ? w : many(w)}`; };
export const HOW: Record<How, string> = { ground: 'from our own ground', radar: 'by our radar', flight: 'by our flight', orbit: 'from orbit', agents: 'by our agents' };
const when = (s: Seen): string => { const t = seenTurns(s); return t === 0 ? 'seen this turn' : t === 1 ? 'seen last turn' : `seen ${t} turns ago`; };
/** "2 fighter squadrons and 1 battery, seen last turn, by our radar". */
export function baseSays(b: Pick<WorldBase, 'province' | 'kind'>): string {
  const s = seenOn(b); if (!s) return 'Nobody of ours has seen what stands on it';
  const w = s.n.map(([t, n]) => typeWords(t, n));
  return `${w.length ? (w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}` : w[0]) : 'Nothing stood on it'}, ${when(s)}`;
}

/* -- a flight to look -------------------------------------------------------------------------- */
/** What of `foe`'s can reach the sky over a place. */
function guns(foe: string, pid: number): number[] {
  const { units } = useUnitStore.getState(), raised = units.some((u) => u.nation === foe), out: number[] = [];
  for (const u of raised ? units : plannedUnits(foe)) if (u.nation === foe && u.strength > 0 && SAM_RANGE_KM[u.type] && distanceKm(u.location, pid) <= (samKm(u) ?? 0)) out.push(Math.min(1, u.strength));
  for (const s of workingShields(foe)) if (s.effectiveness > 0 && distanceKm(s.pid, pid) <= s.km) out.push(Math.min(1, s.effectiveness));
  return out;
}
export interface ScoutPlan { ok: boolean; why?: string; unit?: Unit; /** Chance that it is shot down. */ risk: number; /** They can see it: in peace they take it badly. */ noticed: boolean; peace: boolean }
export function scoutPlan(pid: number): ScoutPlan {
  const me = playerActor(), foe = controllerOf(pid), no = (why: string): ScoutPlan => ({ ok: false, why, risk: 0, noticed: false, peace: false });
  if (!me || !foe || foe === me) return no('It is our own ground');
  const { flew } = useBaseSight.getState(), t = turnOf(now()), all = useUnitStore.getState().units.filter((u) => u.nation === me && SCOUT.types.includes(u.type) && !u.order && canFly(u)), near = all.filter((u) => inReach(u, pid)), free = near.filter((u) => flew[u.id] !== t);
  if (!all.length) return no('We have no drone or jet ready to fly');
  if (!near.length) return no('None of our drones and jets reaches it');
  if (!free.length) return no('Those that reach it have flown this turn');
  const open = free.filter((u) => !overflightBlocker(me, u.location, pid)); if (!open.length) return no(`${nm(overflightBlocker(me, free[0].location, pid)!)} will not let us fly over it`);
  const unit = open.sort((a, b) => SCOUT.types.indexOf(a.type) - SCOUT.types.indexOf(b.type) || b.strength - a.strength || (a.id < b.id ? -1 : 1))[0], g = guns(foe, pid), risk = Math.min(SCOUT.most, 1 - g.reduce((q, x) => q * (1 - SCOUT.each * x), 1)) * (unit.type === 'DRONE_ISR' ? 1 : SCOUT.jet);
  return { ok: true, unit, risk, noticed: g.length > 0, peace: !mapEnemies(foe, me) };
}
/** It flies at once, and cannot be taken back: what is seen is seen. */
export function scout(pid: number): { ok: boolean; reason?: string; downed?: boolean; says?: string } {
  const p = scoutPlan(pid), me = playerActor(); if (!p.ok || !p.unit || !me) return { ok: false, reason: p.why };
  const t = turnOf(now()), foe = controllerOf(pid), place = useWorldStore.getState().provinces.get(pid)?.name ?? '', downed = seeded('scout', me, p.unit.id, pid * 1000 + t) < p.risk, id = p.unit.id;
  useBaseSight.setState((s) => ({ flew: { ...s.flew, [id]: t }, over: downed ? s.over : [...s.over, { pid, at: now() }] }));
  useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id && downed ? { ...u, strength: Math.max(0.05, u.strength - SCOUT.loss) } : u)), rev: s.rev + 1 }));
  if (p.peace && p.noticed) useDiplomacyStore.getState().applyDelta(foe, me, downed ? SCOUT.downed : SCOUT.seen);
  if (!downed) look();
  const found = basesIn(pid).filter((b) => holderOf(b) === foe).map((b) => baseSays(b)), says = downed ? `Our flight over ${place} was shot down. ${p.peace ? `${nm(foe)} is angry.` : 'We learned nothing.'}` : `Our flight over ${place} is back. ${found[0] ? `${found[0]}.` : ''}`;
  useNotificationStore.getState().push({ quiet: !downed, id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', kind: 'forces', severity: downed ? 'HIGH' : 'LOW', headline: downed ? `Flight over ${place} shot down` : `Flight over ${place}`, detail: says });
  return { ok: true, downed, says };
}
onStatecraftTurn(() => { look(); noteSightings(); });
