/** Dams (docs/SPEC_DOMINATION.md 8.5): where one can stand, who has to move, the lake that rises behind it, and what happens when the wall goes. The wall itself is a building like any other
 *  (store/buildings): it is paid for, hit, knocked out and repaired by the same rules. What is under water is read by everybody from sim/dams. */
import { die, zonePeople } from '@/store/census';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { DAM, damSize, floodReach, type HomeKind } from '@/config/dams';
import { INSTALLATION_LABEL } from '@/config/installations';
import { wonderOn } from '@/config/landmarks';
import type { Bag, StockId } from '@/config/stockpiles';
import { TURN_DAYS } from '@/config/stockpiles';
import { turnsText } from '@/lib/turnText';
import { zoneProvince } from '@/config/zones';
import { gameDate } from '@/lib/format';
import { homeless } from '@/sim/homeless';
import { damAtWall, damOfBasin, damPlace, damPlaces, damWork, homesOn, mudUntil, type DamPlace } from '@/sim/dams';
import { stockToBuild } from '@/sim/developments';
import { isSovereign } from '@/sim/sovereignty';
import { statecraft } from '@/sim/statecraftChannel';
import { isActive, unitName } from '@/sim/units';
import { isLake, zoneById, zonesOf, type Zone } from '@/sim/zones';
import { baseZones } from '@/store/baseZones';
import { developmentsAt, drown, hitBuilding, siteById, sitesCoded, useBuildingStore } from '@/store/buildings';
import { useDams, type Dam } from '@/store/damState';
import { depositOn } from '@/store/deposits';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { spendBag } from '@/store/stockpiles';
import { controllerOf, publishInfra, useUnitStore } from '@/store/unitStore';
import { civiliansKilled } from '@/store/warfare';
import { askMore } from '@/store/works';
import { useWorldStore } from '@/store/worldStore';
import { standsOn } from '@/store/zoneStrike';

const now = () => useSimStore.getState().gameHours, S = () => useDams.getState(), prov = (pid: number) => useWorldStore.getState().provinces.get(pid);
const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
const tell = (severity: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL', headline: string, detail: string, category: 'ECONOMIC' | 'MILITARY' = 'ECONOMIC') => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category, severity, headline, detail });
const put = (d: Dam) => useDams.setState((s) => ({ dams: { ...s.dams, [d.place]: d } }));
export const damNow = (place: number): Dam | undefined => S().dams[place];
/** The great ones by their own names, the rest by their province; where one province has two places, the river tells them apart. */
export const damName = (p: DamPlace): string => { if (p.real) return /dam$/i.test(p.name) ? p.name : `${p.name} dam`; const pid = zoneProvince(p.wall), at = (prov(pid)?.name ?? p.name).split(',')[0]; return `${at} dam${damPlaces().some((q) => q !== p && !q.real && zoneProvince(q.wall) === pid) && p.river ? ` on the ${p.river}` : ''}`; };

/* ---- before it is built --------------------------------------------------------------------------------------------------- */

/** The people who live on a zone today. */
export const peopleOn = (z: Zone): number => Math.round(zonePeople(z.id));
export interface Drowned { people: number; /** What stands there, in words. */ buildings: string[]; /** Raw ground that is lost, and what can still be reached from the water. */ lost: string[]; kept: string[]; back: Bag; /** Whoever must leave first. */ units: string[]; bases: string[] }
/** What goes under. */
export function drowned(p: DamPlace): Drowned {
  const out: Drowned = { people: 0, buildings: [], lost: [], kept: [], back: {}, units: [], bases: [] }, units = useUnitStore.getState().units;
  for (const id of p.basin) {
    const z = zoneById(id); if (!z) continue; out.people += peopleOn(z);
    for (const d of developmentsAt(z.p)) if (d.zone === id && d.code && d.id.includes('#')) { out.buildings.push(d.kind); for (const [k, v] of Object.entries(stockToBuild(d.code))) out.back[k as StockId] = (out.back[k as StockId] ?? 0) + v! * DAM.back; }
    const raw = depositOn(z.p, id)?.res; if (raw) (raw === 'oil' || raw === 'gas' ? out.kept : out.lost).push(raw);
    for (const b of baseZones(z.p)) if (b.zone === id) out.bases.push(INSTALLATION_LABEL[b.kind]);
    for (const u of units) if (u.location === z.p && u.strength > 0 && isActive(u) && standsOn(u, z)) out.units.push(unitName(u));
  }
  return out;
}
/** Zones that can take in those who must move: ours, dry, free, not in a valley a lake may fill nor at the foot of the wall. The town itself can grow a suburb. */
export function homeChoices(p: DamPlace, nation = controllerOf(zoneProvince(p.wall)) ?? ''): Zone[] {
  const near = new Set([zoneProvince(p.wall), ...p.basin.map(zoneProvince)]), out: Zone[] = [];
  const take = (pid: number) => { if (controllerOf(pid) !== nation || prov(pid)?.nationId !== nation) return; const busy = new Set([...developmentsAt(pid).map((d) => d.zone), ...baseZones(pid).map((b) => b.zone)]);
    for (const z of zonesOf(pid)) if (z.g.includes('urban') || (!isLake(z) && !busy.has(z.id) && z.id !== p.wall && !damOfBasin(z.id) && !damAtWall(z.id) && !wonderOn(z.id) && !homesOn(z.id) && mudUntil(z.id) <= now())) out.push(z); };
  for (const pid of near) take(pid);
  if (out.length < DAM.homesMost) for (const pid of new Set([...near].flatMap((q) => zonesOf(q).flatMap((z) => z.nb.map(zoneProvince))))) if (!near.has(pid)) take(pid);
  return out.sort((a, b) => Number(!!depositOn(a.p, a.id)) - Number(!!depositOn(b.p, b.id)) || Math.hypot(a.c[0] - p.at[0], a.c[1] - p.at[1]) - Math.hypot(b.c[0] - p.at[0], b.c[1] - p.at[1]) || a.id - b.id);
}
export const homesNeeded = (people: number, choices: number): number => (people < 500 ? 0 : Math.max(1, Math.min(DAM.homesMost, choices, Math.ceil(people / DAM.perHome))));
/** What so many people make of a zone. */
export const homeWord = (z: Zone, people: number): string => (z.g.includes('urban') ? `a suburb of ${z.n ?? 'the town'}` : people < 30_000 ? 'a village' : people < 120_000 ? 'a settlement' : 'a new town');
export const homesCost = (people: number, kind: HomeKind): number => people * DAM.homes[kind].each;

/** Why no wall can go up here today, or null. */
function wallWhyNot(wall: number): string | null {
  const p = damAtWall(wall); if (!p) return 'No dam can stand here';
  const d = damNow(p.id); if (d) return d.phase === 'draining' ? 'The old lake is still running out' : 'A dam stands here';
  const holder = controllerOf(zoneProvince(wall)), other = p.basin.find((z) => controllerOf(zoneProvince(z)) !== holder || prov(zoneProvince(z))?.nationId !== holder);
  if (prov(zoneProvince(wall))?.nationId !== holder) return 'Not on occupied land';
  if (other !== undefined) return `The valley behind it is not all ours: ${prov(zoneProvince(other))?.name}`;
  const mud = p.basin.find((z) => mudUntil(z) > now()); if (mud) return 'The valley is still mud';
  const base = p.basin.flatMap((z) => baseZones(zoneProvince(z)).filter((b) => b.zone === z))[0]; if (base) return `Our ${INSTALLATION_LABEL[base.kind].toLowerCase()} stands in the valley: it would drown`;
  if (p.basin.some((z) => homesOn(z))) return 'People we moved before live in the valley';
  return null;
}

/* ---- it is begun ---------------------------------------------------------------------------------------------------------- */

/** What the player settled in the window, for the wall that is begun next; whoever settles nothing gets the nearest zones and good homes if they can afford them. */
let settled: { wall: number; homes: number[]; kind: HomeKind } | null = null;
export const settleHomes = (wall: number, homes: number[], kind: HomeKind): void => { settled = { wall, homes, kind }; };
function begun(site: string, wall: number, nation: string): void {
  const p = damAtWall(wall); if (!p) return; const under = drowned(p), mine = settled?.wall === wall ? settled : null, all = homeChoices(p, nation), need = homesNeeded(under.people, all.length); settled = null;
  const homes = mine?.homes.length ? mine.homes : all.slice(0, need).map((z) => z.id), kind: HomeKind = mine?.kind ?? (nation === playerActor() || homesCost(under.people, 'good') < (BUILDING_BY_CODE.get(DAM.code)?.cost ?? 0) * damSize(p.gw) ? 'good' : 'poor');
  askMore(site, homesCost(under.people, kind));
  put({ place: p.id, site, nation, phase: 'raising', wet: 0, at: now(), homes, people: homes.length ? under.people : 0, kind, since: now() });
}

/* ---- the lake rises, and falls -------------------------------------------------------------------------------------------- */

/** How many of its people have left: they go while the wall is built, and are all gone before it is finished. */
export function movedShare(d: Dam): number { if (d.phase !== 'raising') return 1; const s = siteById(d.site); return s ? Math.min(1, ((now() - s.since) / Math.max(1, s.doneAt - s.since)) * 1.25) : 1; }
/** Turns until the lake is full, once the wall stands. */
export const fillTurns = (p: DamPlace, d?: Dam): number => DAM.fillTurns * (p.basin.length - (d?.wet ?? 0));

/** Once a turn. */
export function damTurn(h: number): void {
  const s = S(), me = playerActor(); useDams.setState({ hour: h });
  water(h);
  for (const d of Object.values(s.dams)) {
    const p = damPlace(d.place); if (!p) continue; const site = siteById(d.site), us = controllerOf(zoneProvince(p.wall)) ?? d.nation;
    if (d.phase === 'draining') { drain(d, p, h); continue; }
    // given up before the wall stood: nobody has to leave
    if (!site) { if (d.phase === 'raising') useDams.setState((x) => { const { [d.place]: _, ...dams } = x.dams; return { dams }; }); else put({ ...d, phase: 'draining' }); continue; }
    if (d.phase === 'full' || h < site.doneAt) continue;
    if (d.phase === 'raising') { const gone = drowned(p), back = gone.back; if (!d.homes.length) for (const z of p.basin) homeless.lost({ pid: zoneProvince(z), n: zonePeople(z), cause: 'dam', zone: z }); if (Object.keys(back).length) spendBag(d.nation, Object.fromEntries(Object.entries(back).map(([k, v]) => [k, -v!])) as Bag, 'Taken down before the water came'); put({ ...d, phase: 'filling', at: h }); if (us === me) tell('INFO', `The wall of the ${damName(p)} stands`, `The valley is empty. The lake is full in ${fillTurns(p)} turns, and the Power grows with it.`); continue; }
    if (h - d.at < DAM.fillTurns * TURN_DAYS * 24) continue;
    const next = p.basin[d.wet], z = zoneById(next)!, who = useUnitStore.getState().units.find((u) => u.location === z.p && u.strength > 0 && isActive(u) && standsOn(u, z)), base = baseZones(z.p).find((b) => b.zone === next);
    const held = who ? `${unitName(who)} of ${nm(who.nation)} stands in the valley.` : base ? `The ${INSTALLATION_LABEL[base.kind].toLowerCase()} is still there.` : '';
    if (held) { if (d.held !== held) { put({ ...d, held }); if (us === me) tell('MEDIUM', `The lake of the ${damName(p)} cannot rise`, `${held} The water waits until the valley is empty.`); } continue; }
    const wet = d.wet + 1, full = wet >= p.basin.length, { held: _, ...rest } = d; put({ ...rest, wet, at: h, phase: full ? 'full' : 'filling' }); drown(next);
    if (full && us === me) tell('INFO', `The lake behind the ${damName(p)} is full`, `It makes ${p.gw} GW now. Boats can fish on it.`);
  }
}
/** The water runs out, a zone a turn, the highest ground first. */
function drain(d: Dam, p: DamPlace, h: number): void {
  const wet = Math.max(0, d.wet - 1), zone = p.basin[d.wet - 1];
  if (zone !== undefined) { drown(zone); useDams.setState((s) => ({ mud: { ...s.mud, [zone]: h + DAM.mud } })); }
  if (wet > 0) return put({ ...d, wet, at: h });
  useDams.setState((x) => { const { [d.place]: _, ...dams } = x.dams; return { dams }; });
  if ((controllerOf(zoneProvince(p.wall)) ?? d.nation) === playerActor()) tell('INFO', `The lake of the ${damName(p)} is gone`, 'Mud is left of it. It can be farmed and built on again in two years, and what lies under it can be dug.');
}

/** What a dam is doing, in one line for its card. */
export function damWords(d: Dam, h = useSimStore.getState().gameHours): string {
  const p = damPlace(d.place)!, of = p.basin.length, left = Math.max(1, (of - d.wet) * DAM.fillTurns - Math.floor((h - d.at) / (TURN_DAYS * 24)));
  if (d.phase === 'raising') return `The wall is being built and ${Math.round(d.people).toLocaleString('en-US')} people move out. Then the lake needs ${turnsText(of * DAM.fillTurns)} to fill.`;
  if (d.phase === 'draining') return 'The wall is broken and the lake runs out.';
  if (d.phase === 'full') return `The lake is full. ${p.gw} GW when it works at full strength.`;
  return d.held ?? `The lake rises: ${d.wet} of ${of} zones, full in ${turnsText(left)}.`;
}
/** What breaking the wall on this zone would do below it, for whoever aims at it. Null while there is no water behind it. */
export function floodIf(wall: number): FloodPlan | null { const p = damAtWall(wall), d = p && damNow(p.id); return p && d && d.wet > 0 && d.phase !== 'draining' ? floodPlan(p, d.wet / p.basin.length) : null; }

/** The wall lets go: what the building's own rules call destroyed. */
function fell(wall: number, h: number): void {
  const p = damAtWall(wall), d = p && damNow(p.id); if (!p || !d || d.phase === 'draining') return;
  if (d.phase === 'raising' || d.wet === 0) { useDams.setState((x) => { const { [d.place]: _, ...dams } = x.dams; return { dams }; }); return; }
  put({ ...d, phase: 'draining' }); flood(p, d.wet / p.basin.length, h);
}
export interface FloodPlan { zones: Zone[]; dead: number; people: number }
/** The zones a flood runs through and those who would die, for whoever thinks of breaking it. */
export function floodPlan(p: DamPlace, share = 1): FloodPlan {
  const zones = p.down.slice(0, Math.max(1, Math.round(floodReach(p.gw) * share))).map((id) => zoneById(id)).filter((z): z is Zone => !!z && !isLake(z)), on = zones.map(peopleOn);
  return { zones, people: Math.round(on.reduce((a, b) => a + b, 0)), dead: Math.round(on.reduce((n, v, i) => n + v * DAM.flood.dead * share * force(i, zones.length), 0)) };
}
const force = (i: number, n: number) => 1 - i / (n + 1);
function flood(p: DamPlace, share: number, h: number): void {
  const F = DAM.flood, { zones } = floodPlan(p, share), by = damWork.striker, me = playerActor(), owner = controllerOf(zoneProvince(p.wall)) ?? prov(zoneProvince(p.wall))?.nationId ?? '', dead = new Map<string, number>(), hurt = new Map<string, number>(); let infra = { ...useUnitStore.getState().infra };
  zones.forEach((z, i) => {
    const f = force(i, zones.length) * share, nation = prov(z.p)?.nationId ?? '';
    dead.set(nation, (dead.get(nation) ?? 0) + die(z.p, peopleOn(z) * F.dead * f, 'flood', z.id));
    for (const u of useUnitStore.getState().units) if (u.location === z.p && u.strength > 0 && isActive(u) && standsOn(u, z)) hurt.set(u.id, Math.max(hurt.get(u.id) ?? 0, F.unit * f));
    for (const x of developmentsAt(z.p)) if (x.zone === z.id) hitBuilding(x.id, 'flood', h, F.building * f);
    infra = { ...infra, [`${z.p}:RAIL`]: { health: 0.2, until: h + F.roads } };
  });
  useUnitStore.setState((s) => ({ infra, rev: s.rev + 1, units: s.units.map((u) => { const l = hurt.get(u.id); return l ? { ...u, strength: Math.max(0.05, u.strength * (1 - l)) } : u; }) })); publishInfra(infra);
  const all = [...dead.values()].reduce((a, b) => a + b, 0), hit = [...dead.keys()].filter(Boolean), where = `${zones.length} zones down the ${p.river || 'river'}`;
  for (const z of zones) homeless.lost({ pid: z.p, n: peopleOn(z) * F.flee * share, cause: 'flood', zone: z.id });
  if (by && by !== owner) {
    const d = useDiplomacyStore.getState(); for (const n of hit) if (n !== by) civiliansKilled(by, n, dead.get(n)!);
    d.applyDeltas([...useWorldStore.getState().nations.keys()].filter((n) => n !== by && isSovereign(n)), by, F.opinion); statecraft().shame(by, F.infamy);
    for (const n of new Set([owner, ...hit])) if (n && n !== by) { d.applyDelta(n, by, F.owner); d.addCasusBelli(n, by, `Breaking the ${damName(p)}`, 'attacked'); }
  }
  const count = all.toLocaleString('en-US'), ours = hit.includes(me ?? '') || owner === me;
  tell(ours || by === me ? 'CRITICAL' : 'MEDIUM', `The ${damName(p)} has burst`, `${by && by !== owner ? `${by === me ? 'We' : nm(by)} broke it. ` : ''}The flood runs over ${where}: about ${count} people are dead, and ${ours ? 'our ' : ''}roads and buildings there are wrecked.${by === me ? ' The world is horrified.' : ''}`, 'MILITARY');
}
/** The desert a desalination plant waters: the nearest free desert zone of its province can be farmed from the day it opens, for as long as it stands. */
function water(h: number): void {
  const plants = sitesCoded('CIV-09'), had = S().watered, next: Record<string, number> = {};
  for (const x of plants) {
    if (h < x.doneAt || x.zone === undefined) continue; if (had[x.id] !== undefined) { next[x.id] = had[x.id]; continue; }
    const at = zoneById(x.zone), busy = new Set([...developmentsAt(x.pid).map((d) => d.zone), ...baseZones(x.pid).map((b) => b.zone), ...Object.values(had), ...Object.values(next)]); if (!at) continue;
    const z = zonesOf(x.pid).filter((q) => (q.t === 'DESERT' || q.t === 'STEPPE') && !q.g.includes('urban') && !isLake(q) && !busy.has(q.id) && !depositOn(q.p, q.id) && !wonderOn(q.id)).sort((a, b) => Number(b.t === 'DESERT') - Number(a.t === 'DESERT') || Math.hypot(a.c[0] - at.c[0], a.c[1] - at.c[1]) - Math.hypot(b.c[0] - at.c[0], b.c[1] - at.c[1]) || a.id - b.id)[0];
    if (!z) continue; next[x.id] = z.id; if (x.nation === playerActor()) tell('INFO', `The desert in ${prov(x.pid)?.name} can be farmed`, 'Water from the desalination plant reaches it. A wheat farm can stand there now.');
  }
  if (Object.keys(next).length !== Object.keys(had).length || Object.keys(next).some((k) => next[k] !== had[k])) useDams.setState({ watered: next });
}

/* ---- the first day -------------------------------------------------------------------------------------------------------- */

/** The great dams of the real world stand from the first turn, with their lakes. Their Power is in their country's own stations already. */
export function ensureDams(): void {
  if (now() >= TURN_DAYS * 24 || Object.keys(S().dams).length) return; const dams: Record<number, Dam> = {}, def = BUILDING_BY_CODE.get(DAM.code)!, t = now(); let { seq } = useBuildingStore.getState(); const sites = { ...useBuildingStore.getState().sites };
  for (const p of damPlaces()) {
    if (!p.real) continue; const pid = zoneProvince(p.wall), nation = prov(pid)?.nationId; if (!nation) continue; const id = `${pid}:${DAM.code}#${++seq}`;
    sites[pid] = [...(sites[pid] ?? []), { id, code: DAM.code, pid, nation, since: t, doneAt: t, zone: p.wall, cost: def.cost * damSize(p.gw), days: def.days, seed: true }];
    dams[p.id] = { place: p.id, site: id, nation, phase: 'full', wet: p.basin.length, at: t, homes: [], people: 0, kind: 'good', since: t };
  }
  useBuildingStore.setState({ seq, sites }); useDams.setState({ dams, hour: t });
}
/** Every place in a country where a dam could still go up, for the map and for the others. */
export const freePlaces = (nation: string): DamPlace[] => damPlaces().filter((p) => controllerOf(zoneProvince(p.wall)) === nation && !wallWhyNot(p.wall));
damWork.whyNot = wallWhyNot; damWork.free = freePlaces; damWork.begun = begun; damWork.fell = fell; damWork.first = ensureDams;
