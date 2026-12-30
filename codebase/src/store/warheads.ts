/** NUCLEAR WEAPONS AS THINGS (docs/SPEC_DOMINATION.md 6A): weapon fuel from the enrichment plants, warheads by order from the warhead plants, and where each one is: in store, in a silo, on a submarine or on a bomber.
 *  Every country has its own here, the player's and the others' by the same rules. Who may fire and what the world does is store/nuclearStore. Persisted ('aetherion-warheads'). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ENRICH, CARRY, KINDS, START_ARSENAL, TECH_OF, WARHEAD_PLANT, WARHEADS, type StrikeKind } from '@/config/nuclear';
import { SILO } from '@/config/armsDictionary';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import type { Bag } from '@/config/stockpiles';
import { deferredStorage } from '@/lib/deferredStorage';
import { poweredShare } from '@/sim/powerChannel';
import { stoppedBySiege } from '@/sim/siegeChannel';
import { zoneById, type Zone } from '@/sim/zones';
import { atomIn, launcherById, loadSilo } from '@/store/silos';
import { kmApart as apart, missileOf } from '@/sim/reach';
import { isActive, unitName, type Unit } from '@/sim/units';
import { atomBill, type Due } from '@/sim/worksChannel';
import { invalidateForces } from '@/sim/military';
import { publishArsenal, stood } from '@/sim/nuclearChannel';
import { sitesCoded, useBuildingStore, type Site } from '@/store/buildings';

import { asRun } from '@/store/plants';
import { playerActor } from '@/store/diplomacyStore';
import { knows } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { placeOf, planStrike, zoneReach } from '@/store/zoneStrike';

export type Pile = Partial<Record<StrikeKind, number>>;
export interface Load { kind: StrikeKind; n: number; of: string }
export interface PlantOrder { kind: StrikeKind; /** null: without end. */ n: number | null; /** Of the one in hand, 0 to 1. */ part: number }
interface State {
  /** Kilograms of weapon fuel. */
  fuel: Record<string, number>;
  store: Record<string, Pile>;
  /** By silo or unit. */
  loaded: Record<string, Load>;
  orders: Record<string, PlantOrder>;
  /** Enrichment plants told to rest. */
  rests: Record<string, true>;
  /** Who ran each plant last week: a plant that changes hands gives what lies there. */
  held: Record<string, string>;
  /** "If we are hit, launch everything." */
  standing: Record<string, boolean>;
  /** An ally's bombs on our land: only the ally can release them. */
  guests: Record<string, { from: string; n: number; since: number; kind: StrikeKind }>;
  rev: number;
}
const start = (): Omit<State, 'rev'> => ({ fuel: Object.fromEntries(Object.entries(START_ARSENAL).map(([n, k]) => [n, 20 + 2 * KINDS.reduce((a, x) => a + k[x], 0)])), store: Object.fromEntries(Object.entries(START_ARSENAL).map(([n, k]) => [n, { ...k }])), loaded: {}, orders: {}, rests: {}, held: {}, standing: Object.fromEntries(Object.keys(START_ARSENAL).map((n) => [n, true])), guests: {} });
export const useWarheads = create<State>()(persist(() => ({ ...start(), rev: 0 }), { name: 'aetherion-warheads', version: 1, storage: deferredStorage<State>(), onRehydrateStorage: () => () => queueMicrotask(tellForces) }));
const S = () => useWarheads.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor() ?? '';
/** Every change goes through here: the forces, the fear of others and the header read the count. */
function put(next: Partial<State>): void { useWarheads.setState((s) => ({ ...next, rev: s.rev + 1 })); tellForces(); }
export function resetWarheads(): void { put(start()); }

/* ---- counting ------------------------------------------------------------------------------------------------------------- */

const unitsById = (): Map<string, Unit> => { const { units } = useUnitStore.getState(); if (seen?.units !== units) seen = { units, by: new Map(units.map((u) => [u.id, u])) }; return seen.by; };
let seen: { units: unknown; by: Map<string, Unit> } | null = null;
const siloSites = (nation?: string): Site[] => sitesCoded(SILO.code).filter((s) => nation === undefined || s.nation === nation);
const siloId = (s: Site) => `silo:${s.id}`;
/** Is what carries it still there, and still theirs? */
function stands(id: string, of: string): boolean {
  if (id.startsWith('silo:')) return siloSites(of).some((s) => siloId(s) === id);
  const u = unitsById().get(id); return !!u && u.nation === of && u.strength > 0;
}
export const inStore = (nation: string): Pile => S().store[nation] ?? {};
export const loadedOf = (nation: string): [string, Load][] => Object.entries(S().loaded).filter(([, l]) => l.of === nation && l.n > 0);
export const loadedCount = (nation: string): number => loadedOf(nation).reduce((n, [, l]) => n + l.n, 0);
/** How many of each kind a country has, in store and loaded. */
export function arsenalOf(nation: string): Record<StrikeKind, number> {
  const out: Record<StrikeKind, number> = { TACTICAL: 0, ATOMIC: 0, HYDROGEN: 0 };
  for (const k of KINDS) out[k] += inStore(nation)[k] ?? 0;
  for (const [, l] of loadedOf(nation)) out[l.kind] += l.n;
  return out;
}
export const warheadsOf = (nation: string): number => { const a = arsenalOf(nation); return KINDS.reduce((n, k) => n + a[k], 0); };
export const fuelOf = (nation: string): number => S().fuel[nation] ?? 0;
export function tellForces(): void {
  const all = new Set([...Object.keys(S().store), ...Object.values(S().loaded).map((l) => l.of)]);
  publishArsenal(new Map([...all].map((n) => [n, warheadsOf(n)])), new Map(Object.entries(S().guests).map(([n, g]) => [n, g.n])));
  invalidateForces();
}
export function addWarheads(nation: string, kind: StrikeKind, n: number): void { if (n) put({ store: { ...S().store, [nation]: { ...inStore(nation), [kind]: Math.max(0, (inStore(nation)[kind] ?? 0) + n) } } }); }
export const addFuel = (nation: string, kg: number): void => { if (kg) put({ fuel: { ...S().fuel, [nation]: Math.max(0, fuelOf(nation) + kg) } }); };
/** The kinds a country knows how to make. */
export const kindsOf = (nation: string): StrikeKind[] => KINDS.filter((k) => knows(nation, TECH_OF[k]));

/* ---- the plants ----------------------------------------------------------------------------------------------------------- */

const works = (s: Site): boolean => now() >= s.doneAt && !useBuildingStore.getState().hurt[s.id] && !stoppedBySiege(s.pid, s.zone);
const sitesOf = (nation: string, code: string, going = false): Site[] => sitesCoded(code).map(asRun).filter((s) => s.nation === nation && (going || works(s)));
export const enrichers = (nation: string, going = false): Site[] => sitesOf(nation, ENRICH.code, going);
export const warheadPlants = (nation: string, going = false): Site[] => sitesOf(nation, WARHEAD_PLANT, going);
export const orderOf = (site: string): PlantOrder | undefined => S().orders[site];
export const resting = (site: string): boolean => !!S().rests[site];
export const setResting = (site: string, on: boolean): void => { const rests = { ...S().rests }; if (on) rests[site] = true; else delete rests[site]; put({ rests }); };
/** Tell a plant what to make; what it was at is lost only if it is another kind. */
export function orderWarheads(site: string, kind: StrikeKind | null, n: number | null = 1, nation = me()): { ok: boolean; reason?: string } {
  const at = warheadPlants(nation).find((s) => s.id === site); if (!at) return { ok: false, reason: 'No working warhead plant of ours' };
  const orders = { ...S().orders }, had = orders[site];
  if (kind === null) { if (had) orders[site] = { ...had, n: 0 }; put({ orders }); return { ok: true }; }
  if (!knows(nation, TECH_OF[kind])) return { ok: false, reason: 'We do not know how to build it' };
  orders[site] = { kind, n, part: had?.kind === kind ? had.part : 0 }; put({ orders }); return { ok: true };
}
/** What a plant waits for, in plain words, or null. */
export function plantWaits(s: Site): string | null {
  const o = orderOf(s.id); if (s.code !== WARHEAD_PLANT || !o || o.n === 0) return null;
  return fuelOf(s.nation) < WARHEADS[o.kind].fuel / WARHEADS[o.kind].turns ? 'It waits for weapon fuel' : null;
}
const PRE = 'atom:', share = (bag: Bag, k: number): Bag => Object.fromEntries(Object.entries(bag).map(([id, v]) => [id, v! * k]));
/** The bills of the coming turn; '' for everybody's. */
atomBill.next = (nation) => {
  const out: Due[] = [];
  for (const s of sitesCoded(ENRICH.code).map(asRun)) {
    if ((nation && s.nation !== nation) || !works(s) || resting(s.id) || fuelOf(s.nation) >= ENRICH.full || !knows(s.nation, 'enrichment')) continue;
    const k = poweredShare(s.nation, ENRICH.code); if (k <= 0) continue;
    out.push({ id: PRE + s.id, nation: s.nation, since: s.doneAt, money: ENRICH.cost * k, bag: { URANIUM: ENRICH.uranium * k }, cause: 'nuclear', paid: () => addFuel(s.nation, ENRICH.fuel * k) });
  }
  for (const s of sitesCoded(WARHEAD_PLANT).map(asRun)) {
    const o = orderOf(s.id); if ((nation && s.nation !== nation) || !o || o.n === 0 || !works(s)) continue;
    const w = WARHEADS[o.kind], k = 1 / w.turns; if (fuelOf(s.nation) < w.fuel * k) continue;
    out.push({ id: PRE + s.id, nation: s.nation, since: s.doneAt, money: w.cost * k, bag: share(w.needs, k), cause: 'nuclear', paid: () => {
      const at = orderOf(s.id)!, part = at.part + k, done = part >= 1 - 1e-6;
      put({ fuel: { ...S().fuel, [s.nation]: Math.max(0, fuelOf(s.nation) - w.fuel * k) }, orders: { ...S().orders, [s.id]: { kind: at.kind, part: done ? 0 : part, n: done && at.n !== null ? at.n - 1 : at.n } } });
      if (done) { addWarheads(s.nation, at.kind, 1); made.told(s.nation, at.kind, s); }
    } });
  }
  return out;
};
/** Told when one is ready (store/nuclearStore). */
export const made: { told: (nation: string, kind: StrikeKind, at: Site) => void } = { told: () => {} };
const siteOf = (id: string): Site | undefined => [...sitesCoded(ENRICH.code), ...sitesCoded(WARHEAD_PLANT)].find((s) => PRE + s.id === id);
atomBill.pid = (id) => siteOf(id)?.pid;
atomBill.name = (id) => { const s = siteOf(id), at = s ? ` in ${useWorldStore.getState().provinces.get(s.pid)?.name ?? ''}` : ''; return s?.code === ENRICH.code ? `The enrichment plant${at}` : `The warhead plant${at}`; };

/* ---- what carries them ---------------------------------------------------------------------------------------------------- */

export type CarrierKind = 'silo' | 'sub' | 'bomber';
export interface Carrier { id: string; what: CarrierKind; name: string; type: UnitType; model?: string; pid: number; zone?: number; room: number; load?: Load; /** Can it be fired or loaded today? */ ready: boolean; unit?: Unit }
const kindOf = (u: Unit): CarrierKind | null => (u.type === 'BOMBER' ? 'bomber' : u.type === 'SUBMARINE' && u.model === 'SUB-02' ? 'sub' : null);
/** Everything of a country that can carry a warhead: silos, missile submarines, bombers. Never a jet, never a battery. */
export function carriersOf(nation: string): Carrier[] {
  const out: Carrier[] = [], { loaded } = S();
  for (const s of siloSites(nation)) out.push({ id: siloId(s), what: 'silo', name: 'Missile silo', type: 'BALLISTIC', pid: s.pid, zone: s.zone, room: CARRY.silo, load: loaded[siloId(s)], ready: works(s) });
  for (const u of useUnitStore.getState().units) {
    if (u.nation !== nation || u.strength <= 0) continue;
    const what = kindOf(u); if (what) out.push({ id: u.id, what, name: unitName(u), type: u.type, model: u.model, pid: u.location, zone: u.zone, room: CARRY[what], load: loaded[u.id], ready: isActive(u), unit: u });
  }
  return out;
}
export const carrierById = (nation: string, id: string): Carrier | undefined => carriersOf(nation).find((c) => c.id === id);
/** Put warheads of one kind on it, by hand; what was there of another kind goes back into store. */
export function load(nation: string, id: string, kind: StrikeKind, n?: number): { ok: boolean; reason?: string } {
  const c = carrierById(nation, id); if (!c) return { ok: false, reason: 'It is gone' };
  if (!c.ready) return { ok: false, reason: 'It is out of action' };
  const had = c.load && c.load.of === nation ? c.load : undefined, store = { ...inStore(nation) }; if (had) store[had.kind] = (store[had.kind] ?? 0) + had.n;
  const want = Math.min(c.room, n ?? c.room), got = Math.min(want, Math.floor(store[kind] ?? 0)); if (got < 1) return { ok: false, reason: 'None of these in store' };
  store[kind] = (store[kind] ?? 0) - got;
  if (c.what === 'silo') { const u = launcherById(id); if (u?.loaded) loadSilo(id, missileOf(u), 0); }
  put({ store: { ...S().store, [nation]: store }, loaded: { ...S().loaded, [id]: { kind, n: got, of: nation } } });
  return { ok: true };
}
export function unload(nation: string, id: string): void {
  const l = S().loaded[id]; if (!l || l.of !== nation) return;
  const loaded = { ...S().loaded }; delete loaded[id];
  put({ loaded, store: { ...S().store, [nation]: { ...inStore(nation), [l.kind]: (inStore(nation)[l.kind] ?? 0) + l.n } } });
}
atomIn.has = (id) => !!S().loaded[id];
/** One is fired or dropped. */
export function spend(id: string): void { const l = S().loaded[id]; if (!l) return; const loaded = { ...S().loaded }; if (l.n > 1) loaded[id] = { ...l, n: l.n - 1 }; else delete loaded[id]; put({ loaded }); }
/** Fill whatever is empty: a government's own staff, and the button "Load all". The largest go where nobody can stop them. */
export function loadAll(nation: string): number {
  let n = 0;
  for (const c of carriersOf(nation).filter((x) => !x.load && x.ready).sort((a, b) => ORDER.indexOf(a.what) - ORDER.indexOf(b.what) || (a.id < b.id ? -1 : 1))) {
    const have = inStore(nation), kind = ([...KINDS].reverse()).find((k) => k !== 'TACTICAL' && (have[k] ?? 0) >= 1) ?? KINDS.find((k) => (have[k] ?? 0) >= 1); if (!kind) break;
    if (load(nation, c.id, kind).ok) n++;
  }
  return n;
}
const ORDER: CarrierKind[] = ['sub', 'silo', 'bomber'];

/** How far it carries one, in kilometres. */
export function carryKm(nation: string, c: Carrier): number { if (c.what === 'bomber') return c.unit ? zoneReach(c.unit).km : 0; let km = 0; for (const [tech, k] of CARRY.km) if (!tech || knows(nation, tech)) km = k; return km; }
export function carries(nation: string, c: Carrier, zone: Zone): boolean {
  if (c.what === 'bomber') return !!c.unit && zoneReach(c.unit).has(zone);
  const at = c.unit ? placeOf(c.unit) : c.zone === undefined ? undefined : zoneById(c.zone)?.c ?? useWorldStore.getState().provinces.get(c.pid)?.centroid;
  return !!at && apart(at, zone.c) <= carryKm(nation, c);
}
/** The chance that it arrives: a missile always does; a bomber is an aircraft, and what stands in its way takes its chance. */
export function arrives(c: Carrier, zone: Zone): { chance: number; sites: number; fighters: number } {
  if (c.what !== 'bomber' || !c.unit) return { chance: 1, sites: 0, fighters: 0 };
  const p = planStrike([c.id], zone.id); return p.zone && p.strikers.length ? { chance: Math.max(0.1, p.through), sites: p.sites, fighters: p.fighters } : { chance: 0.7, sites: 0, fighters: 0 };
}
/** Whatever of ours is loaded with this kind and gets there, the surest first. */
export const shooters = (nation: string, kind: StrikeKind | null, zone: Zone): Carrier[] => carriersOf(nation).filter((c) => c.load && c.load.of === nation && c.ready && (kind === null || c.load.kind === kind) && carries(nation, c, zone)).sort((a, b) => ORDER.indexOf(a.what) - ORDER.indexOf(b.what) || (a.id < b.id ? -1 : 1));

/* ---- once a turn ---------------------------------------------------------------------------------------------------------- */

/** What is lost with its carrier, and what falls into other hands with a plant. */
export function warheadsWeek(taken: (from: string, to: string, what: { fuel: number; pile: Pile; pid: number }) => void): void {
  const s = S(), loaded = { ...s.loaded }; let changed = false;
  for (const [id, l] of Object.entries(loaded)) if (!stands(id, l.of)) {
    delete loaded[id]; changed = true;
    // a silo that was taken with its missile in it belongs to whoever holds the ground
    if (id.startsWith('silo:')) { const site = siloSites().find((x) => siloId(x) === id); if (site && site.nation !== l.of) { taken(l.of, site.nation, { fuel: 0, pile: { [l.kind]: l.n }, pid: site.pid }); } }
  }
  if (changed) put({ loaded });
  const held: Record<string, string> = {};
  for (const x of [...sitesCoded(ENRICH.code), ...sitesCoded(WARHEAD_PLANT)].map(asRun)) {
    held[x.id] = x.nation; const was = s.held[x.id]; if (!was || was === x.nation) continue;
    const many = Object.values(s.held).filter((n) => n === was).length, part = 1 / Math.max(1, many);
    if (x.code === ENRICH.code) { const kg = Math.round(fuelOf(was) * part); if (kg) { addFuel(was, -kg); addFuel(x.nation, kg); taken(was, x.nation, { fuel: kg, pile: {}, pid: x.pid }); } }
    else { const pile: Pile = {}; for (const k of KINDS) { const n = Math.floor((inStore(was)[k] ?? 0) * part); if (n) { pile[k] = n; addWarheads(was, k, -n); } } if (Object.keys(pile).length) taken(was, x.nation, { fuel: 0, pile, pid: x.pid }); }
  }
  useWarheads.setState({ held });
}
export const typeLabel = (c: Carrier): string => (c.what === 'silo' ? 'Missile silo' : c.what === 'sub' ? 'Missile submarine' : UNIT_TYPES[c.type].label);
queueMicrotask(tellForces);
stood.then = () => { if (now() < 168 && me() in S().standing) put({ standing: { ...S().standing, [me()]: false } }); /* we are asked */ if (now() < 168) for (const n of Object.keys(START_ARSENAL)) if (!loadedOf(n).length) loadAll(n); };
