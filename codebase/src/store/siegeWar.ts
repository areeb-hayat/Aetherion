/**
 * ============================================================================
 *  AETHERION — SIEGES  (slice S4; spec 3.3, 12.3 and 17; rules in sim/siege)
 * ============================================================================
 *  A city is under siege while every way into it is held or contested by the enemy and none of its own side stands outside to open one. The land war
 *  (store/landWar) calls this twice a day:
 *    ringsDay   before supply: which cities are surrounded this morning, whether ships still reach the port, and what the garrison eats
 *    siegeDay   after the fighting: food, deaths, morale and standing move a day; a garrison gives up, breaks out, or is relieved
 *  and once more, cityFell, when a province with a siege changes hands. With a garrison in the city there is no daily battle unless somebody assaults it: the
 *  ring does the work. An empty city falls by the occupation clock as before, but it goes hungry and stops earning like any other.
 *  Saved with the campaign ('aetherion-sieges'). Nothing here imports the land war: what it needs of it comes in the call.
 */
import { die, zonePeople } from '@/store/census';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { SIEGE, MORALE, BATTLE, BLOCKADE } from '@/config/combatDictionary';
import { SUPPLY, ROLES } from '@/config/combat';
import { NAVAL } from '@/config/naval';
import { blockadeCut } from '@/sim/damageChannel';
import { surrounded, waysOpen, ringPlan, storesFor, dayOfSiege, givesUp, siegeUnrest, cityShare, breakoutOdds, foodWords, type Approach, type SiegeState } from '@/sim/siege';
import { publishSieges, publishStrain, type SiegeEffect } from '@/sim/siegeChannel';
import { moraleOf } from '@/sim/competence';
import { roll } from '@/sim/luck';
import { centreOf } from '@/sim/centre';
import { isLake, landZones, zoneById, zoneProvince, type Zone } from '@/sim/zones';
import { neighbours } from '@/sim/graph';
import { portCell } from '@/sim/naval';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { useUnitStore, controllerOf, mapEnemies, gunsQuiet, coBelligerents } from '@/store/unitStore';
import { ZONE_CAP } from '@/config/combatDictionary';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { homeless } from '@/sim/homeless';
import { CAMP } from '@/config/camps';
import { useRefugeeStore } from '@/store/refugees';
import { civiliansKilled } from '@/store/warfare';
import { gainPrestige, losePrestige } from '@/store/prestige';
import type { Severity } from '@/types';

export interface Siege extends SiegeState {
  pid: number;
  /** The city's zone and its name. */
  zone: number;
  city: string;
  /** Who holds it, who is around it. */
  holder: string;
  by: string;
  since: number;
  /** The people inside, and what the city weighs. */
  people: number;
  weight: number;
  /** Ships still reach its port; a road was open this morning. */
  sea: boolean;
  road: boolean;
  /** Brigades of the holder's side are inside. */
  manned: boolean;
  /** Orders standing: the besieger storms it, or lets civilians out; the holder gives it up, or cuts its way out. */
  assault?: boolean;
  corridor?: boolean;
  /** Those who have walked out and are too few yet to be a group of their own. */ gone?: number;
  yields?: boolean;
  breakout?: boolean;
  /** Hour guns last fell on it. */
  shelledAt?: number;
}

interface State {
  sieges: Record<number, Siege>;
  /** What sieges did to each government's standing: legitimacy points as of `at`, fading. */
  strain: Record<string, { v: number; at: number }>;
  reset: () => void;
}
const HALF_LIFE = SIEGE.shame.halfLifeTurns * 168;
const DAY = 24;

export const useSieges = create<State>()(
  persist(
    (set): State => ({ sieges: {}, strain: {}, reset: () => { set({ sieges: {}, strain: {} }); inside.clear(); publish(); } }),
    { name: 'aetherion-sieges', version: 1, storage: deferredStorage(), partialize: (s) => ({ sieges: s.sieges, strain: s.strain }) as never, onRehydrateStorage: () => () => publish() },
  ),
);
const all = () => useSieges.getState().sieges;
export const siegeAt = (pid: number): Siege | undefined => all()[pid];
export const resetSieges = (): void => useSieges.getState().reset();

const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const provinceName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
const now = () => useSimStore.getState().gameHours;
const notify = (severity: Severity, headline: string, detail: string) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', severity, headline, detail });

/** Brigades shut in today, and the share of full supply their city can give them. */
const inside = new Map<string, number>();
/** What a brigade shut in a city draws from its stores today (0 when they are empty); undefined for every other brigade. */
export const rationOf = (unitId: string): number | undefined => inside.get(unitId);

function publish(): void {
  const effects = new Map<number, SiegeEffect>();
  for (const s of Object.values(all())) {
    if (s.road) continue;
    const z = zoneById(s.zone);
    const pop = useWorldStore.getState().provinces.get(s.pid)?.data.population ?? 0;
    effects.set(s.pid, { zones: new Set([s.zone, ...(z?.nb ?? [])]), share: cityShare(s.people, pop), unrest: siegeUnrest(s.hungryDays) });
  }
  publishSieges(effects, new Set(inside.keys()));
  publishStrain(useSieges.getState().strain, HALF_LIFE);
}

/** Move a government's standing by `points` (negative: it loses), on top of what is left of the last sieges. */
function strain(nation: string, points: number, gameHours: number): void {
  if (!points) return;
  const s = useSieges.getState().strain[nation];
  const left = s ? s.v * Math.pow(0.5, Math.max(0, gameHours - s.at) / HALF_LIFE) : 0;
  const v = Math.max(-SIEGE.shame.most, Math.min(SIEGE.shame.most, left + points));
  useSieges.setState((st) => ({ strain: { ...st.strain, [nation]: { v, at: gameHours } } }));
}

const stands = (u: Unit): boolean => domainOfType(u.type) === 'land' && u.strength > 0 && isActive(u) && u.order?.kind !== 'MOVE';
const sameSide = (n: string, holder: string): boolean => n === holder || coBelligerents(n, holder);

/** The city a province's siege is fought for: its urban zone, if it has one with land around it. */
export function cityZone(pid: number): Zone | null {
  const z = centreOf(pid, useWorldStore.getState().provinces.get(pid)?.centroid);
  return z && z.g.includes('urban') && z.nb.some((n) => zoneById(n)) ? z : null;
}
const peopleOf = (z: Zone, pid: number): number => {
  void pid; return Math.round(zonePeople(z.id));
};

/** The zones beside this one, the city left out. */
const touching = (z: Zone) => (id: number): number[] => zoneById(id)?.nb.filter((n) => n !== z.id) ?? [];
const provincesIn = (zones: readonly number[]): number => new Set(zones.map(zoneProvince)).size;

/** Every way into the city and who has it, for units standing where `zoneOf` puts them. Many a city lies at the edge of its province, so roads come in from the
 *  next one: once every road of its own province is shut, a brigade the ring can spare patrols those of one province beside it. */
function approachesOf(z: Zone, holder: string, near: readonly Unit[], zoneOf: (u: Unit) => number | undefined): Approach[] {
  const foe = new Set<number>(), own = new Set<number>();
  for (const u of near) {
    const at = zoneOf(u);
    if (at === undefined || at === z.id) continue;
    if (mapEnemies(u.nation, holder)) { if (ROLES[u.type]?.holds && u.posture !== 'WITHDRAW') foe.add(at); }
    else if (sameSide(u.nation, holder)) own.add(at);
  }
  const ways = z.nb.flatMap((id): Approach[] => {
    const a = zoneById(id);
    if (!a || isLake(a)) return []; // nobody comes over the lake
    const c = controllerOf(zoneProvince(id));
    return [{ id, enemyOn: foe.has(id), enemyBeside: a.nb.some((n) => foe.has(n)), shutGround: !sameSide(c, holder), ownOn: own.has(id) }];
  });
  const open = waysOpen(ways), stand = [...foe].filter((q) => zoneProvince(q) === z.p), touch = touching(z);
  if (!open.length || !stand.length || open.some((q) => zoneProvince(q) === z.p || own.has(q))) return ways;
  const men = near.filter((u) => { const q = zoneOf(u); return q !== undefined && stand.includes(q) && mapEnemies(u.nation, holder) && ROLES[u.type]?.holds && u.posture !== 'WITHDRAW'; }).length;
  const ring = ringPlan(ways.map((w) => w.id).filter((q) => stand.includes(q) || touch(q).some((n) => stand.includes(n))), stand, touch)?.length ?? stand.length;
  return men - Math.max(1, ring) < provincesIn(open) ? ways : ways.map((w) => (open.includes(w.id) ? { ...w, enemyBeside: true } : w));
}

/** The zones a side's brigades in the province would take to close the ring, by brigade; null when they are too few or a way in runs through ground beyond them. */
function closeRing(z: Zone, holder: string, brigades: readonly Unit[], near: readonly Unit[]): Map<string, number> | null {
  const movable = new Set(brigades.map((u) => u.id));
  const open = waysOpen(approachesOf(z, holder, near.filter((u) => !movable.has(u.id)), (u) => u.zone));
  if (!open.length) return new Map();
  const stand = landZones(z.p).filter((q) => q.id !== z.id).map((q) => q.id), touch = touching(z);
  const near1 = (q: number) => stand.includes(q) || touch(q).some((n) => stand.includes(n)), far = open.filter((q) => !near1(q));
  const plan = ringPlan(open.filter(near1), stand, touch);
  if (plan && !plan.length && stand.length) plan.push(stand[0]); // somebody has to stand there for the patrols to ride out from
  if (!plan?.length || far.some((q) => zoneProvince(q) === z.p) || plan.length + provincesIn(far) > brigades.length) return null;
  const out = new Map<string, number>();
  const list = [...brigades].sort((a, b) => (a.id < b.id ? -1 : 1));
  // whoever already stands where a brigade is wanted stays there
  const left = plan.filter((q) => { const u = list.find((x) => x.zone === q && !out.has(x.id)); if (u) out.set(u.id, q); return !u; });
  for (const q of left) { const u = list.find((x) => !out.has(x.id)); if (u) out.set(u.id, q); }
  // the rest take their places in the ring behind them, none more than a zone holds
  const on = new Map<number, number>();
  for (const q of out.values()) on.set(q, (on.get(q) ?? 0) + 1);
  for (const u of list) {
    if (out.has(u.id) || (u.zone !== undefined && u.zone !== z.id && (on.get(u.zone) ?? 0) < ZONE_CAP && !plan.includes(u.zone))) continue;
    const q = plan.find((x) => (on.get(x) ?? 0) < ZONE_CAP);
    if (q !== undefined) { out.set(u.id, q); on.set(q, (on.get(q) ?? 0) + 1); }
  }
  return out;
}

export interface RingCtx {
  gameHours: number;
  units: readonly Unit[];
  me: string | null;
  weightOf: (pid: number) => number;
  fortOf: (pid: number) => number;
  capital: (pid: number) => boolean;
}

/** The morning's rings. Returns the brigades of an AI besieger that take new zones to close one. */
export function ringsDay(c: RingCtx): Map<string, number> {
  const moved = new Map<string, number>();
  const before = all();
  inside.clear();
  const at = new Map<number, Unit[]>();
  for (const u of c.units) if (stands(u)) { const l = at.get(u.location); if (l) l.push(u); else at.set(u.location, [u]); }
  const cands = new Set<number>(Object.keys(before).map(Number));
  for (const [pid, here] of at) { const h = controllerOf(pid); if (here.some((u) => u.nation !== h && ROLES[u.type]?.holds && mapEnemies(u.nation, h))) cands.add(pid); }
  if (!cands.size) return moved;
  let ships: Map<number, string[]> | null = null;
  const seaShut = (cell: number, holder: string): boolean => {
    if (!ships) {
      ships = new Map();
      for (const u of c.units) if (domainOfType(u.type) === 'naval' && u.type !== 'SUBMARINE' && u.strength >= NAVAL.damagedAt && isActive(u)) ships.set(u.location, [...(ships.get(u.location) ?? []), u.nation]);
    }
    const there = ships.get(cell) ?? [];
    return there.some((n) => mapEnemies(n, holder)) && !there.some((n) => sameSide(n, holder));
  };
  const next: Record<number, Siege> = {};
  for (const pid of [...cands].sort((a, b) => a - b)) {
    const old = before[pid];
    const holder = controllerOf(pid);
    const z = cityZone(pid);
    const here = at.get(pid) ?? [];
    const foes = here.filter((u) => ROLES[u.type]?.holds && u.posture !== 'WITHDRAW' && mapEnemies(u.nation, holder)).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (!z || !holder || (old && old.holder !== holder)) continue; // the ground has changed hands: that siege is history
    if (!foes.length) { if (old) lifted(old, c); continue; }
    const by = old && foes.some((u) => u.nation === old.by) ? old.by : foes[0].nation;
    const ours = here.filter((u) => sameSide(u.nation, holder));
    const garrison = ours.filter((u) => u.zone === z.id);
    const field = ours.length - garrison.length;
    if (!old && field > 0) continue; // somebody of its own side is outside to open a road: that is a battle, not a siege
    const near = [...here, ...[...neighbours(pid)].flatMap((nb) => at.get(nb) ?? [])];
    const zoneOf = (u: Unit) => moved.get(u.id) ?? u.zone;
    let ways = approachesOf(z, holder, near, zoneOf);
    // an AI besieger spreads its brigades round a city that somebody holds; the player places theirs, or orders it (surroundCity)
    if (!surrounded(ways) && garrison.length && !field) {
      const ai = foes.filter((u) => u.nation !== c.me && !u.order);
      const plan = ai.length ? closeRing(z, holder, ai, near) : null;
      if (plan?.size) { for (const [id, q] of plan) moved.set(id, q); ways = approachesOf(z, holder, near, zoneOf); }
    }
    const closed = surrounded(ways);
    if (!old && !closed) continue;
    const cell = z.g.includes('coast') ? portCell(pid) : null;
    const sea = cell !== null && !seaShut(cell, holder) && blockadeCut(pid) < BLOCKADE.starves;
    const people = peopleOf(z, pid), weight = c.weightOf(pid);
    const s: Siege = old ? { ...old, by, people, weight, sea, road: !closed, manned: garrison.length > 0 }
      : { pid, zone: z.id, city: z.n ?? provinceName(pid), holder, by, since: c.gameHours, people, weight, sea, road: false, manned: garrison.length > 0, stores: 0, full: 0, hungryDays: 0, openDays: 0, dead: 0 };
    if (!old) { s.full = storesFor(people, c.capital(pid), c.fortOf(pid)); s.stores = s.full; }
    next[pid] = s;
    if (closed) for (const u of garrison) inside.set(u.id, sea || s.stores > 0 ? SUPPLY.partialFloor : 0);
    // brigades of ours that marched in to attack go on attacking; dug in all round it (surroundCity, or their stance) they wait
    if (!old && garrison.length && by === c.me && foes.some((u) => u.nation === by && u.posture !== 'ENTRENCH' && u.aim === z.id)) s.assault = true;
    if (!old) begun(s, garrison, c);
    else if (old.sea !== sea && (holder === c.me || by === c.me)) notify(sea === (holder === c.me) ? 'MEDIUM' : 'HIGH', sea ? `Ships reach ${s.city} again` : `The sea off ${s.city} is shut`, sea ? 'The city eats while its port is open.' : foodWords(s, false));
  }
  useSieges.setState({ sieges: next });
  publish();
  return moved;
}

/** Would the ring round the city of a province be closed with the brigades standing where these units stand? What an attack from all sides does to a garrison before the first shot, for the odds. */
export function ringCloses(pid: number, units: readonly Unit[]): boolean {
  const z = cityZone(pid), holder = controllerOf(pid); if (!z || !holder) return false;
  const round = new Set([pid, ...neighbours(pid)]), near = units.filter((u) => round.has(u.location) && stands(u)), here = near.filter((u) => u.location === pid && sameSide(u.nation, holder));
  return here.length > 0 && here.every((u) => u.zone === z.id) && surrounded(approachesOf(z, holder, near, (u) => u.zone));
}

/** Peace, or an ally dropping out: a siege between two who are no longer at war is simply over. */
export function dropSettled(): void {
  const cur = all();
  const over = Object.values(cur).filter((s) => !mapEnemies(s.by, s.holder));
  if (!over.length) return;
  const next = { ...cur };
  for (const s of over) delete next[s.pid];
  inside.clear();
  useSieges.setState({ sieges: next });
  publish();
}

/** The shock of the ring closing, taken once by each brigade inside (config/combatDictionary MORALE.loss.encircled). */
const shocked = new Set<string>();
function begun(s: Siege, garrison: readonly Unit[], c: RingCtx): void {
  for (const u of garrison) shocked.add(u.id);
  if (s.holder === c.me) notify('CRITICAL', `${s.city} is surrounded`, `The troops of ${nationName(s.by)} are on every road into it. ${foodWords(s, s.sea)} Nothing in the city or around it earns while the ring holds. ${s.manned ? 'Bring an army to one of its roads, break out, or hold.' : 'Nobody of ours is inside to defend it.'}`);
  else if (s.by === c.me) notify('HIGH', `We have surrounded ${s.city}`, `${foodWords(s, s.sea)} ${s.sea ? 'Our warships must hold the sea off it to starve it.' : s.assault ? 'Our brigades are storming it. Dig them all in to starve it out instead.' : s.manned ? 'Wait for hunger to do its work, or storm it at a cost.' : 'No army defends it.'} Its people will suffer: letting them leave costs time and saves lives.`);
}

/** The ring is gone: the besiegers left or were beaten, or a road has stayed open. */
function lifted(s: Siege, c: { gameHours: number; me: string | null }): void {
  if (!s.manned) { if (s.holder === c.me) notify('MEDIUM', `${s.city} is free again`, `The troops of ${nationName(s.by)} are gone from around it.`); return; }
  strain(s.holder, SIEGE.relieved.legitimacy * s.weight, c.gameHours);
  onScore(s.holder, s.by, 'broken', s.weight);
  if (s.holder === c.me) { gainPrestige(SIEGE.relieved.prestige * s.weight, `the siege of ${s.city} is broken`); notify('HIGH', `${s.city} is relieved`, `The siege is broken after ${turnWord(Math.max(1, (c.gameHours - s.since) / DAY))}.`); }
  else if (s.by === c.me) { losePrestige(SIEGE.relieved.prestige * s.weight, `the siege of ${s.city} failed`); notify('HIGH', `The siege of ${s.city} is over`, `A road into it is open and the city stands. It held ${turnWord(Math.max(1, (c.gameHours - s.since) / DAY))}.`); }
}

/** The land war writes the war's score (store/landWar): a siege won or broken. */
let onScore: (winner: string, loser: string, what: 'fell' | 'broken', weight: number) => void = () => {};
export const onSiegeScore = (f: typeof onScore): void => { onScore = f; };

/** Is somebody storming the city today? For the player: a brigade with the assault stance storms, and so do all of them while the order stands, unless every one
 *  is dug in. An AI besieger storms when it is strong enough and starves the city out when it is not. */
export function stormedToday(s: Siege, attack: number, defence: number, me: string | null, ring: readonly Unit[] = []): boolean {
  const ours = ring.filter((u) => u.nation === me);
  if (s.by === me) return ours.some((u) => u.posture === 'ASSAULT') || (!!s.assault && ours.some((u) => u.posture !== 'ENTRENCH'));
  return attack >= SIEGE.assault.aiRatio * Math.max(defence, 1e-9);
}

export interface SiegeCtx {
  gameHours: number;
  me: string | null;
  /** The brigades after the day's fighting, and those that gave up in it. */
  units: readonly Unit[];
  gone: ReadonlySet<string>;
  /** What a brigade fights at today. */
  value: (u: Unit) => number;
  /** Transports of the holder's side in reach of the city, none if the enemy has its sky. */
  stormed: ReadonlySet<number>;
}
export type Fall = 'stormed' | 'starved' | 'yielded';
export interface SiegeResult {
  /** Brigades that lay down their arms with their city. */
  surrender: string[];
  fell: Map<number, { by: string; how: Fall }>;
  /** Brigades that cut their way out: where to; and every brigade that tried, with the share of strength it cost. */
  out: Map<string, number>;
  cost: Map<string, number>;
  /** Morale lost today. */
  morale: Map<string, number>;
}

/** Friendly ground a brigade could cut its way to, the nearest first, through at most SIEGE.breakout.reach provinces. */
export function wayOut(from: number, nation: string, units: readonly Unit[]): number | null {
  const seen = new Set([from]);
  let ring = [from];
  for (let hop = 0; hop < SIEGE.breakout.reach; hop++) {
    const next: number[] = [];
    for (const pid of ring) for (const nb of neighbours(pid)) if (!seen.has(nb) && !useWorldStore.getState().provinces.get(nb)?.isSea) { seen.add(nb); next.push(nb); }
    next.sort((a, b) => a - b);
    const ok = next.find((pid) => sameSide(controllerOf(pid), nation) && !units.some((u) => u.location === pid && stands(u) && mapEnemies(u.nation, nation)));
    if (ok !== undefined) return ok;
    ring = next;
  }
  return null;
}

/** A day of every siege, after the day's fighting. */
export function siegeDay(c: SiegeCtx): SiegeResult {
  const out: SiegeResult = { surrender: [], fell: new Map(), out: new Map(), cost: new Map(), morale: new Map() };
  const cur = all();
  const pids = Object.keys(cur).map(Number).sort((a, b) => a - b);
  if (!pids.length) { shocked.clear(); return out; }
  const next: Record<number, Siege> = { ...cur };
  const at = new Map<number, Unit[]>();
  for (const u of c.units) if (cur[u.location] && stands(u) && !c.gone.has(u.id)) { const l = at.get(u.location); if (l) l.push(u); else at.set(u.location, [u]); }
  for (const pid of pids) {
    const s = cur[pid];
    if (gunsQuiet(s.by, s.holder)) continue; // a ceasefire: food goes in, nothing falls
    const here = at.get(pid) ?? [];
    const garrison = here.filter((u) => u.zone === s.zone && sameSide(u.nation, s.holder));
    const ring = here.filter((u) => ROLES[u.type]?.holds && mapEnemies(u.nation, s.holder));
    // the last defenders went down in the streets: the city is taken
    if (s.manned && !garrison.length && c.stormed.has(pid) && ring.length) { out.fell.set(pid, { by: s.by, how: 'stormed' }); continue; }
    const r = dayOfSiege(s, { road: s.road, sea: s.sea, air: 0, corridor: !!s.corridor, shelled: s.shelledAt !== undefined && c.gameHours - s.shelledAt <= DAY, people: s.people, weight: s.weight });
    const { died, left, morale, shame, ...state } = r;
    const n: Siege = { ...s, ...state, manned: garrison.length > 0 };
    delete n.breakout;
    next[pid] = n;
    const dead = Math.floor(n.dead) - Math.floor(s.dead);
    if (dead > 0) civiliansKilled(s.by, s.holder, die(pid, dead, 'siege', s.zone));
    if (left > 0) {
      // they walk out to the next province of their own, and need a roof there
      const gone = (s.gone ?? 0) + left, to = gone < CAMP.least ? undefined : [...neighbours(pid)].find((q) => { const p = useWorldStore.getState().provinces.get(q); return !!p && !p.isSea && p.nationId === s.holder && controllerOf(q) === s.holder && !cur[q]; });
      useRefugeeStore.getState().flee(s.holder, left); n.gone = to === undefined ? gone : 0; if (to !== undefined) homeless.lost({ pid: to, n: gone, cause: 'war', from: pid, walk: true });
    }
    if (shame.besieger) strain(s.by, -shame.besieger, c.gameHours);
    if (shame.holder) strain(s.holder, -shame.holder, c.gameHours);
    if (n.openDays >= SIEGE.liftDays) { lifted(s, c); delete next[pid]; continue; }
    if (died > 0 && s.hungryDays === 0 && n.hungryDays > 0 && (s.holder === c.me || s.by === c.me)) notify(s.holder === c.me ? 'CRITICAL' : 'HIGH', `${s.city} has run out of food`, s.holder === c.me ? 'People are dying in the streets and the garrison is losing heart. Relieve it, fly food in, break out, or give the city up.' : 'It cannot hold for long now. Every turn more of its people die, and the world is counting.');
    let mean = 0;
    for (const u of garrison) { const loss = morale + (shocked.has(u.id) ? MORALE.loss.encircled : 0); out.morale.set(u.id, loss); mean += Math.max(0, moraleOf(u, c.gameHours) - loss) / garrison.length; }
    if (s.yields || (garrison.length ? givesUp(n, mean) : n.hungryDays >= SIEGE.lastTurns * 7)) {
      if (ring.length) { for (const u of garrison) out.surrender.push(u.id); out.fell.set(pid, { by: s.by, how: s.yields ? 'yielded' : 'starved' }); continue; }
    }
    if (s.breakout && garrison.length && !s.road) {
      const to = wayOut(pid, s.holder, c.units);
      const sum = (l: readonly Unit[]) => l.reduce((v, u) => v + c.value(u), 0);
      const odds = breakoutOdds(sum(garrison), sum(ring), new Set(ring.map((u) => u.zone ?? -1)).size);
      const won = to !== null && roll(`${pid}|${c.gameHours}|breakout`) < odds;
      for (const u of garrison) { out.cost.set(u.id, BATTLE.trapped.breakoutCost); if (won) out.out.set(u.id, to!); }
      if (won) n.manned = false;
      if (s.holder === c.me) notify(won ? 'HIGH' : 'CRITICAL', won ? `The garrison of ${s.city} cuts its way out` : `The breakout from ${s.city} fails`, won ? `It reaches ${provinceName(to!)}, having lost a quarter of its strength. The city is left undefended.` : 'It is thrown back into the city with a quarter of its strength gone.');
      else if (s.by === c.me) notify('HIGH', won ? `The garrison of ${s.city} breaks out` : `A breakout from ${s.city} is thrown back`, won ? `It got away to ${provinceName(to!)}. The city is undefended.` : 'It lost a quarter of its strength trying.');
    }
  }
  shocked.clear();
  useSieges.setState({ sieges: next });
  publish();
  return out;
}

/** A province with a siege has changed hands: what the fall of the city does to both governments. `how` is absent when the occupation simply ran its course. */
export function cityFell(pid: number, by: string, how: Fall | undefined, c: { gameHours: number; me: string | null }): void {
  const s = all()[pid];
  if (!s) return;
  const next = { ...all() };
  delete next[pid];
  useSieges.setState({ sieges: next });
  if (how) {
    const f = SIEGE.fall;
    strain(s.holder, -f.legitimacy.loser * s.weight, c.gameHours);
    strain(by, f.legitimacy.winner * s.weight, c.gameHours);
    onScore(by, s.holder, 'fell', s.weight);
    const long = turnWord(Math.max(1, (c.gameHours - s.since) / DAY));
    const cost = `The siege lasted ${long}${s.dead >= 100 ? ` and about ${(Math.round(s.dead / 100) * 100).toLocaleString('en-US')} civilians died` : ''}.`;
    const why = how === 'stormed' ? 'It was taken street by street.' : how === 'starved' ? 'Its garrison had nothing left to eat and laid down its arms.' : 'It was given up and its garrison laid down its arms.';
    if (s.holder === c.me) { losePrestige(f.prestige.loser * s.weight, `${s.city} fell after a siege`); notify('CRITICAL', `${s.city} has fallen`, `${why} ${cost}`); }
    else if (by === c.me) { gainPrestige(f.prestige.winner * s.weight, `${s.city} taken by siege`); notify('HIGH', `${s.city} is ours`, `${why} ${cost}`); }
  }
  publish();
}

/** Guns fell on a province: if its city is besieged its people and garrison feel it, and what is broken there is hardly patched. */
export function cityShelled(pid: number, gameHours: number): void {
  const s = all()[pid];
  if (s && s.shelledAt !== gameHours) useSieges.setState((st) => ({ sieges: { ...st.sieges, [pid]: { ...s, shelledAt: gameHours } } }));
}

/* -- the player's orders ------------------------------------------------------------------------------------------------------------------------- */

export interface Answer { ok: boolean; reason?: string }
const patch = (pid: number, p: Partial<Siege>) => useSieges.setState((st) => ({ sieges: { ...st.sieges, [pid]: { ...st.sieges[pid], ...p } } }));
const besieged = (pid: number, who: 'by' | 'holder', me: string | null = playerActor()): Siege | string => {
  const s = all()[pid];
  if (!s) return `${provinceName(pid)} is not under siege`;
  if (who === 'by' ? s.by !== me : s.holder !== me) return who === 'by' ? 'We are not the ones besieging it' : 'It is not our city';
  return s;
};

/** Our besiegers dig in to wait, or leave their trenches to attack. */
const stance = (pid: number, me: string, wait: boolean) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.nation === me && u.location === pid && domainOfType(u.type) === 'land' && ((u.posture === 'ENTRENCH') !== wait || u.aim !== undefined) ? { ...u, aim: undefined, posture: wait ? 'ENTRENCH' as const : undefined } : u)), rev: s.rev + 1 }));

/** Spread our brigades in the province round its city so that every road into it is held or watched, and dig in there to starve it out. */
export function surroundCity(pid: number): Answer {
  const me = playerActor(), z = cityZone(pid), holder = controllerOf(pid);
  if (!me || !z) return { ok: false, reason: 'There is no city here to surround' };
  if (!mapEnemies(me, holder)) return { ok: false, reason: 'We are not at war with whoever holds it' };
  const units = useUnitStore.getState().units;
  const ours = units.filter((u) => u.nation === me && u.location === pid && stands(u) && !u.order && ROLES[u.type]?.holds);
  if (!ours.length) return { ok: false, reason: 'None of our brigades stands in the province. March one in first.' };
  const nbs = new Set(neighbours(pid));
  const near = units.filter((u) => stands(u) && (u.location === pid || nbs.has(u.location)));
  if (near.some((u) => u.location === pid && u.zone !== z.id && sameSide(u.nation, holder))) return { ok: false, reason: 'Their army is still in the field here. Beat it first.' };
  const plan = closeRing(z, holder, ours, near);
  if (!plan) {
    const ids = new Set(ours.map((u) => u.id));
    const beyond = [...new Set(waysOpen(approachesOf(z, holder, near.filter((u) => !ids.has(u.id)), (u) => u.zone)).map(zoneProvince).filter((p) => p !== pid))];
    return { ok: false, reason: `Too few brigades here to watch every road into ${z.n ?? 'the city'}. ${beyond.length ? `Bring more, or take ${beyond.slice(0, 2).map(provinceName).join(' or ')} beside it.` : 'Bring more.'}` };
  }
  if (plan.size) useUnitStore.setState((s) => ({ units: s.units.map((u) => (plan.has(u.id) ? { ...u, zone: plan.get(u.id) } : u)), rev: s.rev + 1 }));
  stance(pid, me, true);
  if (all()[pid]) patch(pid, { assault: undefined });
  return { ok: true };
}

/** Storm the city, or call the assault off and let hunger work. */
export function assaultCity(pid: number, on = true): Answer {
  const s = besieged(pid, 'by');
  if (typeof s === 'string') return { ok: false, reason: s };
  if (on && !s.manned) return { ok: false, reason: 'Nobody defends it: it is ours as soon as our troops have secured it' };
  stance(pid, s.by, !on);
  patch(pid, { assault: on || undefined });
  return { ok: true };
}

/** Let civilians out of the ring, or close it to them again: fewer die, our name suffers less, and the food inside lasts longer. */
export function offerCorridor(pid: number, on = true, us?: string): Answer {
  const s = besieged(pid, 'by', us);
  if (typeof s === 'string') return { ok: false, reason: s };
  patch(pid, { corridor: on || undefined });
  return { ok: true };
}

/** Give the city up: its garrison lays down its arms at the end of the day and nobody else dies in it. */
export function surrenderCity(pid: number): Answer {
  const s = besieged(pid, 'holder');
  if (typeof s === 'string') return { ok: false, reason: s };
  patch(pid, { yields: true });
  return { ok: true };
}

/** The garrison fights its way out to the nearest ground of ours, at a quarter of its strength, and leaves the city. */
export function breakOut(pid: number, us?: string): Answer {
  const s = besieged(pid, 'holder', us);
  if (typeof s === 'string') return { ok: false, reason: s };
  if (!s.manned) return { ok: false, reason: 'We have no brigade inside' };
  if (s.road) return { ok: false, reason: 'A road out is open: it can march' };
  if (wayOut(pid, s.holder, useUnitStore.getState().units) === null) return { ok: false, reason: 'No ground of ours is near enough to reach' };
  patch(pid, { breakout: true });
  return { ok: true };
}

/** A siege in words, for its card: how long, the food, what it has cost, what is being done. */
export function siegeWords(pid: number): string[] {
  const s = all()[pid];
  if (!s) return [];
  return [
    `${s.city}, held by ${nationName(s.holder)}, is surrounded by ${nationName(s.by)}: ${turnWord(Math.max(1, (now() - s.since) / DAY))} so far.`,
    s.road ? 'A road into it is open.' : foodWords(s, s.sea),
    s.manned ? 'A garrison holds it.' : 'No army defends it.',
    ...(s.dead >= 100 ? [`About ${(Math.round(s.dead / 100) * 100).toLocaleString('en-US')} civilians have died.`] : []),
    ...(s.corridor ? ['Civilians are being let out.'] : []),
    ...(s.assault ? ['It is being stormed.'] : []),
  ];
}
