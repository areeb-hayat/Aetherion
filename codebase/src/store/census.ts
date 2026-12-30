/**
 * WHO LIVES WHERE (docs/SPEC_DOMINATION.md 14B). A province's people (store/provinceLife) live on its zones: most in the town, the rest where the real towns and villages are. Here is also kept who
 * is gone: the dead and those who left, by the zone they lived on, less those who came. Everything that kills goes through `die`, everything that moves people through `move`; so a zone, its province
 * and its country always say the same, and nobody dies twice.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { PEOPLE as P } from '@/config/census';
import { census } from '@/sim/censusChannel';
import { homesOn, watersRev } from '@/sim/dams';
import { cityPeople, isLake, isTown, townPeople, zoneById, zonesOf, type Zone } from '@/sim/zones';
import { useBuildingStore } from '@/store/buildings';
import { grossOf } from '@/store/provinceLife';
import { outputOfProvince } from '@/store/townLife';
import { provincesOf, useWorldStore } from '@/store/worldStore';


export type Cause = 'war' | 'fallen' | 'siege' | 'pillage' | 'flood' | 'nuclear' | 'massacre' | 'terror' | 'disaster' | 'homeless';
interface State {
  /** People fewer on a zone than would live there (below nought: more). */
  gone: Record<number, number>;
  /** The dead of each country by what killed them, `country|cause`. */
  dead: Record<string, number>;
  /** The dead of each province, whatever killed them. */
  deadIn: Record<number, number>;
  rev: number;
}
const fresh = (): State => ({ gone: {}, dead: {}, deadIn: {}, rev: 0 });
export const useCensus = create<State>()(persist(fresh, { name: 'aetherion-census', version: 1, storage: deferredStorage<State>() }));
export const resetCensus = (): void => { useCensus.setState(fresh(), true); shares.clear(); };

/* ---- the shares ----------------------------------------------------------------------------------------------------------------- */

const shares = new Map<number, { sites: unknown; waters: number; of: Map<number, number> }>();
const wasTown = (z: Zone) => z.g.includes('urban');
/** The share of a province's people each of its zones holds, before anybody died or left. They add up to one. */
export function sharesOf(pid: number): ReadonlyMap<number, number> {
  const sites = useBuildingStore.getState().sites[pid], had = shares.get(pid); if (had && had.sites === sites && had.waters === watersRev()) return had.of;
  const zs = zonesOf(pid), dry = zs.filter((z) => !isLake(z)), towns = dry.filter(wasTown), land = dry.filter((z) => !wasTown(z)), of = new Map<number, number>(zs.map((z) => [z.id, 0])), used = new Set((sites ?? []).filter((s) => !s.seed).map((s) => s.zone));
  const spread = (l: Zone[], sum: number, w: (z: Zone) => number) => { const t = l.reduce((n, z) => n + w(z), 0); for (const z of l) of.set(z.id, t > 0 ? (sum * w(z)) / t : sum / l.length); };
  if (dry.length) {
    const pop = useWorldStore.getState().provinces.get(pid)?.data.population ?? 0, inTowns = towns.reduce((n, z) => n + Math.max(cityPeople(z), townPeople(z.id)), 0);
    const town = !land.length ? 1 : !towns.length ? 0 : Math.min(1 - P.land, Math.max(P.town, pop > 0 ? inTowns / pop : 0));
    spread(towns, town, (z) => Math.max(1000, cityPeople(z), townPeople(z.id)));
    // half of the others live where the known towns are, half spread over the ground by how well it feeds them
    const known = land.reduce((n, z) => n + townPeople(z.id), 0), ground = (z: Zone) => z.a * (P.ground[z.t] ?? 1) * (used.has(z.id) || homesOn(z.id) ? P.pull : 1), all = land.reduce((n, z) => n + ground(z), 0) || 1;
    spread(land, 1 - town, (z) => (known > 0 ? 0.5 * (townPeople(z.id) / known) : 0) + ground(z) / all);
  }
  shares.set(pid, { sites, waters: watersRev(), of }); return of;
}

/* ---- who lives there -------------------------------------------------------------------------------------------------------------- */

const left = (gross: number, share: number, gone: number | undefined) => Math.max(0, gross * share - (gone ?? 0));
/** The people of every zone of a province today. */
export function peopleByZone(pid: number): Map<number, number> {
  const g = grossOf(pid), { gone } = useCensus.getState(), out = new Map<number, number>(); let sum = 0; for (const [z, s] of sharesOf(pid)) { const n = left(g, s, gone[z]); out.set(z, n); sum += n; }
  // a province that shrank after a zone was emptied: the zones still add up to it
  const all = Math.max(0, g - census.lostIn(pid)); if (sum > 0 && Math.abs(sum - all) > 0.5) for (const [z, n] of out) out.set(z, (n * all) / sum);
  return out;
}
export const zonePeople = (zone: number): number => { const z = zoneById(zone); return z ? peopleByZone(z.p).get(zone) ?? 0 : 0; };
/** What each zone of a province makes a year: its people, better paid in town, and the works on it. The zones add up to the province. */
export function outputByZone(pid: number): Map<number, number> {
  const all = outputOfProvince(pid), w = new Map<number, number>(); let t = 0; const people = peopleByZone(pid), n = [...people.values()].reduce((a, b) => a + b, 0) || 1;
  const works = new Map<number, number>(); for (const s of useBuildingStore.getState().sites[pid] ?? []) if (s.zone !== undefined) works.set(s.zone, (works.get(s.zone) ?? 0) + s.cost * P.works);
  for (const [z, k] of people) { const v = ((isTown(zoneById(z)!) ? P.townWork : 1) * k * all) / n + (works.get(z) ?? 0); w.set(z, v); t += v; }
  for (const [z, v] of w) w.set(z, t > 0 ? (v * all) / t : 0);
  return w;
}

/* ---- those who are gone ------------------------------------------------------------------------------------------------------------- */

/** The table is large and changes thousands of times a turn. It is written in place for as long as nobody keeps an old copy: undo says so before it remembers (`holdCensus`), and the next change then makes a new one. */
let own: unknown = null, ownDead: unknown = null;
export const holdCensus = (): void => { own = ownDead = null; };
function change(list: Iterable<readonly [number, number]>): void {
  touched(); const was = useCensus.getState().gone, gone = was === own ? was : { ...was }, w = useWorldStore.getState();
  for (const [z, by] of list) {
    const pid = zoneById(z)?.p; if (pid === undefined) { gone[z] = (gone[z] ?? 0) + by; continue; }
    if (!(z in gone)) (index!.by.get(pid) ?? index!.by.set(pid, []).get(pid)!).push(z);
    gone[z] = (gone[z] ?? 0) + by; index!.lost.set(pid, (index!.lost.get(pid) ?? 0) + by); if (sums) { const n = w.provinces.get(pid)?.nationId; if (n) sums.by.set(n, (sums.by.get(n) ?? 0) + by); }
  }
  own = gone; index!.gone = gone; if (sums) sums.gone = gone; useCensus.setState((s) => ({ gone, rev: s.rev + 1 }));
}
let index: { gone: unknown; by: Map<number, number[]>; /** What each province misses, all its zones together. */ lost: Map<number, number> } | null = null;
let sums: { gone: unknown; owners: number; by: Map<string, number> } | null = null;
const touched = (): Map<number, number[]> => {
  const { gone } = useCensus.getState(); if (index?.gone === gone) return index.by; sums = null; const lost = new Map<number, number>();
  const by = new Map<number, number[]>(); for (const k of Object.keys(gone)) { const p = zoneById(Number(k))?.p; if (p !== undefined) { (by.get(p) ?? by.set(p, []).get(p)!).push(Number(k)); lost.set(p, (lost.get(p) ?? 0) + gone[Number(k)]); } } index = { gone, by, lost }; return by;
};
// (asks nobody how many there would be: that sum asks this one)
census.lostIn = (pid) => { touched(); return index!.lost.get(pid) ?? 0; };
census.lostOf = (nation) => {
  touched(); const { gone } = useCensus.getState(), w = useWorldStore.getState(); let s = sums;
  if (!s || s.gone !== gone || s.owners !== w.sovereigntyRev) { const by = new Map<string, number>(); for (const pid of touched().keys()) { const n = w.provinces.get(pid)?.nationId; if (n) by.set(n, (by.get(n) ?? 0) + census.lostIn(pid)); } sums = s = { gone, owners: w.sovereigntyRev, by }; }
  return s.by.get(nation) ?? 0;
};
census.places = () => touched().keys();
census.rev = () => useCensus.getState().rev;

/** `n` fewer on these zones of a province, by how many live on each (or on one). Says how many it really were: nobody dies who does not live there. */
function take(pid: number, n: number, zone?: number): number {
  const here = peopleByZone(pid), on = zone !== undefined && here.has(zone) ? new Map([[zone, here.get(zone)!]]) : here, all = [...on.values()].reduce((a, b) => a + b, 0), real = Math.round(Math.min(n, all)); if (!(real > 0)) return 0;
  change([...on].filter(([, k]) => k > 0).map(([z, k]) => [z, (real * k) / all] as const));
  return real;
}
/** People of a province die, of one zone if it is known. Says how many. */
export function die(pid: number, n: number, cause: Cause, zone?: number): number {
  const real = take(pid, n, zone), owner = useWorldStore.getState().provinces.get(pid)?.nationId; if (!real) return 0;
  if (owner) { const s = useCensus.getState(), kept = s.deadIn === ownDead, deadIn = kept ? s.deadIn : { ...s.deadIn }, dead = kept ? s.dead : { ...s.dead }, k = `${owner}|${cause}`; deadIn[pid] = (deadIn[pid] ?? 0) + real; dead[k] = (dead[k] ?? 0) + real; ownDead = deadIn; useCensus.setState((x) => ({ deadIn, dead, rev: x.rev + 1 })); }
  return real;
}
/** People move from one place to another. Says how many. */
export function move(from: number, to: number, n: number, zoneFrom?: number, zoneTo?: number): number {
  const real = take(from, n, zoneFrom), into = zoneTo !== undefined ? new Map([[zoneTo, 1]]) : sharesOf(to); if (!real) return 0;
  change([...into].filter(([, k]) => k > 0).map(([z, k]) => [z, -real * k] as const));
  return real;
}
/** Soldiers of a country who fell: they are missed where they came from, in a dozen of its places at a time. */
export function fallen(nation: string, n: number, seed: number): void {
  const l = provincesOf(nation), k = Math.min(12, l.length); if (!k || !(n >= 1)) return;
  let rest = Math.round(n); for (let i = 0; i < k && rest > 0; i++) { const pid = l[(Math.abs(Math.floor(seed)) * 7 + i * Math.max(1, Math.floor(l.length / k))) % l.length]; rest -= die(pid, Math.ceil(rest / (k - i)), 'fallen'); }
}
export const deadIn = (pid: number): number => useCensus.getState().deadIn[pid] ?? 0;
/** What killed them, in words. */
export const CAUSE_WORDS: Record<Cause, string> = { war: 'Civilians, in the fighting and under bombs', fallen: 'Soldiers who fell', siege: 'In besieged towns', pillage: 'When places were pillaged', flood: 'In floods from broken dams', nuclear: 'Under nuclear weapons', massacre: 'Massacred', terror: 'In attacks at home', disaster: 'In floods, storms, droughts and other disasters', homeless: 'Without a roof, of cold, hunger and sickness' };
/** The dead of a country so far, by cause. */
export const deadOf = (nation: string): Partial<Record<Cause, number>> => Object.fromEntries(Object.entries(useCensus.getState().dead).filter(([k]) => k.startsWith(`${nation}|`)).map(([k, v]) => [k.slice(nation.length + 1), v]));
