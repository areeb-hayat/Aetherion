/** The figures behind some views of the map (config/overlays) that nobody else keeps: of any province in the world, and of its zones. It reads and changes nothing. */
import { BUILDING_BY_CODE } from '@/config/buildings';
import { DEV_BY_CODE } from '@/config/developments';
import { STOCK_IDS, type StockId } from '@/config/stockpiles';
import { WORKS } from '@/config/armsDictionary';
import { nationLedger } from '@/sim/nationLedger';
import { roadTier } from '@/sim/movement';
import { zonesOf } from '@/sim/zones';
import { givers, groundOf, worksGives } from '@/sim/stockpiles';
import { outputByZone } from '@/store/census';
import { baseState } from '@/store/baseHealth';
import { baseZones } from '@/store/baseZones';
import { buildingUpkeepOf, healthOf, useBuildingStore, type Site } from '@/store/buildings';
import { depositsOf } from '@/store/deposits';
import { playerActor } from '@/store/diplomacyStore';
import { weSee } from '@/store/sight';
import { useSimStore } from '@/store/simStore';
import { sourcesOf } from '@/store/sources';
import { basePrice } from '@/store/stockTrade';
import { outputOfProvince } from '@/store/townLife';
import { builtRoads, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

const now = () => useSimStore.getState().gameHours, owner = (pid: number): string => useWorldStore.getState().provinces.get(pid)?.nationId ?? '';
const sites = (pid: number): Site[] => (useBuildingStore.getState().sites[pid] ?? []).filter((s) => s.doneAt <= now());
/** Kept until the turn, a border or a building changes. */
function kept<T>(make: (key: string) => T): (key: string) => T { let was: unknown[] = []; const had = new Map<string, T>(); return (k) => { const s = [Math.floor(now() / 24), useWorldStore.getState().sovereigntyRev, useBuildingStore.getState().sites]; if (s.some((x, i) => x !== was[i])) { was = s; had.clear(); } let v = had.get(k); if (v === undefined) had.set(k, (v = make(k))); return v; }; }
const add = (m: Map<number, number>, z: number | undefined, n: number): void => { if (z !== undefined && n) m.set(z, (m.get(z) ?? 0) + n); };

/* ---- goods ---- */
const goods = kept((k) => { const [id, n] = k.split('|') as [StockId, string]; return new Map(sourcesOf(id, n).map((s) => [s.pid, s.amount])); });
export const goodAt = (id: StockId, pid: number): number | null => goods(`${id}|${owner(pid)}`).get(pid) ?? null;
/** Shared among the zones it comes from: worked ground gives the most, open ground a little, a plant all of its own. */
export function goodByZone(id: StockId, pid: number): Map<number, number> {
  const all = goodAt(id, pid), w = new Map<number, number>(); if (!all) return w;
  const from = givers(id), on = new Set(sites(pid).map((s) => s.zone)), maker = id === 'AMMO' ? 'MIL-06' : id in WORKS ? WORKS[id as keyof typeof WORKS].code : null;
  for (const d of depositsOf(pid)) if (from.includes(d.res)) add(w, d.zone, on.has(d.zone) ? 4 : 1);
  if (maker) for (const s of sites(pid)) if (s.code === maker) add(w, s.zone, 4);
  const sum = [...w.values()].reduce((a, b) => a + b, 0); for (const [z, n] of w) w.set(z, (n * all) / sum); return w;
}

/* ---- worth ---- */
/** What comes out of its ground in a year, at the prices of a calm market. */
function groundWorth(pid: number): { all: number; zones: Map<number, number> } {
  const zones = new Map<number, number>(), d = depositsOf(pid); let flat = 0; STOCK_IDS.forEach((id, k) => { flat += groundOf(pid, k) * 52 * basePrice(id); });
  for (const x of d) add(zones, x.zone, flat / d.length); let all = d.length ? 0 : flat;
  for (const s of sites(pid)) { const x = BUILDING_BY_CODE.get(s.code)?.group === 'Resources' ? d.find((y) => y.zone === s.zone) : undefined; if (x) add(zones, s.zone, worksGives(pid, x.res).reduce((n, [id, v]) => n + v * 52 * basePrice(id), 0) / d.filter((y) => y.res === x.res).length); }
  for (const n of zones.values()) all += n; return { all, zones };
}
const works = (pid: number): number => sites(pid).reduce((n, s) => n + s.cost * healthOf(s.id), 0);
export const worthAt = (pid: number): number => outputOfProvince(pid) + groundWorth(pid).all + works(pid);
export function worthByZone(pid: number): Map<number, number> { const m = new Map(outputByZone(pid)); for (const [z, n] of groundWorth(pid).zones) add(m, z, n); for (const s of sites(pid)) add(m, s.zone, s.cost * healthOf(s.id)); return m; }

/* ---- what is left of it for the state ---- */
const taxed = kept((n) => { const l = nationLedger(n); return l && l.gdp > 0 ? l.revenue.total / l.gdp : 0; });
const keep = (s: Site): number => buildingUpkeepOf(s.code, s.pid) / 52;
export const leavesAt = (pid: number): number => (outputOfProvince(pid) / 52) * taxed(owner(pid)) - sites(pid).reduce((n, s) => n + keep(s), 0);
export function leavesByZone(pid: number): Map<number, number> { const t = taxed(owner(pid)), m = new Map([...outputByZone(pid)].map(([z, n]) => [z, (n / 52) * t])); for (const s of sites(pid)) add(m, s.zone, -keep(s)); return m; }

/* ---- jobs ---- */
/** In all that stands there and works, the oldest works too. */
export function jobsByZone(pid: number): Map<number, number> { const m = new Map<number, number>(); for (const s of sites(pid)) if (healthOf(s.id) >= 0.5) add(m, s.zone, DEV_BY_CODE.get(s.code)?.jobs ?? 0); return m; }
export const jobsAt = (pid: number): number => [...jobsByZone(pid).values()].reduce((a, b) => a + b, 0);

/* ---- health ---- */
/** The mean of what stands there, in percent; nothing where nothing stands. */
export function healthAt(pid: number): number | null { const z = healthByZone(pid); return z.size ? [...z.values()].reduce((a, b) => a + b, 0) / z.size : null; }
export function healthByZone(pid: number): Map<number, number> {
  const by = new Map<number, number[]>(), put = (z: number | undefined, h: number) => { if (z !== undefined) (by.get(z) ?? by.set(z, []).get(z)!).push(h * 100); };
  for (const s of sites(pid)) put(s.zone, healthOf(s.id));
  if (based().has(pid)) for (const b of baseZones(pid)) put(b.zone, baseState(pid, b.kind).health);
  return new Map([...by].map(([z, l]) => [z, l.reduce((a, b) => a + b, 0) / l.length]));
}
let bases: { of: unknown; at: Set<number> } = { of: null, at: new Set() };
const based = (): Set<number> => { const { installations } = useUnitStore.getState(); if (bases.of !== installations) bases = { of: installations, at: new Set(installations.map((i) => i.province)) }; return bases.at; };

/* ---- units ---- */
let armies: { of: unknown; at: Map<number, Map<number, number>> } = { of: null, at: new Map() };
function unitsNow(): Map<number, Map<number, number>> {
  const { units } = useUnitStore.getState(); if (armies.of === units) return armies.at;
  const me = playerActor() ?? '', at = new Map<number, Map<number, number>>();
  for (const u of units) if (u.strength > 0 && (u.nation === me || weSee(u, me))) add(at.get(u.location) ?? at.set(u.location, new Map()).get(u.location)!, u.zone ?? -1, 1);
  armies = { of: units, at }; return at;
}
export const unitsAt = (pid: number): number | null => { const m = unitsNow().get(pid); return m ? [...m.values()].reduce((a, b) => a + b, 0) : null; };
/** Squadrons and ships in harbour stand where their base is. */
export function unitsByZone(pid: number): Map<number, number> { const m = new Map(unitsNow().get(pid) ?? []), loose = m.get(-1) ?? 0; m.delete(-1); if (loose) add(m, baseZones(pid)[0]?.zone ?? zonesOf(pid)[0]?.id, loose); return m; }

/* ---- roads ---- */
const WAYS: readonly [string, string][] = [['No roads', '#d9d2bd'], ['Tracks', '#cfbf97'], ['Plain roads', '#c0a266'], ['Good roads', '#9c7c46'], ['Highways', '#6d5a49'], ['Highways and fast rail', '#38312f']];
export const roadAt = (pid: number): { name: string; color: string } => { const [name, color] = WAYS[Math.max(0, Math.min(5, Math.round(roadTier(pid, builtRoads(owner(pid))))))]; return { name, color }; };
