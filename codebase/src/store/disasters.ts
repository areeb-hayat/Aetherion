/**
 * DISASTERS (docs/SPEC_DOMINATION.md 14C.2, config/disasters). Once a turn every country may be struck: how likely depends on the season and on what kind of ground it has, and where on the ground itself. What is lost is what
 * stands there: the people of the zones that are hit (store/census), their buildings (store/buildings), their fields and roads (sim/hazards), the province's output. What we do about it is judged when it is over.
 */
import { DISASTER as D, DISASTERS, DISASTER_KINDS, FAULTS, STORM_SEAS, VOLCANOES, type DisasterKind } from '@/config/disasters';
import { compact, gameDate } from '@/lib/format';
import { domainOfType, isActive, unitName, type Unit } from '@/sim/units';
import { work } from '@/sim/buildingChannel';
import { neighbours } from '@/sim/graph';
import { homeless as roofless } from '@/sim/homeless';
import { provinceCoastal } from '@/sim/geography';
import { portCell } from '@/sim/naval';
import { nationLedger } from '@/sim/nationLedger';
import { unit } from '@/sim/people';
import { dayOf, rainy, seasonWord, snowOn, spotOf, warmthOf } from '@/sim/seasons';
import { hasNoGovernment, isSovereign } from '@/sim/sovereignty';
import { isLake, zonesOf, type Zone } from '@/sim/zones';
import { spendTreasury } from '@/engine/engineSingleton';
import { perCapitaFor } from '@/sim/economy';
import { aiPay, aiReceive } from '@/store/aiTreasury';
import { hitBuilding, repair, useBuildingStore } from '@/store/buildings';
import { die, peopleByZone } from '@/store/census';
import { disasterById, landsOf, useDisasters, type AnswerId, type Disaster } from '@/store/disasterState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { deed } from '@/store/home';
import { WORK } from '@/config/buildingWork';
import { workingAt } from '@/store/buildingWork';
import { useNotificationStore } from '@/store/notificationStore';
import { isHarsh } from '@/store/peoples';
import { usePoliticsStore } from '@/store/politicsStore';
import { madeIn, shakeAll } from '@/store/provinceLife';
import { knows } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { bagShort, spendBag } from '@/store/stockpiles';
import { useTimeline } from '@/store/timeline';
import { battleAt } from '@/store/landWar';
import { controllerOf, unitsOf } from '@/store/unitStore';
import { useWorldEvents } from '@/store/worldEvents';
import { provincesOf, useWorldStore } from '@/store/worldStore';

const WEEK = 168, S = () => useDisasters.getState(), get = (pid: number) => useWorldStore.getState().provinces.get(pid), me = () => playerActor() ?? '', now = () => useSimStore.getState().gameHours;
const name = (pid: number) => get(pid)?.name ?? 'a province', nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, two = (t: readonly [number, number], big: 0 | 1) => t[big], clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const put = (id: string, x: Partial<Disaster>): void => useDisasters.setState((s) => ({ list: s.list.map((d) => (d.id === id ? { ...d, ...x } : d)) }));
const news = (d: Disaster, severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', headline: string, detail: string, h: number): void => useNotificationStore.getState().push({ id: `disaster:${d.id}:${headline.length}`, gameDate: gameDate(h), category: 'DOMESTIC', kind: 'home', severity, headline, detail, pid: d.pid, about: [d.nation] } as never);
const round = (v: number): number => { const s = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1); return Math.round(v / s) * s; };
const devOf = (n: string): number => nationLedger(n)?.development ?? 0.5;

/* ---- where and when it can be ---------------------------------------------------------------------------------------------------------------------- */

const STEEP = new Set(['HILLS', 'HIGHLANDS', 'MOUNTAINS', 'ALPINE']), WOOD: Record<string, number> = { FOREST: 1, SAVANNA: 0.9, TAIGA: 0.5, RAINFOREST: 0.15, STEPPE: 0.3, GRASSLAND: 0.25, HILLS: 0.4 }, DRY: Record<string, number> = { STEPPE: 1, SAVANNA: 1, DESERT: 0.8, GRASSLAND: 0.45, HILLS: 0.35 };
/** What of it never changes: the ground, the faults, the rivers, the coast. */
interface Ground { quake: number; volcano: number; river: number; steep: number; wood: number; dry: number; seas: number[] }
const grounds = new Map<number, Ground>(); let mapOf = -1;
const gap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
function toLine(lat: number, lon: number, line: readonly (readonly [number, number])[]): number {
  const k = Math.cos((lat * Math.PI) / 180); let best = 1e9;
  for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]]; let dx = b[0] - a[0]; if (dx > 180) dx -= 360; if (dx < -180) dx += 360; let px = lon - a[0]; if (px > 180) px -= 360; if (px < -180) px += 360; const vx = dx * k, vy = b[1] - a[1], ux = px * k, uy = lat - a[1], t = clamp((ux * vx + uy * vy) / (vx * vx + vy * vy || 1)); best = Math.min(best, Math.hypot(ux - vx * t, uy - vy * t)); }
  return best;
}
function groundIn(pid: number): Ground {
  const n = useWorldStore.getState().provinceCount; if (n !== mapOf) { mapOf = n; grounds.clear(); }
  let g = grounds.get(pid); if (g) return g; const p = get(pid)!, s = spotOf(p.centroid!), zs = zonesOf(pid).filter((z) => !isLake(z)), share = (of: (z: Zone) => number) => zs.reduce((t, z) => t + of(z), 0) / Math.max(1, zs.length);
  const fault = Math.min(...FAULTS.lines.map((l) => toLine(s.lat, s.lon, l))), fire = Math.min(...VOLCANOES.map(([x, y]) => Math.hypot(gap(x, s.lon) * Math.cos((y * Math.PI) / 180), y - s.lat)));
  g = { quake: clamp(1 - fault / FAULTS.wide), volcano: fire < 1.4 ? 1 - fire / 2 : 0, river: Math.min(1, share((z) => (z.g.includes('river') ? 1 : 0)) * 2.5), steep: share((z) => (STEEP.has(z.t) ? 1 : 0)), wood: share((z) => WOOD[z.t] ?? 0), dry: share((z) => DRY[z.t] ?? 0),
    seas: provinceCoastal(p) ? STORM_SEAS.flatMap(({ box: [w, so, e, no] }, i) => (s.lon >= w && s.lon <= e && s.lat >= so && s.lat <= no ? [i] : [])) : [] };
  grounds.set(pid, g); return g;
}
/** What is the same for a whole country this turn: its dams, and how well it stands against fevers. */
let lands = { h: -1, sites: null as unknown, of: new Map<string, { dams: Set<number>; hospitals: Set<number>; fever: number }>() };
function ofLand(n: string, h: number): { dams: Set<number>; hospitals: Set<number>; fever: number } {
  const { sites } = useBuildingStore.getState(); if (lands.h !== h || lands.sites !== sites) lands = { h, sites, of: new Map() };
  let x = lands.of.get(n); if (!x) lands.of.set(n, (x = { dams: new Set(workingAt(n, WORK.dam.code)), hospitals: new Set(workingAt(n, WORK.hospital.code)), fever: clamp(1.45 - devOf(n), 0.05) * (1 - Math.min(0.7, work.duty(n, 'fever'))) })); return x;
}
/** How much a place calls for it now, 0 (it cannot be) to 1. */
export function hazardAt(kind: DisasterKind, pid: number, h: number): number {
  const p = get(pid); if (!p?.centroid || p.isSea) return 0; const g = groundIn(pid), s = spotOf(p.centroid), a = Math.abs(s.lat), word = seasonWord(s.lat, h);
  switch (kind) {
    case 'flood': return !rainy(s.lat, h) || !g.river ? 0 : g.river * (a < 32 ? 1 : 0.6) * (ofLand(p.nationId, h).dams.has(pid) ? WORK.dam.floods : 1);
    case 'storm': { const month = Math.floor(dayOf(h) / 30) + 1; return g.seas.some((i) => STORM_SEAS[i].months.includes(month)) ? 1 : 0; }
    case 'drought': return a > 50 || p.data.population < 1e5 ? 0 : g.dry * (word === 'Summer' || (word === 'Dry season' && warmthOf(pid, h) > 24) ? 1 : 0);
    case 'wildfire': return word === 'Summer' ? g.wood * (a < 45 ? 1 : 0.5) : word === 'Dry season' ? g.wood * 0.6 : 0;
    case 'blizzard': { const v = snowOn('GRASSLAND', warmthOf(pid, h)); return v > 0.6 ? v : 0; }
    case 'quake': return g.quake; case 'volcano': return g.volcano;
    case 'slide': return rainy(s.lat, h) && a < 50 ? g.steep : 0;
    case 'fever': return clamp(p.data.population / 6e6) * ofLand(p.nationId, h).fever * (ofLand(p.nationId, h).hospitals.has(pid) ? WORK.hospital.fever : 1) * (word === 'Winter' || word === 'Rainy season' ? 1 : 0.4);
  }
}
/** The zones it hits, in the order it reaches them. */
function zonesFor(kind: DisasterKind, pid: number, most: number, key: string): number[] {
  const all = zonesOf(pid).filter((z) => !isLake(z)), fit = all.filter((z) => (kind === 'flood' ? z.g.includes('river') : kind === 'slide' ? STEEP.has(z.t) : kind === 'wildfire' ? (WOOD[z.t] ?? 0) > 0.2 : kind === 'fever' ? z.g.includes('urban') : true));
  return fit.map((z) => ({ z: z.id, k: unit(key, z.id) - (z.g.includes('urban') && kind !== 'wildfire' ? 0.25 : 0) })).sort((a, b) => a.k - b.k).slice(0, most).map((x) => x.z);
}
/** The provinces of the same country beside it that it goes on to: a storm inland, the rest where the ground is alike. */
function reachOf(kind: DisasterKind, pid: number, most: number, h: number, key: string): number[] {
  const n = get(pid)!.nationId, out: number[] = [], seen = new Set([pid]); let edge = [pid];
  while (out.length < most && edge.length) {
    const next = edge.flatMap((p) => [...neighbours(p)]).filter((q) => !seen.has(q) && get(q)?.nationId === n && !get(q)!.isSea && (kind === 'storm' || kind === 'quake' || kind === 'volcano' || hazardAt(kind, q, h) > 0.15)); if (!next.length) break;
    const sorted = [...new Set(next)].map((q) => ({ q, k: unit(key, q) + (kind === 'storm' && provinceCoastal(get(q)!) ? 0.5 : 0) })).sort((a, b) => a.k - b.k); for (const { q } of sorted) { seen.add(q); if (out.length < most) out.push(q); } edge = [sorted[0].q];
  }
  return out;
}

/** What provinces lose or win back in output: written down at once, or, while the turn is reckoned, all together at its end. */
let due: Map<number, number> | null = null;
const jolt = (pid: number, by: number): void => { if (due) due.set(pid, (due.get(pid) ?? 0) + by); else shakeAll([[pid, by]]); };
function together(run: () => void): void { if (due) return run(); due = new Map(); try { run(); } finally { const all = due; due = null; shakeAll(all); } }

/* ---- it comes, it strikes ------------------------------------------------------------------------------------------------------------------------- */

export const seenComing = (n: string): boolean => knows(n, 'satellites');
/** It begins there: at once, or a turn from now when it is seen coming. */
export function begin(kind: DisasterKind, pid: number, h: number, big: 0 | 1, ahead?: boolean): Disaster | null {
  const p = get(pid), x = DISASTERS[kind]; if (!p?.nationId || p.isSea) return null; const id = `${kind}${pid}@${Math.floor(h / WEEK)}`; if (disasterById(id)) return null;
  const zones = zonesFor(kind, pid, two(x.zones, big), id); if (!zones.length) return null; const warned = ahead ?? (!!x.seen && seenComing(p.nationId)), from = warned ? h + WEEK : h, reach = reachOf(kind, pid, two(x.reach, big), h, id);
  const c = p.centroid!, cell = kind === 'storm' ? portCell(pid) : null, mid = cell !== null ? get(cell)?.centroid ?? null : null, l = mid ? Math.hypot(mid[0] - c[0], mid[1] - c[1]) || 1 : 1;
  const d: Disaster = { id, kind, big, nation: p.nationId, pid, reach, zones, from, until: from + two(x.turns, big) * WEEK, people: 0, dead: 0, rest: 0, homeless: 0, out: 0, hit: [], done: {}, ...(mid ? { sea: [c[0] + ((mid[0] - c[0]) / l) * 0.12, c[1] + ((mid[1] - c[1]) / l) * 0.12] as [number, number] } : {}) };
  useDisasters.setState((s) => ({ list: [...s.list.filter((y) => !y.over || y.nation === me()).slice(-80), d], last: { ...s.last, [d.nation]: h } }));
  if (warned) { if (d.nation === me()) news(d, 'HIGH', `${x.label} coming to ${name(pid)}`, `We see it a turn ahead. There is time to bring people out.`, h); } else together(() => strike(id, h));
  return disasterById(id) ?? null;
}
function strike(id: string, h: number): void {
  const d = disasterById(id); if (!d || d.struck) return; const x = DISASTERS[d.kind], poor = D.poor + (1 - D.poor) * clamp(devOf(d.nation)); let people = 0, dead = 0, rest = 0, homeless = 0, out = 0; const hit: string[] = [];
  put(id, { struck: true });
  landsOf(d).forEach((pid, i) => {
    const part = i ? D.beside ** (d.kind === 'drought' ? 0.4 : i) : 1, zones = i ? zonesFor(d.kind, pid, Math.ceil(two(x.zones, d.big) / 2), `${id}|${pid}`) : d.zones, by = peopleByZone(pid), who = controllerOf(pid), spared = (x.ready.includes('dead') ? 1 - work.duty(who, 'dead', pid) : 1) * (x.ready.includes('dike') ? 1 - work.duty(who, 'dike', pid) : 1);
    for (const z of zones) {
      const n = by.get(z) ?? 0; people += n; homeless += n * two(x.homeless, d.big) * part * spared;
      if (!x.slow) { const die_ = n * two(x.dead, d.big) * part * poor * spared * (d.done.leave ? D.answers.leave.dead : 1); dead += die(pid, die_ * 0.6, 'disaster', z); rest += die_ * 0.4; }
    }
    if (x.blow[d.big] > 0) for (const s of useBuildingStore.getState().sites[pid] ?? []) if (s.zone !== undefined && zones.includes(s.zone) && unit(id, s.id) < 0.75) { const r = hitBuilding(s.id, 'disaster', h, two(x.blow, d.big) * part * (x.ready.includes('dike') ? 1 - work.duty(who, 'dike', pid) : 1)); if (r) hit.push(s.id); }
    const gone = two(x.out, d.big) * part * spared; if (!x.slow) jolt(pid, -gone); out += gone; usePoliticsStore.getState().addResentment(pid, D.anger * (d.big + 1) * part);
  });
  put(id, { people, dead, rest, homeless: Math.round(homeless), out, hit }); const now_ = disasterById(id)!, mine = d.nation === me();
  if (homeless >= 1) landsOf(d).forEach((q, i, l) => roofless.lost({ pid: q, n: homeless * (l.length === 1 ? 1 : i ? 0.4 / (l.length - 1) : 0.6), cause: 'disaster', why: id, zone: i ? undefined : d.zones[0] }));
  if (mine || d.big) news(now_, mine ? (d.big ? 'CRITICAL' : 'HIGH') : 'MEDIUM', titleOf(now_), wordsOf(now_), h);
  if (mine || d.big) useTimeline.getState().record({ at: h, links: [], detail: '', category: 'disaster', name: titleOf(now_), nations: [d.nation], pid: d.pid, summary: wordsOf(now_), importance: d.big ? 2 : 1 });
  if (!mine) theirAnswer(now_, h);
}
export const titleOf = (d: Disaster): string => `${DISASTERS[d.kind].a} in ${name(d.pid)}${d.nation === me() ? '' : `, ${nm(d.nation)}`}`;
export function wordsOf(d: Disaster): string {
  const x = DISASTERS[d.kind], l = [d.dead >= 1 ? `${compact(d.dead)} people have died` : '', d.homeless >= 1 ? `${compact(d.homeless)} lost their homes` : '', d.hit.length ? `${d.hit.length} building${d.hit.length === 1 ? ' is' : 's are'} damaged` : '', two(x.crops, d.big) > 0.1 ? `${Math.round(two(x.crops, d.big) * 100)}% of the fields give nothing` : ''].filter(Boolean);
  return `${x.says}${l.length ? ` ${l.join(', ')}.` : ''}`;
}

/* ---- what is done about it ------------------------------------------------------------------------------------------------------------------------- */

export interface Answer { id: AnswerId; label: string; says: string; price: string; cost: number; why: string | null; done: boolean }
const friends = (n: string): string[] => { const dip = useDiplomacyStore.getState(); return [...useWorldStore.getState().nations.keys()].filter((x) => x !== n && isSovereign(x) && dip.opinionOf(x, n) >= D.answers.ask.least && (nationLedger(x)?.gdp ?? 0) > 0).sort((a, b) => dip.opinionOf(b, n) - dip.opinionOf(a, n) || (a < b ? -1 : 1)).slice(0, D.answers.ask.most); };
const gift = (n: string) => round((nationLedger(n)?.gdp ?? 0) * D.answers.ask.share), foodFor = (d: Disaster): number => Math.max(1, Math.round((d.people / 1e6) * D.answers.food.perMillion * Math.max(1, (d.until - Math.max(d.from, now())) / WEEK)));
const costOf = (d: Disaster, id: AnswerId): number => (id === 'leave' ? round(landsOf(d).reduce((t, p) => t + madeIn(p), 0) * D.answers.leave.cost) : id === 'rebuild' ? round(d.homeless * perCapitaFor(d.nation) * 0.4 + landsOf(d).reduce((t, p) => t + madeIn(p), 0) * d.out * 0.12) : id === 'send' ? round((nationLedger(me())?.gdp ?? 0) * D.send.share) : 0);
/** The brigade that would go: in the province, or the nearest within two steps, that has nothing else to do. */
export function helperFor(d: Disaster): Unit | null {
  const at = new Map<number, number>(); let edge = landsOf(d); edge.forEach((p) => at.set(p, 0)); for (let i = 1; i < 3; i++) { edge = [...new Set(edge.flatMap((p) => [...neighbours(p)]))].filter((p) => !at.has(p)); edge.forEach((p) => at.set(p, i)); }
  return unitsOf(d.nation).filter((u) => domainOfType(u.type) === 'land' && isActive(u) && !u.order && at.has(u.location) && !battleAt(u.location) && !(S().held[u.id]?.until > now())).sort((a, b) => at.get(a.location)! - at.get(b.location)! || (a.id < b.id ? -1 : 1))[0] ?? null;
}
/** Everything we can do about it now, with its price and why not. */
export function answersTo(d: Disaster): Answer[] {
  const x = DISASTERS[d.kind], us = me(), a = D.answers, out: Answer[] = [], purse = useSimStore.getState().treasury, h = now(), add = (id: AnswerId, label: string, says: string, price: string, cost: number, why: string | null) => out.push({ id, label, says, price, cost, why: d.done[id] !== undefined ? null : d.over ? 'It is over' : why ?? (cost > purse ? 'The treasury cannot pay for it' : null), done: d.done[id] !== undefined });
  const paid = (id: AnswerId) => { const c = costOf(d, id); return [`$${compact(c)}`, c] as const; };
  if (d.nation !== us) { const [p, c] = paid('send'); add('send', 'Send help', `Money, tents and doctors for ${name(d.pid)}. They will remember it.`, p, c, useDiplomacyStore.getState().wars[[us, d.nation].sort().join('|')] ? 'We are at war with them' : null); return out; }
  if (!d.struck) { const [p, c] = paid('leave'); add('leave', 'Bring people out', `Buses and shelters before it comes: ${Math.round((1 - a.leave.dead) * 100)}% fewer will die.`, p, c, null); return out; }
  const u = d.done.army === undefined ? helperFor(d) : null; add('army', 'Send the army', u ? `${unitName(u)} digs, carries and guards. It cannot march meanwhile.` : 'Soldiers who dig, carry and guard.', `${a.army.turns} turns of one brigade`, 0, u ? null : 'No brigade of ours stands near with nothing else to do');
  const f = foodFor(d); add('food', 'Open the food stores', x.slow || d.kind === 'flood' ? 'Bread for those who have lost their fields.' : 'Bread and water for those who have lost everything.', `${compact(f * 1000)} tonnes of food`, 0, bagShort(us, { FOOD: f }));
  const who = d.done.ask === undefined ? friends(us) : []; add('ask', 'Ask our friends for help', who.length ? `${who.length === 1 ? nm(who[0]) : `${who.length} countries`} would send $${compact(who.reduce((t, n) => t + gift(n), 0))} in all. It brings us closer.` : 'Others send money and people.', 'Nothing', 0, who.length ? null : 'No country is friend enough to come');
  if (d.out > 0 || d.homeless > 0) { const [p, c] = paid('rebuild'); add('rebuild', 'Build it up again', `Homes for ${compact(d.homeless)} people${d.hit.length ? `, repairs begun on ${d.hit.length} building${d.hit.length === 1 ? '' : 's'}` : ''}, and ${Math.round(a.rebuild.back * 100)}% of what the province lost comes back.`, p, c, h >= d.from ? null : 'It has not struck yet'); }
  return out;
}
export function answer(id: string, what: AnswerId): { ok: boolean; reason?: string } {
  const d = disasterById(id), a = d && answersTo(d).find((x) => x.id === what); if (!d || !a) return { ok: false, reason: 'It is over' }; if (a.done) return { ok: false, reason: 'Done already' }; if (a.why) return { ok: false, reason: a.why };
  const h = now(), us = me(), calm = () => landsOf(d).forEach((p) => usePoliticsStore.getState().addResentment(p, -D.thanks)); if (a.cost) spendTreasury(a.cost, 'home');
  if (what === 'army') { const u = helperFor(d)!; useDisasters.setState((s) => ({ held: { ...s.held, [u.id]: { until: h + D.answers.army.turns * WEEK, pid: d.pid } } })); }
  if (what === 'food') spendBag(us, { FOOD: foodFor(d) }, `Bread for ${name(d.pid)}`);
  if (what === 'ask') { const who = friends(us); for (const n of who) { aiPay(n, gift(n)); useDiplomacyStore.getState().applyDelta(n, us, D.answers.ask.regard); } spendTreasury(-who.reduce((t, n) => t + gift(n), 0), 'home'); put(id, { helped: who }); }
  if (what === 'rebuild') { landsOf(d).forEach((p, i) => jolt(p, d.out * D.answers.rebuild.back * (i ? 0 : 1))); for (const b of d.hit) repair(b); }
  if (what === 'send') { aiReceive(d.nation, a.cost); useDiplomacyStore.getState().applyDelta(d.nation, us, D.send.regard * (d.big + 1)); put(id, { helped: [...(d.helped ?? []), us] }); }
  put(id, { done: { ...disasterById(id)!.done, [what]: h }, ...(what === 'rebuild' ? { homeless: 0 } : {}) }); if (what !== 'send') calm(); return { ok: true };
}
/** Others look after their own as well as they can, and rather less where nobody can vote them out. */
function theirAnswer(d: Disaster, h: number): void {
  const pays = costOf(d, 'rebuild'), done: Disaster['done'] = {}; if (unit(d.id, 'cares') < (isHarsh(d.nation) ? 0.35 : 0.8)) { done.army = h; done.food = h; if (aiPay(d.nation, pays)) { done.rebuild = h; jolt(d.pid, d.out * D.answers.rebuild.back); for (const b of d.hit) repair(b, d.nation); } landsOf(d).forEach((p) => usePoliticsStore.getState().addResentment(p, -D.thanks * Object.keys(done).length)); }
  if (d.big) for (const n of friends(d.nation).slice(0, 2)) if (n !== me()) { aiPay(n, gift(n)); aiReceive(d.nation, gift(n)); useDiplomacyStore.getState().applyDelta(n, d.nation, 3); }
  put(d.id, { done, ...(done.rebuild ? { homeless: 0 } : {}) });
}
function finish(d: Disaster): void {
  put(d.id, { over: true }); if (d.nation !== me()) return; const n = (['army', 'food', 'ask', 'rebuild', 'leave'] as const).filter((x) => d.done[x] !== undefined).length;
  if (n) deed(D.support * Math.min(3, n), `We helped after the ${DISASTERS[d.kind].label.toLowerCase()} in ${name(d.pid)}`); else { deed(-D.blamed, `Nobody came after the ${DISASTERS[d.kind].label.toLowerCase()} in ${name(d.pid)}`); landsOf(d).forEach((p) => usePoliticsStore.getState().addResentment(p, D.failed)); }
}

/* ---- the turn ---------------------------------------------------------------------------------------------------------------------------------------- */

/** Who still lies under it, who still hungers; an epidemic goes on to the next town. */
function goOn(d: Disaster, h: number, lie: Map<number, number>[]): void {
  const x = DISASTERS[d.kind], less = (d.done.army !== undefined ? D.answers.army.dead : 1) * (d.done.food !== undefined ? D.answers.food.dead : 1); let dead = 0;
  if (d.rest > 0) { dead += die(d.pid, d.rest * less, 'disaster', d.zones[0]); put(d.id, { rest: 0 }); }
  if (x.slow) {
    const poor = D.poor + (1 - D.poor) * clamp(devOf(d.nation)), turns = Math.max(1, (d.until - d.from) / WEEK);
    landsOf(d).forEach((pid, i) => { const by = lie[i] ?? peopleByZone(pid), n = d.kind === 'fever' ? (d.zones.reduce((t, z) => t + (by.get(z) ?? 0), 0) || 0) : [...by.values()].reduce((t, v) => t + v, 0); const lost = n * two(x.dead, d.big) * poor * less * (i ? 0.6 : 1); if (lost >= 0.5) dead += die(pid, lost, 'disaster', i ? undefined : d.zones[0]); jolt(pid, (-two(x.out, d.big) / turns) * (i ? 0.6 : 1)); });
    if (d.kind === 'fever' && unit(d.id, h, 'spread') < D.spread * less) { const to = [...neighbours(d.pid)].filter((q) => get(q)?.nationId === d.nation && !landsOf(d).includes(q) && (get(q)?.data.population ?? 0) > 5e5)[0]; if (to !== undefined && d.reach.length < 3) { put(d.id, { reach: [...d.reach, to] }); if (d.nation === me()) news(d, 'HIGH', `The epidemic has reached ${name(to)}`, 'Hospitals, food and soldiers slow it.', h); } }
  }
  if (dead >= 1) put(d.id, { dead: (disasterById(d.id)?.dead ?? d.dead) + dead });
}
/** What a small one leaves behind: a few lines in the week's report. */
function small(kind: DisasterKind, pid: number, h: number, key: string): void {
  const x = DISASTERS[kind], zone = zonesFor(kind, pid, 1, key)[0]; if (zone === undefined || x.slow) return; const dead = Math.round(die(pid, (peopleByZone(pid).get(zone) ?? 0) * x.dead[0] * 0.08, 'disaster', zone)); jolt(pid, -x.out[0] * 0.12);
  useNotificationStore.getState().push({ id: `small:${key}`, gameDate: gameDate(h), category: 'DOMESTIC', kind: 'home', severity: 'LOW', headline: `A small ${x.label.toLowerCase()} in ${name(pid)}`, detail: dead ? `${dead} ${dead === 1 ? 'person' : 'people'} died. The people there help themselves.` : 'Nobody died. The people there help themselves.', pid } as never);
}
/** What could strike a country now: each kind and place with its weight, and how much the season calls for any at all (about 1 in an ordinary one). */
export function calls(nation: string, h: number): { level: number; list: { kind: DisasterKind; pid: number; w: number }[] } {
  const own = provincesOf(nation).filter((p) => controllerOf(p) === nation && !get(p)?.isSea && get(p)?.centroid), mean = own.reduce((t, p) => t + (get(p)!.data.population || 0), 0) / Math.max(1, own.length) || 1, list: { kind: DisasterKind; pid: number; w: number }[] = []; let level = 0;
  for (const kind of DISASTER_KINDS) { let top = 0; const all = own.map((pid) => { const v = hazardAt(kind, pid, h); top = Math.max(top, v); return { kind, pid, w: v * clamp(0.25 + get(pid)!.data.population / mean, 0.25, 3) }; }).filter((x) => x.w > 0.02), sum = all.reduce((t, x) => t + x.w, 0); if (!sum) continue; const w = DISASTERS[kind].weight * top * Math.min(1, Math.sqrt(all.length / 4)); level += w; for (const x of all) list.push({ ...x, w: (x.w / sum) * w }); }
  return { level: clamp(level / 55, 0, 1.5), list };
}
const pick = (list: ReturnType<typeof calls>['list'], at: number) => { let v = at * list.reduce((t, x) => t + x.w, 0); for (const x of list) if ((v -= x.w) <= 0) return x; return list[list.length - 1]; };
/** Once a turn. */
export const disastersWeek = (h: number): void => together(() => week(h));
function week(h: number): void {
  const wk = Math.floor(h / WEEK), had = S().week; if (had === wk) return; const us = me(); useDisasters.setState((s) => ({ week: wk, held: Object.fromEntries(Object.entries(s.held).filter(([, x]) => x.until > h)) })); if (had < 0) return;
  // who lives where is asked for all of them first: after every death the whole country is counted anew
  const lie = new Map(S().list.filter((d) => d.struck && !d.over && DISASTERS[d.kind].slow).map((d) => [d.id, landsOf(d).map((pid) => peopleByZone(pid))]));
  for (const d of S().list) { if (d.over) continue; if (!d.struck) { if (h >= d.from) strike(d.id, h); continue; } goOn(d, h, lie.get(d.id) ?? []); if (h >= d.until) finish(disasterById(d.id)!); }
  if (wk < 4) return; const luck = useWorldEvents.getState().luck;
  for (const n of [...useWorldStore.getState().nations.keys()].sort()) {
    if (!isSovereign(n) || hasNoGovernment(n)) continue; const key = `calamity${luck}|${wk}|${n}`, r = unit(key, 'strikes'), size = Math.min(1, Math.sqrt(provincesOf(n).length / D.large)), minor = n === us && unit(key, 'small') < D.small; if (r >= D.odds * 1.5 * size && !minor) continue;
    const c = calls(n, h); if (!c.list.length) continue; if (minor) { const x = pick(c.list, unit(key, 'where')); small(x.kind, x.pid, h, key); }
    if (r >= D.odds * c.level * size || h - (S().last[n] ?? -1e9) < D.rest * WEEK) continue; const x = pick(c.list, unit(key, 'which')); if (S().list.some((d) => landsOf(d).includes(x.pid) && h - d.from < D.again * WEEK)) continue;
    begin(x.kind, x.pid, h, unit(key, 'size') < D.terrible ? 1 : 0);
  }
}
/** Ours that still wait for an answer. */
export const openOnes = (): Disaster[] => S().list.filter((d) => !d.over && d.nation === me() && !Object.keys(d.done).length);
