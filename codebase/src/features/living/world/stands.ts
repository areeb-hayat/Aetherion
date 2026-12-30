import { isRazed, useRaze } from '@/store/raze';
import { basesIn } from '@/store/worldBases';
/** What stands on each zone of the living map, read from the campaign: the same list the paper drawings use, plus cities by people and wealth, and villages. */
import { layerOf, useLayers } from '@/features/map/layers';
import { MONUMENT } from '@/config/buildingWork';
import { WONDER_FORMS } from '@/config/ourWonder';
import { sitesOf } from '@/features/units3d/worksites';
import { cultureOfNation } from '@/features/theatre/faces/cultures';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { resourceById } from '@/config/resources';
import { BUILDING_BY_NAME } from '@/config/buildings';
import { lineOfKind } from '@/config/levels';
import { damAtWall, homesOn, mudUntil, type DamPlace } from '@/sim/dams';
import { cityPeople, isLake, zonesOf } from '@/sim/zones';
import { BASE as BASE_RULES, WORKS_AS, type InstallationKind } from '@/config/installations';
import { baseState } from '@/store/baseHealth';
import { baseZones } from '@/store/baseZones';
import { useBuildingStore } from '@/store/buildings';
import { peopleByZone } from '@/store/census';
import { depositOn } from '@/store/deposits';
import { useDams } from '@/store/damState';
import { useEconomyStore } from '@/store/economyStore';
import { useRiverPorts } from '@/store/riverPorts';
import { useSimStore } from '@/store/simStore';
import { wealthOf } from '@/store/townLife';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { invEqualEarth } from '@/map/data/sphere';
import { REGION_OF, type Region } from '../cities';
import { sideOf, type Side } from '../look';
import { calm } from '../shown';
import { NAMED } from '../siteNames';
import { LANDMARKS, landmarksIn, standingIn, wonderIn, type Landmark } from '@/config/landmarks';
import { zoneProvince } from '@/config/zones';
import { landmarkZone } from '@/store/landmarks';
import { useOurWonders } from '@/store/ownLandmarks';
import { zoneById } from '@/sim/zones';
import type { LandmarkPiece } from '../landmarks';
import { layMarks, type Mark } from './marks';
import { greatCities, sizeFrom, type Part } from './spill';

type Infra = ReturnType<typeof useUnitStore.getState>['infra'];
/** `id`: a row of sites.ts, or 'city', 'villages', 'riverPort', 'bridge'. */
export interface Stand { id: string; /** A resource: people work it. */ worked: boolean; /** Being built (1, 2), looted (X), under repair (R). */ stage: '' | '1' | '2' | 'X' | 'R'; side: Side; region: Region; /** 0 poor, 1 getting by, 2 rich, and between them. */ wealth: number; /** City: 0 to 9, and between them. Villages: how many. */ size: number; /** Which house of prayer. */ faith: number; /** A base that was struck: scarred, half wrecked, out of work. */ harm?: 1 | 2 | 3; /** ...and it is being repaired. */ mend?: boolean;
  /** A city too great for one zone: which part of it stands here. */ part?: Part; /** The landmarks of this city, wherever in it they stand. */ marks?: readonly Mark[]; /** A natural wonder: it has the zone to itself. */ wonder?: LandmarkPiece; /** The place of a dam whose wall this is. */ wall?: DamPlace;
  /** Buildings that stand among the houses of a city. */ among?: Extra[]; /** Air defence and bunkers, small beside whatever else is on the zone. */ beside?: Extra[] }
export interface Extra { id: string; stage: Stand['stage'] }
/** The game's names against the rows of sites.ts, where they differ. */
const BASE = { ACADEMY: 'militaryBase', AIR_BASE: 'airBase', NAVAL_YARD: 'navalYard' } as const;
/** Mosque, church, temple, stupa, pagoda. */
const FAITH: Record<Region, number> = { gulf: 0, west: 1, latin: 1, afro: 1, south: 2, isles: 3, east: 4 }, MOSQUES = new Set('PAK BGD MDV AFG IDN MYS BRN SEN MLI NER GIN GMB SOM DJI SLE COM TCD BFA NGA ALB XKX BIH'.split(' '));
/** People on a zone from which it has one village, two, three... */
const VILLAGES = [2e4, 15e4, 6e5, 18e5];

const looks = new Map<string, { region: Region; faith: number }>();
/** How a country builds. One the list of cultures does not know builds like its corner of the world. */
export function lookOf(nation: string, at: [number, number]) {
  let l = looks.get(nation); if (l) return l; let region = REGION_OF[cultureOfNation(nation)] ?? 'west';
  if (region === 'west' && cultureOfNation(nation) === 'northAmerican' && !['USA', 'CAN', 'AUS', 'NZL'].includes(nation)) { const [lng, lat] = invEqualEarth(at[0], at[1]).map((v) => (v * 180) / Math.PI); region = lat < 32 && lng > -20 && lng < 52 ? 'afro' : lat < 32 && lng > -120 && lng < -30 ? 'latin' : lat < 25 && (lng > 90 || lng < -120) ? 'isles' : 'west'; }
  looks.set(nation, (l = { region, faith: MOSQUES.has(nation) ? 0 : FAITH[region] })); return l;
}

/** What a strike did to a base is known the moment it is ordered, but seen only when it lands: so long (ms) the base stands as it was. */
const LANDS = 3500, was = new Map<string, { harm: Stand['harm']; until: number }>();
function harmOf(pid: number, kind: InstallationKind): Pick<Stand, 'harm' | 'mend'> {
  const before = was.get(`${pid}:${kind}`); if (before && performance.now() < before.until) return { harm: before.harm };
  const s = baseState(pid, kind); if (s.health >= 1 && !s.out) return {}; return { harm: s.out ? 3 : s.health < 0.78 ? 2 : 1, mend: s.turns !== null };
}
const known = new Map<number, Map<number, Stand>>(), rough = new Map<number, Built>(), marked = new Map<number, readonly Mark[]>();
/** The landmarks of the city whose own zone this is, and where they stand: in its middle, or on the roomiest of its zones near it that nothing else has taken. */
function marksOf(own: number): readonly Mark[] {
  let m = marked.get(own); if (m) return m; const z = zoneById(own); if (!z) return []; const over = greatCities().get(own), lord = over && over.at !== z.c && over.size >= sizeFrom(cityPeople(z)) ? ownOf(over) : undefined;
  if (lord !== undefined && lord !== own) { marked.set(own, []); marked.set(own, (m = marksOf(lord))); return m; } marked.set(own, (m = []));
  // a greater city that has grown over a smaller one (Cairo over Giza) shows the landmarks of both
  const spread = [...greatCities()].filter(([, p]) => p.pid === z.p && p.at === z.c).map(([id]) => zoneById(id)!), all = [z, ...spread.filter((q) => q.id !== own && q.g.includes('urban') && sizeFrom(cityPeople(q)) <= greatCities().get(q.id)!.size)].flatMap((q) => standingIn(q.p).filter((l) => landmarkZone(l) === q.id).map((l) => ({ model: l.piece, own: q }))); if (!all.length) return m;
  const free = spread.filter((q) => q.id !== own && !q.g.includes('urban') && !builtIn(q.p).out.has(q.id) && !builtIn(q.p).hidden.has(q.id));
  marked.set(own, (m = layMarks(all, [z, ...free], spread.filter((q) => q.id !== own && !builtIn(q.p).out.has(q.id) && !builtIn(q.p).hidden.has(q.id))))); return m;
}
/** What a province is known for: its own landmarks, and one of the city next door that stands on its ground. `zone`: only what stands there. */
export function landmarksSeen(pid: number, zone?: number): Landmark[] {
  const here = new Set([...standsIn(pid).values()].flatMap((s) => (s.marks ?? []).filter((m) => (zone === undefined ? zoneProvince(m.zone) === pid : m.zone === zone)).map((m) => m.piece)));
  return [...(zone === undefined ? landmarksIn(pid) : []), ...LANDMARKS.filter((l) => here.has(`lm:${l.piece}`) && (zone !== undefined || l.pid !== pid))];
}
/** The zone of its own of the city a zone holds a part of. */
const ownOf = (part: Part) => zonesOf(part.pid).find((q) => q.c === part.at)?.id;
interface Built { out: Map<number, Stand>; hidden: Set<number>; towns: Map<number, Extra[]>; guards: Map<number, Extra[]>; plain: Omit<Stand, 'id'> }
/** Goes up whenever something may stand differently. */
export let standsRev = 1;
/** What has been built, dug up or based on the zones of a province, before the houses. */
function builtIn(pid: number): Built {
  const had = rough.get(pid); if (had) return had; const out = new Map<number, Stand>(), p = useWorldStore.getState().provinces.get(pid)!;
  const nation = p.nationId, look = lookOf(nation, p.centroid), side = sideOf(controllerOf(pid) ?? nation), plain = { ...look, wealth: wealthOf(pid), worked: false, stage: '' as const, side, size: 0 };
  const on = useLayers.getState(), hidden = new Set<number>(); // what the player turned off under "Show" leaves its ground bare
  const famous = new Set(landmarksIn(pid).map(landmarkZone)), towns = new Map<number, Extra[]>(), guards = new Map<number, Extra[]>(), put = (m: Map<number, Extra[]>, z: number, e: Extra) => { const l = m.get(z); if (l) l.push(e); else m.set(z, [e]); };
  const monuments = (useBuildingStore.getState().sites[pid] ?? []).filter((x) => x.code === MONUMENT.code);
  for (const s of sitesOf(p, true)) {
    if (!s.zone || s.zone.id === wonderIn(pid)?.zone) continue; const [name, stage = ''] = s.kind.split('|'), town = s.zone.g.includes('urban') || famous.has(s.zone.id), guard = !!lineOfKind(name); if (!town && !guard && out.has(s.zone.id)) continue; if (!on[name === 'RAW' ? 'resources' : layerOf(name)]) { hidden.add(s.zone.id); continue; }
    if (name === 'RAW') { if (mudUntil(s.zone.id) > useSimStore.getState().gameHours) continue; out.set(s.zone.id, { ...plain, id: stage }); continue; }
    const st = (['1', '2', 'X', 'R'].includes(stage) ? stage : '') as Stand['stage'], def = BUILDING_BY_NAME.get(name), res = def?.group === 'Resources' || name === 'Offshore rig' && !def?.atSea ? depositOn(pid, s.zone.id)?.res ?? def?.needs?.find((r) => p.data.resources?.[r]) ?? def?.needs?.[0] : undefined;
    if (town || guard) { const mine = name === 'Monument' ? monuments.shift()?.own : undefined, id = mine ? `lm:${WONDER_FORMS[mine.form].shape(look.faith).piece}` : NAMED[name]; if (id) put(guard ? guards : towns, s.zone.id, { id, stage: st }); continue; }
    const id = res && !(isLake(s.zone) && name.startsWith('Offshore')) && resourceById.has(res) ? res : NAMED[name]; if (id) out.set(s.zone.id, { ...plain, id, worked: !!res, stage: st, ...(id === 'damSite' ? { wall: damAtWall(s.zone.id) } : {}) });
  }
  if (on.military) for (const b of baseZones(pid, basesIn(pid))) { if (b.kind === 'ACADEMY' && famous.has(b.zone)) { put(towns, b.zone, { id: 'barracks', stage: '' }); continue; } /* no other ground: it stands among the houses, and the landmark stays */ const had = out.get(b.zone); out.set(b.zone, { ...plain, stage: had?.id === BASE[b.kind] ? had.stage : '', id: BASE[b.kind], side: sideOf(b.nation), ...harmOf(pid, b.kind) }); }
  const made: Built = { out, hidden, towns, guards, plain }; rough.set(pid, made); return made;
}
export function standsIn(pid: number): Map<number, Stand> {
  let out = known.get(pid); if (out) return out; const p = useWorldStore.getState().provinces.get(pid); if (!p || p.isSea) { known.set(pid, (out = new Map())); return out; }
  const { out: was, hidden, towns, guards, plain } = builtIn(pid), on = useLayers.getState(), wonder = wonderIn(pid); out = new Map(was); known.set(pid, out); if (wonder) out.set(wonder.zone, { ...plain, id: 'wonder', wonder: `nat:${wonder.piece}` });
  const people = peopleByZone(pid);
  if (on.towns) for (const z of zonesOf(pid)) {
    if (out.has(z.id) || hidden.has(z.id) || isLake(z)) continue; if (mudUntil(z.id) > useSimStore.getState().gameHours) { out.set(z.id, { ...plain, id: 'mud' }); continue; } const n = Math.max(people.get(z.id) ?? 0, homesOn(z.id));
    if (isRazed(z.id)) { out.set(z.id, { ...plain, id: 'mud', harm: 3 }); continue; }
    const town = z.g.includes('urban') || landmarksIn(pid).some((l) => landmarkZone(l) === z.id) ? sizeFrom(n) : -1, part = greatCities().get(z.id);
    if (part && part.size >= town) out.set(z.id, { ...plain, id: 'city', size: part.size, wealth: wealthOf(part.pid), part, ...seen(marksOf(ownOf(part) ?? -1)) });
    // a town that keeps its own look beside a greater city still has what that city put on its ground
    else if (town >= 0) out.set(z.id, { ...plain, id: 'city', size: town, ...seen([...marksOf(z.id), ...(part ? marksOf(ownOf(part) ?? -1).filter((m) => m.zone === z.id && !marksOf(z.id).includes(m)) : [])]) });
    else { const k = VILLAGES.filter((v) => n >= v).length; if (k) out.set(z.id, { ...plain, id: 'villages', size: k }); }
  }
  // a town keeps its houses, with these among them; if towns are not shown, the first of them stands alone
  for (const [z, l] of towns) { const had = out.get(z); if (had?.id === 'city') had.among = l; else if (!had) out.set(z, { ...plain, id: l[0].id.startsWith('lm:') ? 'ourMonument' : l[0].id, stage: l[0].stage }); }
  // defences stand beside what is there; alone on their ground, the first has it to itself
  for (const [z, l] of guards) { let had = out.get(z); if (!had || had.id === 'villages') { const raw = on.resources ? depositOn(pid, z) : undefined; if (raw) out.set(z, (had = { ...plain, id: raw.res })); else { out.set(z, { ...plain, id: l[0].id, stage: l[0].stage, ...(l.length > 1 ? { beside: l.slice(1) } : {}) }); continue; } } had.beside = l; }
  return out;
}
const seen = (m: readonly Mark[]) => (m.length ? { marks: m } : {});
const list = (l?: Extra[]) => l?.map((e) => e.id + e.stage).join('+') ?? '';
export const wordOf = (s?: Stand) => (s ? `${s.id},${s.worked},${s.stage},${s.side},${s.region},${s.wealth},${s.size},${s.harm ?? ''}${s.mend ? 'm' : ''},${s.part ? `${s.part.wide.toFixed(1)}/${s.part.pid}` : ''},${s.marks?.map((m) => `${m.piece}@${m.zone}`).join('+') ?? s.wonder ?? ''},${list(s.among)},${list(s.beside)}` : '');
/** What stands at sea: rigs and wind farms, each in the middle of its cell. */
export function standsAtSea(): { pid: number; at: [number, number]; list: Stand[] }[] {
  const { provinces } = useWorldStore.getState(), now = useSimStore.getState().gameHours, out: ReturnType<typeof standsAtSea> = [];
  for (const [k, l] of Object.entries(useBuildingStore.getState().sites)) { const p = provinces.get(+k); if (!p?.isSea || !l.length) continue; out.push({ pid: p.id, at: p.centroid, list: l.flatMap((s): Stand[] => { const id = NAMED[BUILDING_BY_CODE.get(s.code)?.name ?? '']; return id ? [{ id, worked: true, stage: now < s.doneAt ? '2' : '', side: sideOf(s.nation), region: 'west', wealth: 1, size: 0, faith: 0 }] : []; }) }); }
  return out;
}
/** Listens to everything that can change what stands. */
export function watchStands(changed: () => void): () => void {
  /** The health of bases: a new wound waits for the blow to land, all else shows at once. */
  const struck = (now: Infra, old: Infra) => {
    let late = false; for (const i of useUnitStore.getState().installations) { const k = `${i.province}:${WORKS_AS[i.kind]}`, h = now[k]?.health ?? 1, h0 = old[k]?.health ?? 1; if (h >= h0 || calm()) continue; const key = `${i.province}:${i.kind}`, had = was.get(key), t = performance.now(); if (!had || had.until < t) was.set(key, { harm: h0 >= 1 ? undefined : h0 <= BASE_RULES.outAt ? 3 : h0 < 0.78 ? 2 : 1, until: t + LANDS }); late = true; }
    again(); if (late) setTimeout(again, LANDS + 60);
  };
  const again = () => { known.clear(); rough.clear(); marked.clear(); looks.clear(); standsRev++; changed(); }, off = [
    useLayers.subscribe(again), useDams.subscribe((s, p) => { if (s.dams !== p.dams || s.mud !== p.mud) again(); }), useOurWonders.subscribe(again), useRaze.subscribe((s, p) => { if (s.razed !== p.razed) again(); }),
    useEconomyStore.subscribe((s, p) => { if (s.built !== p.built || s.projects !== p.projects) again(); }), useRiverPorts.subscribe((s, p) => { if (s.built !== p.built) again(); }), useBuildingStore.subscribe((s, p) => { if (s.sites !== p.sites || s.hurt !== p.hurt) again(); }),
    useSimStore.subscribe((s, p) => { if (Math.floor(s.gameHours / 24) !== Math.floor(p.gameHours / 24)) again(); }), useUnitStore.subscribe((s, p) => { if (s.installations !== p.installations || s.control !== p.control || s.building !== p.building || s.baseAt !== p.baseAt) again(); if (s.infra !== p.infra) struck(s.infra, p.infra); }), useWorldStore.subscribe((s, p) => { if (s.sovereigntyRev !== p.sovereigntyRev) again(); }) ];
  again(); return () => off.forEach((f) => f());
}
