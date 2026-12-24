/** What stands on each zone of the living map, read from the campaign: the same list the paper drawings use, plus cities by people and wealth, and villages. */
import { layerOf, useLayers } from '@/features/map/layers';
import { CITY_TIERS } from '@/features/units3d/cities';
import { sitesOf } from '@/features/units3d/worksites';
import { cultureOfNation } from '@/features/theatre/faces/cultures';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { resourceById } from '@/config/resources';
import { BUILDING_BY_NAME } from '@/config/buildings';
import { lineOfKind } from '@/config/levels';
import { isLake, zonesOf } from '@/sim/zones';
import { nationLedger } from '@/sim/nationLedger';
import { BASE as BASE_RULES, WORKS_AS, type InstallationKind } from '@/config/installations';
import { baseState } from '@/store/baseHealth';
import { baseZones } from '@/store/baseZones';
import { growthOf, useBuildingStore } from '@/store/buildings';
import { depositOn } from '@/store/deposits';
import { useEconomyStore } from '@/store/economyStore';
import { useRiverPorts } from '@/store/riverPorts';
import { useSimStore } from '@/store/simStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { invEqualEarth } from '@/map/data/sphere';
import { REGION_OF, type Region, type Wealth } from '../cities';
import { sideOf, type Side } from '../look';
import { calm } from '../shown';

type Infra = ReturnType<typeof useUnitStore.getState>['infra'];
/** `id`: a row of sites.ts, or 'city', 'villages', 'riverPort', 'bridge'. */
export interface Stand { id: string; /** A resource: people work it. */ worked: boolean; /** Being built (1, 2), looted (X), under repair (R). */ stage: '' | '1' | '2' | 'X' | 'R'; side: Side; region: Region; wealth: Wealth; /** City: 0 to 9. Villages: how many. */ size: number; /** Which house of prayer. */ faith: number; /** A base that was struck: scarred, half wrecked, out of work. */ harm?: 1 | 2 | 3; /** ...and it is being repaired. */ mend?: boolean;
  /** Buildings that stand among the houses of a city. */ among?: Extra[]; /** Air defence and bunkers, small beside whatever else is on the zone. */ beside?: Extra[] }
export interface Extra { id: string; stage: Stand['stage'] }
/** The game's names against the rows of sites.ts, where they differ. */
const NAMED: Record<string, string> = { Industry: 'factory', Airfield: 'airBase', Barracks: 'militaryBase', 'Naval base': 'navalYard', Fortification: 'fort', 'Rail hub': 'railHub', Port: 'port', 'Naval shipyard': 'shipyard', 'Tank and gun factory': 'vehiclePlant', 'Explosives works': 'chemical', 'Missile factory': 'missilePlant', 'Aircraft factory': 'aircraftPlant', 'Place of worship': 'worship', 'River port': 'riverPort', Bridge: 'bridge',
  'Coal power station': 'power', 'Nuclear power station': 'nuclear', 'Solar farm': 'solar', 'Wind farm': 'wind', Dam: 'damSite', Refinery: 'refinery', 'Offshore rig': 'seaRig', 'Offshore wind farm': 'seaWind', Tunnel: 'tunnel', 'Supply depot': 'depot', 'Missile silo': 'silo', 'Air defence site': 'airDefence', 'Shield site': 'shieldSmall', 'Large shield site': 'shieldBig', 'Ammunition factory': 'ammunition', 'Radar station': 'radarStation',
  Trenches: 'trenches', Bunkers: 'bunkers', 'Deep bunkers': 'deepBunkers', Steelworks: 'steelworks', Smelter: 'smelter', 'Electronics plant': 'electronics', Hospital: 'hospital', University: 'university', 'Refugee camp': 'camp', Village: 'village', Suburb: 'suburb', 'Informal settlement': 'slum', Parliament: 'parliament', 'Presidential palace': 'palace', 'Police station': 'police', Prison: 'prison', 'Central bank': 'bank', 'Cyber command': 'cyber', School: 'school', Market: 'market', Stadium: 'stadium', 'Civil airport': 'airport',
  'Fusion power station': 'fusion', Arcology: 'arcology', 'Maglev line': 'maglev', 'Vertical farm': 'verticalFarm', Spaceport: 'spaceport', 'Data centre': 'dataCentre', 'Drone port': 'dronePortSite', 'Hydrogen plant': 'hydrogen', 'Carbon capture': 'capture', 'Satellite ground station': 'groundStation' };
const BASE = { ACADEMY: 'militaryBase', AIR_BASE: 'airBase', NAVAL_YARD: 'navalYard' } as const;
/** Mosque, church, temple, stupa, pagoda. */
const FAITH: Record<Region, number> = { gulf: 0, west: 1, latin: 1, afro: 1, south: 2, isles: 3, east: 4 }, MOSQUES = new Set('PAK BGD MDV AFG IDN MYS BRN SEN MLI NER GIN GMB SOM DJI SLE COM TCD BFA NGA ALB XKX BIH'.split(' '));
/** Dollars a head a year from which a country counts as getting by, and as rich. */
const POOR = 5000, RICH = 20000;
/** People on a zone from which it has one village, two, three... */
const VILLAGES = [2e4, 15e4, 6e5, 18e5];

const looks = new Map<string, { region: Region; wealth: Wealth; faith: number }>();
/** How a country builds. One the list of cultures does not know builds like its corner of the world. */
function lookOf(nation: string, at: [number, number]) {
  let l = looks.get(nation); if (l) return l; let region = REGION_OF[cultureOfNation(nation)] ?? 'west';
  if (region === 'west' && cultureOfNation(nation) === 'northAmerican' && !['USA', 'CAN', 'AUS', 'NZL'].includes(nation)) { const [lng, lat] = invEqualEarth(at[0], at[1]).map((v) => (v * 180) / Math.PI); region = lat < 32 && lng > -20 && lng < 52 ? 'afro' : lat < 32 && lng > -120 && lng < -30 ? 'latin' : lat < 25 && (lng > 90 || lng < -120) ? 'isles' : 'west'; }
  const pc = nationLedger(nation)?.gdpPerCapita ?? 0, wealth = (pc >= RICH ? 2 : pc >= POOR ? 1 : 0) as Wealth; looks.set(nation, (l = { region, wealth, faith: MOSQUES.has(nation) ? 0 : FAITH[region] })); return l;
}

/** What a strike did to a base is known the moment it is ordered, but seen only when it lands: so long (ms) the base stands as it was. */
const LANDS = 3500, was = new Map<string, { harm: Stand['harm']; until: number }>();
function harmOf(pid: number, kind: InstallationKind): Pick<Stand, 'harm' | 'mend'> {
  const before = was.get(`${pid}:${kind}`); if (before && performance.now() < before.until) return { harm: before.harm };
  const s = baseState(pid, kind); if (s.health >= 1 && !s.out) return {}; return { harm: s.out ? 3 : s.health < 0.78 ? 2 : 1, mend: s.turns !== null };
}
const known = new Map<number, Map<number, Stand>>();
/** Goes up whenever something may stand differently. */
export let standsRev = 1;
export function standsIn(pid: number): Map<number, Stand> {
  let out = known.get(pid); if (out) return out; out = new Map(); known.set(pid, out); const p = useWorldStore.getState().provinces.get(pid); if (!p || p.isSea) return out;
  const nation = p.nationId, look = lookOf(nation, p.centroid), side = sideOf(controllerOf(pid) ?? nation), plain = { ...look, worked: false, stage: '' as const, side, size: 0 };
  const on = useLayers.getState(), hidden = new Set<number>(); // what the player turned off under "Show" leaves its ground bare
  const towns = new Map<number, Extra[]>(), guards = new Map<number, Extra[]>(), put = (m: Map<number, Extra[]>, z: number, e: Extra) => { const l = m.get(z); if (l) l.push(e); else m.set(z, [e]); };
  for (const s of sitesOf(p, true)) {
    if (!s.zone) continue; const [name, stage = ''] = s.kind.split('|'), town = s.zone.g.includes('urban'), guard = !!lineOfKind(name); if (!town && !guard && out.has(s.zone.id)) continue; if (!on[name === 'RAW' ? 'resources' : layerOf(name)]) { hidden.add(s.zone.id); continue; }
    if (name === 'RAW') { out.set(s.zone.id, { ...plain, id: stage }); continue; }
    const st = (['1', '2', 'X', 'R'].includes(stage) ? stage : '') as Stand['stage'], def = BUILDING_BY_NAME.get(name), res = def?.group === 'Resources' || name === 'Offshore rig' && !def?.atSea ? depositOn(pid, s.zone.id)?.res ?? def?.needs?.find((r) => p.data.resources?.[r]) ?? def?.needs?.[0] : undefined;
    if (town || guard) { if (NAMED[name]) put(guard ? guards : towns, s.zone.id, { id: NAMED[name], stage: st }); continue; }
    const id = res && !(isLake(s.zone) && name.startsWith('Offshore')) && resourceById.has(res) ? res : NAMED[name]; if (id) out.set(s.zone.id, { ...plain, id, worked: !!res, stage: st });
  }
  if (on.military) for (const b of baseZones(pid)) { const had = out.get(b.zone); out.set(b.zone, { ...plain, stage: had?.id === BASE[b.kind] ? had.stage : '', id: BASE[b.kind], side: sideOf(b.nation), ...harmOf(pid, b.kind) }); }
  const people = new Map(growthOf(pid).zones.map((z) => [z.zone, z.people]));
  if (on.towns) for (const z of zonesOf(pid)) {
    if (out.has(z.id) || hidden.has(z.id) || isLake(z)) continue; const n = people.get(z.id) ?? 0;
    if (z.g.includes('urban')) out.set(z.id, { ...plain, id: 'city', size: Math.max(0, CITY_TIERS.findIndex((t) => n <= t.upTo)) });
    else { const k = VILLAGES.filter((v) => n >= v).length; if (k) out.set(z.id, { ...plain, id: 'villages', size: k }); }
  }
  // a town keeps its houses, with these among them; if towns are not shown, the first of them stands alone
  for (const [z, l] of towns) { const had = out.get(z); if (had?.id === 'city') had.among = l; else if (!had) out.set(z, { ...plain, id: l[0].id, stage: l[0].stage }); }
  // defences stand beside what is there; alone on their ground, the first has it to itself
  for (const [z, l] of guards) { let had = out.get(z); if (!had || had.id === 'villages') { const raw = on.resources ? depositOn(pid, z) : undefined; if (raw) out.set(z, (had = { ...plain, id: raw.res })); else { out.set(z, { ...plain, id: l[0].id, stage: l[0].stage, ...(l.length > 1 ? { beside: l.slice(1) } : {}) }); continue; } } had.beside = l; }
  return out;
}
const list = (l?: Extra[]) => l?.map((e) => e.id + e.stage).join('+') ?? '';
export const wordOf = (s?: Stand) => (s ? `${s.id},${s.worked},${s.stage},${s.side},${s.region},${s.wealth},${s.size},${s.harm ?? ''}${s.mend ? 'm' : ''},${list(s.among)},${list(s.beside)}` : '');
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
  const again = () => { known.clear(); looks.clear(); standsRev++; changed(); }, off = [
    useLayers.subscribe(again),
    useEconomyStore.subscribe((s, p) => { if (s.built !== p.built || s.projects !== p.projects) again(); }), useRiverPorts.subscribe((s, p) => { if (s.built !== p.built) again(); }), useBuildingStore.subscribe((s, p) => { if (s.sites !== p.sites || s.hurt !== p.hurt) again(); }),
    useSimStore.subscribe((s, p) => { if (Math.floor(s.gameHours / 24) !== Math.floor(p.gameHours / 24)) again(); }), useUnitStore.subscribe((s, p) => { if (s.installations !== p.installations || s.control !== p.control || s.building !== p.building || s.baseAt !== p.baseAt) again(); if (s.infra !== p.infra) struck(s.infra, p.infra); }), useWorldStore.subscribe((s, p) => { if (s.sovereigntyRev !== p.sovereigntyRev) again(); }) ];
  again(); return () => off.forEach((f) => f());
}
