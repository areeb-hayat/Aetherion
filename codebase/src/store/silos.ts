/**
 * Missile silos, and what every launcher may load (A2, docs/SPEC_ARMS.md 7). A silo is a development (MIL-03): it holds any type in the national stock (store/warfare), is aimed like a battery by clicking a target inside its
 * ring, and fires one salvo; then it reloads. In the air war it stands as a battery that is there only to fire (store/airWar): a strike on it is a strike on a development.
 */
import { MISSILES, MISSILE_IDS, SILO, type MissileId } from '@/config/armsDictionary';
import { MISSILE, MISSILE_RANGE_KM, type StrikeTarget } from '@/config/air';
import { TURN_DAYS } from '@/config/stockpiles';
import { freshRecord, type Unit } from '@/sim/units';
import { missileKm, missileOf } from '@/sim/reach';
import { stoppedBySiege } from '@/sim/siegeChannel';
import { addMissiles, roundsOf, spendStock, useWarfare } from '@/store/warfare';
import { useBuildingStore } from '@/store/buildings';
import { sitesCalled } from '@/store/shields';
import { controllerOf, strikeWhyNot, unitById, useUnitStore } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';

const PREFIX = 'silo:';
export const isSilo = (u: { id: string }): boolean => u.id.startsWith(PREFIX);
/** Missiles a silo holds: one salvo. */
export const TUBES = MISSILE.salvo;
export interface SiloState { missile?: MissileId; /** How many of that type stand in its tubes, out of the depot already. */ n?: number; /** Left empty after it fires, when the player wants it so. */ keepEmpty?: boolean; order?: { target: number; strike: StrikeTarget }; /** gameHours it can fire again. */ ready?: number }
const now = () => useSimStore.getState().gameHours;
const stateOf = (id: string): SiloState => useWarfare.getState().silos[id] ?? {};
const put = (id: string, next: SiloState) => useWarfare.setState((s) => ({ silos: { ...s.silos, [id]: { ...s.silos[id], ...next } } }));

/** The silos that stand and work, as launchers. */
export function siloUnits(nation?: string): Unit[] {
  const { sites, hurt } = useBuildingStore.getState(), out: Unit[] = [], t = now();
  for (const s of sitesCalled(sites, SILO.code)) {
    if (t < s.doneAt || hurt[s.id] || (nation !== undefined && s.nation !== nation) || controllerOf(s.pid) !== s.nation || stoppedBySiege(s.pid, s.zone)) continue;
    const id = PREFIX + s.id, st = stateOf(id), missile = st.missile ?? 'SRBM';
    out.push({
      id, nation: s.nation, type: MISSILES[missile].as, missile, number: 1, customName: 'Missile silo', loaded: Math.min(TUBES, st.n ?? 0), location: s.pid, zone: s.zone, strength: 1, record: freshRecord(0), awards: [],
      salvos: t >= (st.ready ?? 0) ? 1 : 0, order: st.order ? { kind: 'MISSION', mission: 'STRIKE', ...st.order } : undefined,
    });
  }
  return out;
}
/** Silos with nothing to do and a salvo ready. */
export const readySilos = (nation: string): Unit[] => siloUnits(nation).filter((u) => !u.order && (u.salvos ?? 0) >= 1);
/** A unit on the map, or a silo standing in for one. */
export const launcherById = (id: string | null | undefined): Unit | undefined => (!id ? undefined : id.startsWith(PREFIX) ? siloUnits().find((u) => u.id === id) : unitById(useUnitStore.getState().units, id));

/** Turns until a silo can fire again (0: now). */
export const reloadTurns = (id: string): number => Math.max(0, Math.ceil(((stateOf(id).ready ?? 0) - now()) / (TURN_DAYS * 24)));

/** The types a launcher takes: a silo takes them all, a battery its own class, a ship cruise missiles. */
export const loadable = (u: Unit): MissileId[] => (MISSILE_RANGE_KM[u.type] === undefined ? [] : MISSILE_IDS.filter((id) => isSilo(u) || (MISSILES[id].as === 'BALLISTIC') === (u.type === 'BALLISTIC')));
/** Every type it takes, with what we hold and how far it goes; the one loaded is marked. */
export const loads = (u: Unit): { id: MissileId; held: number; km: number; on: boolean }[] => loadable(u).map((id) => ({ id, held: roundsOf(u.nation)[id] + (missileOf(u) === id ? u.loaded ?? 0 : 0), km: missileKm(u, id), on: missileOf(u) === id }));
/** The cheapest type in stock that gets there and can hurt what is there. */
export function missileFor(u: Unit, km: number, strike: StrikeTarget): MissileId | undefined {
  return loads(u).filter((x) => x.held > 0 && x.km >= km && MISSILES[x.id][strike === 'SHIPS' ? 'ships' : 'land'] > 0).sort((a, b) => MISSILES[a.id].cost - MISSILES[b.id].cost || a.km - b.km)[0]?.id;
}

/** Whether a nuclear missile stands in it (store/warheads). */
export const atomIn: { has: (id: string) => boolean } = { has: () => false };
const giveBack = (nation: string, id: MissileId, n: number): void => { if (n > 0) addMissiles(nation, id, n); };
/** Put a type into a silo, as many as fit and the depot holds, or exactly `n` of them; what stood there of another type goes back to the depot. */
export function loadSilo(id: string, missile: MissileId, n: number = TUBES): { ok: boolean; reason?: string } {
  const st = stateOf(id), u = launcherById(id);
  if (!u) return { ok: false, reason: 'The silo is out of action' };
  if (st.order) return { ok: false, reason: 'It is about to fire. Call it off first' };
  if (n > 0 && atomIn.has(id)) return { ok: false, reason: 'A nuclear missile stands in it: take it out first' };
  const had = u.loaded ?? 0, same = missileOf(u) === missile, want = Math.max(0, Math.min(TUBES, Math.floor(n)));
  if (!same) giveBack(u.nation, missileOf(u), had);
  const now0 = same ? had : 0;
  if (want < now0) giveBack(u.nation, missile, now0 - want);
  const got = want > now0 ? spendStock(u.nation, missile, want - now0) : 0;
  put(id, { missile, n: want < now0 ? want : now0 + got });
  return want > now0 && got < want - now0 && n !== TUBES ? { ok: false, reason: 'We have no more of these' } : { ok: true };
}
/** After it fires: fill it again from the depot, or leave it empty. */
export const keepLoaded = (id: string, on: boolean): void => put(id, { keepEmpty: !on });
export const keepsLoaded = (id: string): boolean => !stateOf(id).keepEmpty;
/** How many missiles these launchers fire together: what stands in a silo's tubes, and a salvo each for the others while the depot has them. */
export function salvoOf(who: readonly Unit[], id: MissileId): number {
  const inTubes = who.reduce((n, u) => n + (isSilo(u) ? u.loaded ?? 0 : 0), 0), rest = who.filter((u) => !isSilo(u)).length * MISSILE.salvo;
  return inTubes + (rest ? Math.min(rest, who.length ? roundsOf(who[0].nation)[id] : 0) : 0);
}
/** Fire them: out of the depot, and out of the tubes (which doneFiring empties). */
export function fireSalvo(who: readonly Unit[], id: MissileId): number {
  const inTubes = who.reduce((n, u) => n + (isSilo(u) ? u.loaded ?? 0 : 0), 0), rest = who.filter((u) => !isSilo(u)).length * MISSILE.salvo;
  return inTubes + (rest ? spendStock(who[0].nation, id, rest) : 0);
}
/** Aim a silo: one salvo, on the next day of the war. */
export function launch(id: string, target: number, strike: StrikeTarget): { ok: boolean; reason?: string } {
  const u = launcherById(id);
  if (!u) return { ok: false, reason: 'The silo is out of action' };
  if (u.order) return { ok: false, reason: 'Already aimed' };
  if ((u.salvos ?? 0) < 1) return { ok: false, reason: 'Still reloading' };
  const why = strikeWhyNot(u, 'STRIKE', target, strike);
  if (why) return { ok: false, reason: why };
  put(id, { order: { target, strike } });
  return { ok: true };
}
export const callOff = (id: string): void => put(id, { order: undefined });
/** The silos among those that fired are empty until they have reloaded. */
export function doneFiring(fired: readonly Unit[], t: number): void {
  for (const u of fired) if (isSilo(u)) put(u.id, { order: undefined, ready: t + SILO.reload * TURN_DAYS * 24, n: keepsLoaded(u.id) ? spendStock(u.nation, missileOf(u), TUBES) : 0 });
}
