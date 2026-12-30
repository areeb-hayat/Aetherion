/**
 * EVERY PROVINCE GROWS BY ITSELF (config/provinceGrowth, docs/SPEC_REALISM.md 14.3). The country as a whole grows as it always did; a province's engines (work, trade, people, calm, visitors,
 * room) decide whether it pulls ahead of the rest or falls behind, and people follow. What is kept is how far each has pulled ahead, for its output and for its people; the shares are
 * always weighed against the whole country, so the provinces add up to exactly what the country makes.
 */
import { whole, type Bits } from '@/sim/bits';
import { pledges } from '@/sim/pledges';
import { PLEA } from '@/config/placeNeeds';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { devIndex } from '@/config/economy';
import { landmarksIn, wonderIn } from '@/config/landmarks';
import { ALWAYS } from '@/config/projects';
import { greatWorks } from '@/sim/greatWorks';
import { ENGINES, PROVINCE_GROWTH as G, type EngineId } from '@/config/provinceGrowth';
import { anyBlockade, blockadeCut } from '@/sim/damageChannel';
import { townsDark, worksDark } from '@/sim/powerChannel';
import { neighbours } from '@/sim/graph';
import { census } from '@/sim/censusChannel';
import { provinceCoastal } from '@/sim/geography';
import { growthRate, populationFactor, yearsElapsed } from '@/sim/growth';
import { baseInfra, mergeLevels } from '@/sim/infrastructure';
import { growthMultiplier } from '@/sim/nationLedger';
import { falloutUnrestAt } from '@/sim/nuclearChannel';
import { perCapitaFor } from '@/sim/economy';
import { stoppedBySiege } from '@/sim/siegeChannel';
import { unmetOf } from '@/sim/stockChannel';
import { isTown, cityPeople, zonesOf } from '@/sim/zones';
import { developmentIndex, useBuildingStore } from '@/store/buildings';
import { boostRate } from '@/store/boosts';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useRoadStore } from '@/store/roadStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { controllerOf, mapEnemies, onTheMap, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import type { Province } from '@/types';

/* ---- what is kept: three small numbers a province, packed ------------------------------------------------------------------------------------------- */

const STEP = 16_000; // so a lead of up to seven times fits
/** Kept as it is saved, so a loaded game goes on exactly as the one that was left. */
const tidy = (v: number): number => Math.round(clamp(v, -2, 2) * STEP) / STEP;
interface Kept { week: number; data: string }
const fresh = (): Kept => ({ week: -1, data: '' });
export const useProvinceLife = create<Kept>()(persist(fresh, { name: 'aetherion-provinces', version: 2, storage: deferredStorage<Kept>() }));
export const resetProvinceLife = (): void => { useProvinceLife.setState(fresh(), true); };

/** For every province, in logarithms: how far its output, those who moved there, and its births have pulled ahead. */
let seen: string | null = null, out = new Float32Array(0), people = new Float32Array(0), born = new Float32Array(0), rev = 0;
const provinces = () => useWorldStore.getState().provinces;
const size = () => { let n = 0; for (const id of provinces().keys()) if (id > n) n = id; return n + 1; };
/** Land, in the order of its numbers: what the packed list runs over. */
let lands: { of: unknown; ids: number[] } | null = null;
const land = (): number[] => { const w = provinces(); if (lands?.of !== w) { const ids: number[] = []; for (const p of w.values()) if (!p.isSea) ids.push(p.id); lands = { of: w, ids: ids.sort((a, b) => a - b) }; } return lands.ids; };
/** The numbers as the store has them: a loaded game or an order taken back brings its own. */
function kept(): void {
  const data = useProvinceLife.getState().data;
  if (seen === data && out.length) return;
  const n = size(); out = new Float32Array(n); people = new Float32Array(n); born = new Float32Array(n); rev++;
  if (data) { const ids = land(), raw = atob(data), at = (i: number) => { const v = raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8); return (v > 32767 ? v - 65536 : v) / STEP; }, all = raw.length / 6; if (all === ids.length) for (let i = 0; i < all; i++) { out[ids[i]] = at(i); people[ids[i]] = at(all + i); born[ids[i]] = at(2 * all + i); } }
  seen = data;
}
function pack(): string {
  const ids = land(), n = ids.length, bytes = new Uint8Array(n * 6), put = (i: number, v: number) => { const q = Math.max(-32768, Math.min(32767, Math.round(v * STEP))); bytes[2 * i] = q & 255; bytes[2 * i + 1] = (q >> 8) & 255; };
  for (let i = 0; i < n; i++) { put(i, out[ids[i]]); put(n + i, people[ids[i]]); put(2 * n + i, born[ids[i]]); }
  let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}

/* ---- where a country's output and people are ------------------------------------------------------------------------------------------------------- */

/** A town twice the size earns about a tenth more a head: the known rule for cities all over the world (output goes with people to the power 1.15). */
export const BIGGER = 0.15;
const LEAST = 10_000;
const towns = new WeakMap<Province, number>();
/** What the size of its biggest town does to a place's income a head (against no town). */
const townPull = (p: Province): number => { let t = towns.get(p); if (t === undefined) { let most = 0; const zs = zonesOf(p.id); for (const z of zs) most = Math.max(most, cityPeople(z)); t = Math.max(LEAST, Math.min(most, p.data.population || 0)) ** BIGGER; if (zs.length) towns.set(p, t); } return t; };

interface Whole { people: number; /** People weighed by how they earn. */ earn: number; /** The same with how far each pulled ahead, and that less for those who are gone. */ earnAll: number; earnNow: number; peopleNow: number; /** Its people with the births of each province, before anybody moved. */ bornNow: number }
/** The share of its people a province still has: what it makes goes with them. */
const alive = (pid: number): number => { const n = census.lostIn(pid); if (!n) return 1; const g = grossOf(pid); return g > 0 ? Math.max(0.0001, 1 - n / g) : 1; };
let wholes: { rev: number; lost: number; owners: number; world: unknown; by: Map<string, Whole> } | null = null;
/** Each country's sums, over the provinces it owns: what every share is weighed against. */
function wholeOf(nation: string, /** What is made today is asked too: that counts those who are gone from every place, again after each move. */ earns = false): Whole | undefined {
  kept(); const w = useWorldStore.getState();
  if (!wholes || wholes.rev !== rev || wholes.owners !== w.sovereigntyRev || wholes.world !== w.provinces) {
    const by = new Map<string, Whole>();
    for (const p of w.provinces.values()) { const n = p.data.population; if (p.isSea || !p.nationId || !(n > 0)) continue; let s = by.get(p.nationId); if (!s) by.set(p.nationId, (s = { people: 0, earn: 0, earnAll: 0, earnNow: 0, peopleNow: 0, bornNow: 0 })); const e = n * townPull(p); s.people += n; s.earn += e; const b = Math.exp(born[p.id]); s.earnAll += e * b * Math.exp(out[p.id]); s.bornNow += n * b; s.peopleNow += n * b * Math.exp(people[p.id]); }
    wholes = { rev, lost: NaN, owners: w.sovereigntyRev, world: w.provinces, by };
  }
  // (how many are left of a place is asked of the sums above, so this comes after them)
  if (earns && wholes.lost !== census.rev()) {
    wholes.lost = census.rev(); const by = wholes.by; for (const s of by.values()) s.earnNow = s.earnAll;
    for (const pid of census.places()) { const p = w.provinces.get(pid), s = p?.nationId ? by.get(p.nationId) : undefined; if (p && s && p.data.population > 0) s.earnNow -= p.data.population * townPull(p) * Math.exp(out[pid] + born[pid]) * (1 - alive(pid)); }
  }
  return wholes.by.get(nation);
}
/** How many times as many live in a country as its pace alone would have: the births of its provinces, added up. */
census.bornOf = (nation) => { const s = wholeOf(nation); return s && s.people > 0 ? s.bornNow / s.people : 1; };
/** The share of its country's output a province makes today, and of its people that live there. The shares of a country's provinces add up to one. */
export function shareOf(pid: number): { output: number; people: number } {
  const p = provinces().get(pid), n = p?.data.population ?? 0, s = p?.nationId ? wholeOf(p.nationId, true) : undefined;
  if (!p || p.isSea || !s || !(n > 0)) return { output: 0, people: 0 };
  return { output: (n * townPull(p) * Math.exp(out[pid] + born[pid]) * alive(pid)) / s.earnNow, people: (n * Math.exp(people[pid] + born[pid])) / s.peopleNow };
}
/** How many times its share on the first day a province's output is, and its people. */
export function aheadOf(pid: number): { output: number; people: number } {
  const p = provinces().get(pid), s = p?.nationId ? wholeOf(p.nationId, true) : undefined;
  return s ? { output: (Math.exp(out[pid] + born[pid]) * alive(pid) * s.earn) / s.earnNow, people: (Math.exp(people[pid] + born[pid]) * s.people) / s.peopleNow } : { output: 1, people: 1 };
}

/** Something that happened there moves what it makes at once: a flood, a strike, a great fair (store/placeEvents). By `by`, as a share. */
export const shake = (pid: number, by: number): void => shakeAll([[pid, by]]);
/** ...and many at once: they are written down in one go. */
export function shakeAll(list: Iterable<readonly [number, number]>): void {
  kept(); let any = false; for (const [pid, by] of list) if (pid < out.length && by) { out[pid] = tidy(out[pid] + Math.log(Math.max(0.5, 1 + by))); any = true; } if (!any) return; rev++;
  const data = pack(); seen = data; useProvinceLife.setState({ data });
}

const years = () => yearsElapsed(useSimStore.getState().gameHours);
/** How many times its opening number of people a province holds today: births, those who followed the work, and those its new work has drawn in. */
export function peopleTimes(pid: number): number {
  const p = provinces().get(pid), n = p?.data.population ?? 0; if (!p?.nationId || !(n > 0)) return 1;
  const s = wholeOf(p.nationId); // (its people alone: what it makes asks how many are left)
  return populationFactor(p.nationId, years()) * (s ? (Math.exp(people[pid] + born[pid]) * s.bornNow) / s.peopleNow : 1) + (developmentIndex().provinces.get(pid)?.migrants ?? 0) / n;
}
/** As many as would live there had nobody died or been moved. */
export const grossOf = (pid: number): number => (provinces().get(pid)?.data.population ?? 0) * peopleTimes(pid);
/** The people of a province today. */
export const peopleOf = (pid: number): number => Math.max(0, grossOf(pid) - census.lostIn(pid));
const scarOf = (nation: string): number => (nation === useSessionStore.getState().playerNation ? useEconomyStore.getState().growth.scar : 1);
/** What a province's people make a year by themselves, before what has been built on top: its share of the country, grown to today. */
export function madeIn(pid: number): number {
  const p = provinces().get(pid); if (!p?.nationId || p.isSea) return 0;
  const s = wholeOf(p.nationId); if (!s) return 0;
  return s.bornNow * perCapitaFor(p.nationId) * populationFactor(p.nationId, years()) * growthMultiplier(p.nationId, scarOf(p.nationId)) * shareOf(pid).output;
}

/* ---- the engines --------------------------------------------------------------------------------------------------------------------------------------- */

export interface Push { engine: EngineId; says: string; points: number }
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Roads and canals of its own holder that end in each province. */
let roads: { links: unknown; canals: unknown; by: Map<number, number> } | null = null;
function linksAt(pid: number): number {
  const { links, canals } = useRoadStore.getState();
  if (!roads || roads.links !== links || roads.canals !== canals) { const by = new Map<number, number>(); for (const m of [links, canals]) for (const k of Object.keys(m)) for (const s of k.split('|')) by.set(Number(s), (by.get(Number(s)) ?? 0) + 1); roads = { links, canals, by }; }
  return roads.by.get(pid) ?? 0;
}
/** Provinces with an enemy's soldiers in them today. */
let hot: { units: unknown; wars: unknown; at: Set<number> } | null = null;
function fighting(pid: number): boolean {
  const { units } = useUnitStore.getState(), { wars } = useDiplomacyStore.getState();
  if (!hot || hot.units !== units || hot.wars !== wars) {
    const at = new Set<number>();
    if (Object.keys(wars).length) for (const u of units) if (u.strength > 0 && !at.has(u.location) && onTheMap(u.nation)) { const own = provinces().get(u.location)?.nationId; if (own && own !== u.nation && mapEnemies(u.nation, own)) at.add(u.location); }
    hot = { units, wars, at };
  }
  return hot.at.has(pid);
}
/** Is every zone but the towns built on? Only places with something built are looked at. */
function isFull(pid: number): boolean {
  const sites = useBuildingStore.getState().sites[pid]; if (!sites || sites.length < 2) return false;
  const used = new Set(sites.map((s) => s.zone)), zs = zonesOf(pid); let n = 0; for (const z of zs) if (isTown(z) || used.has(z.id)) n++;
  return zs.length > 1 && n >= zs.length;
}
/** Income a head of a place beside the others, in its own country's money. */
/** What one of its people makes a year. */
export const headOf = (p: Province): number => { const s = wholeOf(p.nationId); return s && p.data.population > 0 ? (perCapitaFor(p.nationId) * townPull(p) * Math.exp(out[p.id] - people[p.id]) * s.people) / s.earn : 0; };

/** Everything that pushes a province ahead or holds it back today, in points a year. */
export function enginesOf(pid: number): Push[] {
  const p = provinces().get(pid), list: Push[] = [];
  if (!p?.nationId || p.isSea || !(p.data.population > 0)) return list;
  kept();
  const n = p.nationId, pop = p.data.population, E = G, dev = developmentIndex(), dp = dev.provinces.get(pid), src = dev.sources.get(pid);
  const lv = mergeLevels(baseInfra(p, devIndex(perCapitaFor(n))), useEconomyStore.getState().built[pid]);
  const at: Partial<Record<EngineId, Push[]>> = {}, say = (engine: EngineId, says: string, points: number) => { if (Math.abs(points) >= 0.005) (at[engine] ??= []).push({ engine, says, points }); };
  // work
  if (lv.industry > 0) say('work', 'Factories give work', E.work.industry * lv.industry);
  if (p.data.economy.resourceOutput > 0) say('work', 'What the ground holds', E.work.mines * Math.min(1, p.data.economy.resourceOutput / pop / E.work.minesFull));
  if (dp && dp.jobs > 0) say('work', 'Jobs in what was built here', E.work.jobs * Math.min(0.5, dp.jobs / Math.max(1, dp.workforce)));
  const dark = Math.max(townsDark(n), worksDark(n)), heavy = Math.min(1, lv.industry / 3);
  if (dark > 0.02) say('work', 'The power goes out', E.work.dark * Math.min(1, dark) * (0.4 + 0.6 * heavy));
  const metal = unmetOf(n, 'METAL'); if (metal > 0.05 && heavy > 0) say('work', 'Factories wait for metal', E.work.noMetal * metal * heavy);
  // trade
  if (lv.infrastructure > 0) say('trade', 'Roads and rail', E.trade.road * lv.infrastructure);
  if (lv.port > 0) say('trade', 'Its port', E.trade.port * lv.port);
  if (provinceCoastal(p)) say('trade', 'It lies on the sea', E.trade.coast);
  const links = linksAt(pid); if (links) say('trade', 'New roads to its neighbours', Math.min(E.trade.links, E.trade.link * links));
  const mine = headOf(p); let best = 0, rich: Province | null = null, shut = false, spill = false;
  for (const q of neighbours(pid)) {
    const o = provinces().get(q); if (!o?.nationId || o.isSea) continue;
    if (o.nationId !== n && mapEnemies(o.nationId, n)) { shut = true; continue; }
    const lead = Math.log(Math.max(1, headOf(o)) / Math.max(1, mine)); if (lead > best) { best = lead; rich = o; }
    if (o.nationId === n && isFull(q)) spill = true;
  }
  if (rich && best > 0.05) say('trade', `A richer neighbour, ${rich.name}`, E.trade.neighbour * Math.min(1, best));
  if (shut) say('trade', 'The border beside it is closed by war', E.trade.shutBorder);
  if (stoppedBySiege(pid, undefined)) say('trade', 'Under siege', E.trade.siege);
  if (anyBlockade() && blockadeCut(pid) > 0) say('trade', 'Enemy ships block its coast', E.trade.blockade * blockadeCut(pid));
  // people
  if (src) {
    const served = (codes: readonly string[]) => { let v = 0; for (const s of src) if (s.crew === undefined && codes.includes(s.code)) v += s.units * s.out * Math.min(1, (BUILDING_BY_CODE.get(s.code)?.covers ?? 1e6) / pop); return Math.min(1, v); };
    const school = served(['LIF-01']); if (school > 0) say('people', 'Schools', E.people.school * school * 2);
    const uni = served(['CIV-02']); if (uni > 0) say('people', 'A university', E.people.university * uni);
    const ill = served(['CIV-01']); if (ill > 0) say('people', 'Hospitals', E.people.hospital * ill);
    const home = served(['SOC-01', 'SOC-02', 'SOC-04']); if (home > 0) say('people', 'New homes', E.people.home * home);
    if (dp && dp.migrants > 0) say('people', 'People move here for the work', E.people.comes * Math.min(0.2, dp.migrants / pop));
  }
  const hunger = unmetOf(n, 'FOOD'); if (hunger > 0.02) say('people', 'Too little food', E.people.hunger * hunger);
  // calm
  const holder = controllerOf(pid), unrest = usePoliticsStore.getState().unrestOf(p);
  const word = pledges.at(pid); if (word) say('people', word > 0 ? 'We kept our word here' : 'We let them down', PLEA.grows * word);
  if (holder !== n) say('calm', 'A foreign army holds it', E.calm.occupied);
  if (fighting(pid)) say('calm', 'There is fighting here', E.calm.fighting);
  if (falloutUnrestAt(pid, useSimStore.getState().gameHours) > 0) say('calm', 'Nuclear ash', E.calm.ash);
  say('calm', unrest > E.calm.from ? 'Unrest keeps business away' : 'It is calm here', E.calm.a * (E.calm.from - unrest) * (unrest > E.calm.from ? 1 : 0.35));
  // visitors
  if (!shut && holder === n) { const marks = landmarksIn(pid).length, w = wonderIn(pid); if (marks) say('visitors', marks > 1 ? 'People come to see its landmarks' : `People come to see ${landmarksIn(pid)[0].name}`, E.visitors.landmark * marks); if (w) say('visitors', `People come to see ${w.name}`, E.visitors.wonder); }
  // room
  if (isFull(pid)) say('room', 'No free ground is left', E.room.full); else if (spill) say('room', 'A full neighbour spills over to it', E.room.spill);
  const thick = (p.data.area ?? 0) > 0 ? pop / km2(p.data.area!) : 0;
  if (thick > E.room.dense) say('room', 'Crowded: ground is dear', E.room.crowd * Math.min(1.5, Math.log10(thick / E.room.dense) + 0.3)); else if (thick > 0 && thick < 60 && lv.infrastructure >= 2) say('room', 'Plenty of room', E.room.empty);
  // each engine stops at its ceiling
  for (const [id, ps] of Object.entries(at) as [EngineId, Push[]][]) { const t = ps.reduce((a, b) => a + b.points, 0), c = clamp(t, ENGINES[id].least, ENGINES[id].most), f = t ? c / t : 1; for (const x of ps) list.push(f === 1 ? x : { ...x, points: x.points * f }); }
  return list;
}
/** The share of a province's people that open buildings of these kinds reach. */
function servedBy(pid: number, codes: readonly string[], pop: number): number { let v = 0; for (const s of developmentIndex().sources.get(pid) ?? []) if (s.crew === undefined && codes.includes(s.code)) v += s.units * s.out * Math.min(1, (BUILDING_BY_CODE.get(s.code)?.covers ?? 1e6) / pop); return Math.min(1, v); }
export interface Birth { says: string; points: number }
/** What makes more or fewer live in a province by births and deaths than the country's own pace, in points a year. */
export function birthsOf(pid: number): Birth[] {
  const p = provinces().get(pid), l: Birth[] = [], B = G.births; if (!p?.nationId || p.isSea || !(p.data.population > 0)) return l;
  const n = p.nationId, pop = p.data.population, h = useSimStore.getState().gameHours, say = (says: string, points: number) => { if (Math.abs(points) >= 0.005) l.push({ says, points }); };
  if (developmentIndex().sources.has(pid)) { say('Hospitals', B.hospital * servedBy(pid, ['CIV-01'], pop)); say('Schools', B.school * servedBy(pid, ['LIF-01'], pop)); say('A university', B.university * servedBy(pid, ['CIV-02'], pop)); say('New homes', B.home * servedBy(pid, ['SOC-01', 'SOC-02', 'SOC-04', 'SOC-05'], pop)); say('Room for sport', B.sport * servedBy(pid, ['LIF-06'], pop)); }
  if (greatWorks.done(n, 'medicine')) say('An end to cancer', ALWAYS.cure);
  const hunger = unmetOf(n, 'FOOD'), dark = townsDark(n); if (hunger > 0.02) say('Too little food', B.hunger * hunger); if (dark > 0.02) say('The power goes out', B.dark * Math.min(1, dark));
  const unrest = usePoliticsStore.getState().unrestOf(p); if (unrest > B.from) say('Unrest', B.unrest * (unrest - B.from));
  if (controllerOf(pid) !== n) say('A foreign army holds it', B.occupied); if (fighting(pid)) say('There is fighting here', B.fighting); if (stoppedBySiege(pid, undefined)) say('Under siege', B.siege); if (falloutUnrestAt(pid, h) > 0) say('Nuclear ash', B.ash);
  const thick = (p.data.area ?? 0) > 0 ? pop / km2(p.data.area!) : 0; if (thick > G.room.dense) say('Crowded', B.crowd);
  return l;
}
const birthSum = (pid: number): number => clamp(birthsOf(pid).reduce((t, x) => t + x.points, 0), G.births.least, G.births.most);
/** As last counted, like the engines: they are looked at a few a day. */
function birthPace(pid: number): number { if (births.length !== born.length) births = new Float32Array(born.length).fill(NaN); if (Number.isNaN(births[pid])) births[pid] = birthSum(pid); return births[pid] - 100 * G.births.settle * born[pid]; }
/** What a person earns there against the country's average, as points a year of people drawn there or away. */
const paceOf = (n: string): number => { const y = years(); return 100 * Math.log(populationFactor(n, y + 1) / populationFactor(n, y)); };
const drawOf = (p: Province): number => (G.young[0] + G.young[1] * paceOf(p.nationId)) * clamp(G.wealth * Math.log(Math.max(1, headOf(p)) / Math.max(1, perCapitaFor(p.nationId))), -G.wealthMost, G.wealthMost);
/** Square kilometres of an equal-area map area: the whole globe is 510 million of them. */
const KM2 = 6371 * 6371;
const km2 = (area: number): number => area * KM2;

const score = (pid: number): number => { let t = 0; for (const x of enginesOf(pid)) t += x.points; return t; };

/* ---- the country's own middle, against which each is ahead or behind ---------------------------------------------------------------------------------- */

let scores = new Float32Array(0), births = new Float32Array(0);
const week = () => Math.floor(useSimStore.getState().gameHours / 168 + 1e-6);
/** The country's average push, weighed by output, less what the leaders lose by being ahead: a province at exactly this grows as fast as the country does. */
const middles = new Map<string, { week: number; rev: number; out: number; people: number }>();
function middleOf(nation: string): { out: number; people: number } {
  kept(); const had = middles.get(nation), wk = week(); if (had && had.week === wk && had.rev === rev) return had;
  let t = 0, w = 0, pt = 0, pw = 0;
  for (const pid of provincesOf(nation)) { const p = provinces().get(pid); if (!p || p.isSea || !(p.data.population > 0)) continue; const s = scoreOf(pid), a = p.data.population * townPull(p) * Math.exp(out[pid] + born[pid]), b = p.data.population * Math.exp(people[pid] + born[pid]); t += a * (s - 100 * G.settle * out[pid]); w += a; pt += b * (drawOf(p) + G.follow * s - 100 * G.peopleSettle * people[pid]); pw += b; }
  const v = { week: wk, rev, out: w ? t / w : 0, people: pw ? pt / pw : 0 }; middles.set(nation, v); return v;
}
/** Its engines as last counted: once in a quarter of a year, or when first asked. */
function scoreOf(pid: number): number {
  if (scores.length !== out.length) scores = new Float32Array(out.length).fill(NaN);
  let s = scores[pid]; if (Number.isNaN(s)) scores[pid] = s = score(pid); return s;
}

export interface ProvinceGrowth { /** Points a year, everything counted: the country's own pace, what was built here, and its place among the others. */ rate: number; /** The country's pace alone. */ country: number; /** What was built here adds. */ built: number; /** How much faster than the country (or slower). */ own: number; /** Of its people's rate: births, and those who come (or leave). */ births: number; moves: number; birthWhy: Birth[]; /** What a person earns there against the country, as points of moving. */ draw: number; people: number; /** The engines, the strongest first, against what an ordinary province of the country has. */ pushes: Push[]; /** What being ahead already costs it, or being behind gives. */ settle: number }
/** How fast a province grows now, and why. */
export function growthOfProvince(pid: number): ProvinceGrowth {
  const p = provinces().get(pid), n = p?.nationId ?? '', h = useSimStore.getState().gameHours;
  if (!n || !p) return { rate: 0, country: 0, built: 0, own: 0, people: 0, pushes: [], settle: 0, births: 0, moves: 0, birthWhy: [], draw: 0 };
  kept();
  const g = useEconomyStore.getState().growth, ours = n === useSessionStore.getState().playerNation, country = 100 * ((ours && g.lastTick > 0 ? g.rate : growthRate(n, yearsElapsed(h))) + boostRate(n, h));
  const pushes = enginesOf(pid).sort((a, b) => Math.abs(b.points) - Math.abs(a.points)), s = pushes.reduce((t, x) => t + x.points, 0), m = middleOf(n), settle = -100 * G.settle * out[pid], own = s + settle - m.out, built = developmentIndex().provinces.get(pid)?.growth ?? 0;
  const pace = paceOf(n);
  const natural = pace + birthSum(pid) - 100 * G.births.settle * born[pid], draw = drawOf(p), moves = draw + G.follow * s - 100 * G.peopleSettle * people[pid] - m.people;
  return { rate: country + own + built, country, built, own, people: natural + moves, births: natural, moves, birthWhy: birthsOf(pid), draw, pushes, settle };
}

/* ---- the pass over the world ------------------------------------------------------------------------------------------------------------------------------ */

let dayDone = -1;
/** Every day a part of this turn's provinces is looked at; at the end of the turn they move by a quarter of a year. A thirteenth of the world each turn. */
export function provincesDay(h: number): void { whole(provincesSteps(h)); }
export function* provincesSteps(h: number): Bits {
  const day = Math.floor(h / 24 + 1e-6), wk = Math.floor(h / 168 + 1e-6), had = useProvinceLife.getState().week;
  if (day === dayDone && wk === had) return;
  dayDone = day; kept();
  if (scores.length !== out.length) scores = new Float32Array(out.length).fill(NaN);
  const ids = land(), all = provinces(), next = wk + 1;
  if (had < 0 || wk < had) useProvinceLife.setState({ week: wk });
  else if (wk > had) {
    const dt = G.turns / 52;
    // a clock that jumped (a save woken later) moves the world by three turns at most
    for (let w = Math.max(had + 1, wk - 2); w <= wk; w++) for (let i = w % G.turns; i < ids.length; i += G.turns) {
      const pid = ids[i], p = all.get(pid); if (!p?.nationId || !(p.data.population > 0)) continue;
      const s = Number.isNaN(scores[pid]) ? (scores[pid] = score(pid)) : scores[pid];
      out[pid] = tidy(out[pid] + dt * (s / 100 - G.settle * out[pid]));
      const m = drawOf(p); people[pid] = tidy(people[pid] + dt * ((m + G.follow * s) / 100 - G.peopleSettle * people[pid]));
      born[pid] = tidy(born[pid] + (dt * birthPace(pid)) / 100);
    }
    rev++; middles.clear();
    const data = pack(); seen = data; useProvinceLife.setState({ week: wk, data });
  }
  // look at a seventh of those that move at the end of this turn
  for (let i = next % G.turns, k = 0; i < ids.length; i += G.turns, k++) if (k % 7 === day % 7) { if (k % 210 === day % 7) yield; const p = all.get(ids[i]); if (p?.nationId && p.data.population > 0) { scores[ids[i]] = score(ids[i]); if (births.length === born.length) births[ids[i]] = birthSum(ids[i]); } }
}
/** People who come (or leave, below nought) in a hundred a year, by its engines as last counted. */
export function movesRate(pid: number): number { const p = provinces().get(pid); if (!p?.nationId || p.isSea || !(p.data.population > 0)) return 0; const m = middleOf(p.nationId); return drawOf(p) + G.follow * scoreOf(pid) - 100 * G.peopleSettle * people[pid] - m.people; }
export const forgetProvinceLife = (): void => { seen = null; scores = new Float32Array(0); births = new Float32Array(0); flows = null; middles.clear(); wholes = null; dayDone = -1; };

/* ---- who moves where ------------------------------------------------------------------------------------------------------------------------------------- */

/** Nobody moves over a border. */
export interface Moving { /** People a turn, come (or gone, below nought). */ net: number; /** The places most of them go to, or come from. */ with: { pid: number; n: number }[]; /** What would keep them, most useful first. */ keep: string[] }
let flows: { nation: string; week: number; rev: number; net: Map<number, number>; up: number; down: number } | null = null;
function flowsOf(nation: string) {
  kept(); const wk = week(); if (flows && flows.nation === nation && flows.week === wk && flows.rev === rev) return flows;
  const net = new Map<number, number>(), m = middleOf(nation); let up = 0, down = 0;
  for (const pid of provincesOf(nation)) { const p = provinces().get(pid); if (!p || p.isSea || !(p.data.population > 0)) continue; const n = (peopleOf(pid) * (drawOf(p) + G.follow * scoreOf(pid) - 100 * G.peopleSettle * people[pid] - m.people)) / 5200; net.set(pid, n); if (n > 0) up += n; else down -= n; }
  return (flows = { nation, week: wk, rev, net, up, down });
}
export function movingOf(pid: number): Moving {
  const p = provinces().get(pid), none: Moving = { net: 0, with: [], keep: [] }; if (!p?.nationId || p.isSea) return none;
  const f = flowsOf(p.nationId), net = f.net.get(pid) ?? 0, at = p.centroid, list: { pid: number; n: number }[] = []; let sum = 0;
  // those who leave go where people come to, the nearer the likelier; and the other way round
  for (const [q, n] of f.net) if (q !== pid && n * net < 0 && at) { const c = provinces().get(q)!.centroid!, far = Math.hypot(Math.min(Math.abs(c[0] - at[0]), 2 * Math.PI - Math.abs(c[0] - at[0])), c[1] - at[1]), w = Math.abs(n) * Math.exp(-15 * far); list.push({ pid: q, n: w }); sum += w; }
  const best = list.sort((a, b) => b.n - a.n || a.pid - b.pid).slice(0, 3).map((x) => ({ pid: x.pid, n: (Math.abs(net) * x.n) / Math.max(1e-9, sum) }));
  const pop = Math.max(1, p.data.population), lv = mergeLevels(baseInfra(p, devIndex(perCapitaFor(p.nationId))), useEconomyStore.getState().built[pid]), dp = developmentIndex().provinces.get(pid);
  const keep = net >= 0 ? [] : ([[(dp?.jobs ?? 0) / pop < 0.02, 'Work: a factory or a mine'], [servedBy(pid, ['LIF-01'], pop) < 0.5, 'A school'], [servedBy(pid, ['CIV-01'], pop) < 0.5, 'A hospital'], [servedBy(pid, ['SOC-01', 'SOC-02', 'SOC-04', 'SOC-05'], pop) < 0.5, 'New homes'], [lv.infrastructure < 3 && !linksAt(pid), 'A better road to its neighbours'], [usePoliticsStore.getState().unrestOf(p) > G.calm.from, 'Calm']] as [boolean, string][]).filter((x) => x[0]).map((x) => x[1]);
  return { net, with: best, keep };
}
