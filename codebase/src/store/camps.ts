/**
 * PEOPLE WITHOUT A HOME (docs/SPEC_DOMINATION.md 14D, config/camps). Whatever drives people out says so through sim/homeless: they become a group that needs a place within a few turns. A camp on a free zone near
 * them takes them in; how it is run decides whether they sicken, take root or go home, and what the camp grows into. The people themselves are moved and counted by the census. One set of rules for everybody.
 */
import { CAMP as C, HOMES, isHomeCode, RUNS, type HomeCode, type RooflessCause } from '@/config/camps';
import { DISASTER as D } from '@/config/disasters';
import { spendTreasury } from '@/engine/engineSingleton';
import { compact, gameDate } from '@/lib/format';
import { whole, type Bits } from '@/sim/bits';
import { perCapitaFor } from '@/sim/economy';
import { neighbours } from '@/sim/graph';
import { homeless, type Lost } from '@/sim/homeless';
import { nationLedger } from '@/sim/nationLedger';
import { unit } from '@/sim/people';
import { warmthOf } from '@/sim/seasons';
import { capitalProvinceOf } from '@/sim/territory';
import { isTown, zonesOf, type Zone } from '@/sim/zones';
import { aiPay } from '@/store/aiTreasury';
import { borderNations } from '@/store/borders';
import { build, changeSite, healthOf, siteById, startBlock, tearSite, tearSites, useBuildingStore, zoneChoices } from '@/store/buildings';
import { livesIn, useCamps, type Camp, type Guest, type Roofless } from '@/store/campState';
import { die, move, zonePeople } from '@/store/census';
import { depositOn } from '@/store/deposits';
import { begin } from '@/store/disasters';
import { disasterAt, disasterById } from '@/store/disasterState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { pushUnrest } from '@/store/emblemStore';
import { deed } from '@/store/home';
import { useNotificationStore } from '@/store/notificationStore';
import { nameZone } from '@/store/ownNames';
import { folkOf, isHarsh, mixOf, resettle, saveMix, together } from '@/store/peoples';
import { usePoliticsStore } from '@/store/politicsStore';
import { losePrestige } from '@/store/prestige';
import { namesFor } from '@/store/raze';
import { useRefugeeStore } from '@/store/refugees';
import { useSimStore } from '@/store/simStore';
import { bagShort, spendBag } from '@/store/stockpiles';
import { controllerOf } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Did = { ok: boolean; reason?: string };
const WEEK = 168, S = () => useCamps.getState(), prov = (pid: number) => useWorldStore.getState().provinces.get(pid), me = () => playerActor() ?? '', now = () => useSimStore.getState().gameHours;
const place = (pid: number) => prov(pid)?.name ?? 'a province', nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), rich = (n: string) => clamp(nationLedger(n)?.development ?? 0.5);
export const CAMP_NOTICE = 'roofless:';
const news = (about: string, severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', headline: string, detail: string, pid: number) => useNotificationStore.getState().push({ id: `${CAMP_NOTICE}${about}:${crypto.randomUUID()}`, gameDate: gameDate(now()), category: 'DOMESTIC', severity, headline, detail, pid });
const putGroup = (g: Roofless): void => useCamps.setState((s) => ({ groups: { ...s.groups, [g.id]: g } }));
const dropGroup = (id: string): void => useCamps.setState((s) => { const { [id]: _, ...groups } = s.groups; return { groups }; });
const putCamp = (c: Camp): void => useCamps.setState((s) => ({ camps: { ...s.camps, [c.id]: c } }));
const dropCamp = (id: string): void => useCamps.setState((s) => { const { [id]: _, ...camps } = s.camps; return { camps }; });
export const CAUSE_SAYS: Record<RooflessCause, string> = { dam: 'Their valley lies under a lake', flood: 'A flood took their homes', raze: 'Their town was razed', disaster: 'A disaster took their homes', war: 'They fled from the war', abroad: 'They fled from their country', camp: 'Their camp is gone' };

/* ---- those who come ------------------------------------------------------------------------------------------------------------------------------------ */

function lost(x: Lost): void {
  const p = prov(x.pid), nation = p?.nationId ?? ''; if (!p || !nation || p.isSea || x.n < C.least || controllerOf(x.pid) !== nation) return; const h = now(), n = Math.round(x.walk && x.from !== undefined ? shift(x.from, x.pid, x.n) : x.n); if (n < 1) return; const due = h + (x.cause === 'disaster' || x.cause === 'flood' ? C.due.disaster : C.due.usual) * WEEK;
  const had = Object.values(S().groups).find((g) => g.pid === x.pid && g.cause === x.cause && g.why === x.why && !g.border && g.due > h); if (had) return putGroup({ ...had, n: had.n + n });
  const seq = S().seq + 1, g: Roofless = { id: `h${seq}`, nation, pid: x.pid, zone: x.zone, n, cause: x.cause, why: x.why, from: x.from ?? x.pid, home: prov(x.from ?? x.pid)?.nationId ?? nation, at: h, due, dead: 0, sick: 0 }; useCamps.setState({ seq }); putGroup(g);
  if (nation === me()) news(g.id, 'HIGH', `${compact(n)} people without a home in ${place(x.pid)}`, `${CAUSE_SAYS[x.cause]}. They need a camp within ${(due - h) / WEEK} turns.`, x.pid);
}
/** The province of the host those from `src` reach first: at the border, else its capital. */
function doorOf(home: string, host: string, src: number): number | null {
  const c = prov(src)?.centroid ?? [0, 0]; let best: number | null = null, far = Infinity;
  for (const pid of provincesOf(host)) { const p = prov(pid)!; if (p.isSea || controllerOf(pid) !== host || !neighbours(pid).some((q) => prov(q)?.nationId === home)) continue; const d = Math.hypot(p.centroid[0] - c[0], p.centroid[1] - c[1]); if (d < far) { far = d; best = pid; } }
  return best ?? capitalProvinceOf(host) ?? null;
}
function come(home: string, host: string, n: number, src: number, passed: string[] = []): boolean {
  if (n < C.least) return false; const pid = doorOf(home, host, src); if (pid === null || controllerOf(pid) !== host) return false; const h = now(), us = host === me(), due = h + C.due.usual * WEEK;
  const had = Object.values(S().groups).find((g) => g.border && g.nation === host && g.home === home && g.pid === pid); if (had) { putGroup({ ...had, n: had.n + n }); return true; }
  const seq = S().seq + 1, g: Roofless = { id: `h${seq}`, nation: host, pid, n: Math.round(n), cause: 'abroad', from: src, home, at: h, due, border: true, dead: 0, sick: 0, ...(passed.length ? { passed } : {}) }; useCamps.setState({ seq }); putGroup(g);
  if (us) news(g.id, 'HIGH', `${compact(n)} people from ${nm(home)} stand at our border`, `They want into ${place(pid)}. We can let them in or turn them away.`, pid);
  else if (isHarsh(host) && unit(g.id, 'door') < C.others.refuse) refuse(g.id); else admit(g.id);
  return true;
}
const ledger = (home: string, host: string, by: number): void => useRefugeeStore.setState((s) => { const k = `${home}>${host}`, v = Math.max(0, (s.camps[k] ?? 0) + by), camps = { ...s.camps, [k]: v }; if (!v) delete camps[k]; return { camps }; });
/** People of a province go to another, each people by its share. Says how many. */
function shift(from: number, to: number, n: number, zoneFrom?: number, zoneTo?: number): number {
  if (from === to) return move(from, to, n, zoneFrom, zoneTo); const mix = mixOf(from).slice(0, 5), all = mix.reduce((t, x) => t + x.share, 0) || 1; let went = 0; for (const x of mix) went += resettle(from, to, x, (n * x.share) / all, zoneFrom, zoneTo); saveMix(); return went;
}
/** They may come in: from now on they are people of that province, without a roof. */
export function admit(id: string): Did {
  const g = S().groups[id]; if (!g?.border) return { ok: false, reason: 'They have gone' }; const n = shift(g.from, g.pid, g.n); if (n < 1) { dropGroup(id); return { ok: false, reason: 'They have gone' }; }
  ledger(g.home, g.nation, n); const { border: _, ...rest } = g; putGroup({ ...rest, n, at: now(), due: now() + C.due.usual * WEEK }); if (g.nation === me()) { useDiplomacyStore.getState().applyDelta(g.home, g.nation, 4); settle(); } return { ok: true };
}
export interface Refusal { dead: number; onward: string[]; prestige: number; kin: string[] }
export function refusalOf(g: Roofless): Refusal {
  const dip = useDiplomacyStore.getState(), foes = foesOf(g.home), onward = [...borderNations(g.home)].filter((x) => x !== g.nation && !foes.has(x) && !g.passed?.includes(x) && doorOf(g.home, x, g.from) !== null), folk = folkOf(g.home);
  return { dead: Math.round(g.n * C.refuse.dead), onward, prestige: C.refuse.prestige, kin: folk ? [...useWorldStore.getState().nations.keys()].filter((x) => x !== g.nation && x !== g.home && folkOf(x)?.c === folk.c && dip.opinionOf(x, g.nation) > -80) : [] };
}
/** Turned away: some die there, others go on to the next country, the rest stay where they fled from. */
export function refuse(id: string): Did {
  const g = S().groups[id]; if (!g?.border) return { ok: false, reason: 'They have gone' }; const r = refusalOf(g), dip = useDiplomacyStore.getState(); dropGroup(id); const dead = die(g.from, r.dead, 'homeless'), left = g.n - dead, next = r.onward[0], on = next ? left * C.refuse.onward : 0; dip.applyDelta(g.home, g.nation, C.refuse.regard); for (const k of r.kin) dip.applyDelta(k, g.nation, C.refuse.kin);
  if (g.nation === me()) { losePrestige(r.prestige, 'We turned people away at the border'); deed(C.refuse.support, `The border stayed shut to those from ${nm(g.home)}`); }
  const went = next ? come(g.home, next, on, g.from, [...(g.passed ?? []), g.nation]) : false; ledger(g.home, g.home, left - (went ? on : 0)); return { ok: true };
}
const foesOf = (n: string): Set<string> => { const out = new Set<string>(); for (const w of Object.values(useDiplomacyStore.getState().wars)) { const a = [w.attacker, ...w.attackerAllies], b = [w.defender, ...w.defenderAllies]; if (a.includes(n)) b.forEach((x) => out.add(x)); if (b.includes(n)) a.forEach((x) => out.add(x)); } return out; };

/* ---- a place for them ------------------------------------------------------------------------------------------------------------------------------------ */

const ours = (pid: number, n: string): boolean => { const p = prov(pid); return !!p && !p.isSea && p.nationId === n && controllerOf(pid) === n; };
/** The province they are in and those that touch it; only where none of these has room for a camp, one step further. */
export function placesFor(g: Pick<Roofless, 'pid' | 'nation'>): Map<number, Zone[]> {
  const out = new Map<number, Zone[]>(), seen = new Set([g.pid]); let ring = [g.pid];
  for (let i = 0; i < 4; i++) {
    for (const pid of ring) { if (!ours(pid, g.nation) || startBlock(C.code, pid, g.nation)) continue; const l = zoneChoices(C.code, pid).filter((c) => !c.reason).map((c) => c.zone); if (l.length) out.set(pid, l); }
    if (i && out.size) return out; ring = [...new Set(ring.flatMap((q) => [...neighbours(q)]))].filter((q) => !seen.has(q)); ring.forEach((q) => seen.add(q));
  }
  return out;
}
/** The best of them: near, and not on something worth digging. */
export function bestPlace(places: ReadonlyMap<number, Zone[]>, pid: number): Zone | null { for (const q of [pid, ...places.keys()]) { const l = places.get(q); if (l?.length) return l.find((z) => !depositOn(z.p, z.id)) ?? l[0]; } return null; }
export function campFor(id: string, zone: number): Did {
  const g = S().groups[id]; if (!g || g.border) return { ok: false, reason: 'They have gone' }; const z = [...placesFor(g).values()].flat().find((x) => x.id === zone); if (!z) return { ok: false, reason: 'No camp can stand here' };
  const r = build(C.code, z.p, g.nation, zone); if (!r.ok || !r.id) return r; putCamp(newCamp(r.id, C.code, zone, z.p, g.nation, id)); const site = siteById(r.id)!; putGroup({ ...S().groups[id], due: Math.max(g.due, site.doneAt + WEEK) }); return { ok: true };
}
const usual = (n: string): number => (n === me() ? 1 : isHarsh(n) ? 0 : rich(n) > 0.8 ? 2 : rich(n) > 0.45 ? 1 : 0);
const newCamp = (id: string, code: HomeCode, zone: number, pid: number, nation: string, meant?: string): Camp => ({ id, code, zone, pid, nation, who: [], settled: 0, run: usual(nation), good: 0, sick: 0, dead: 0, empty: 0, ...(meant ? { meant } : {}) });
export const roomIn = (c: Camp): number => HOMES[c.code].room;
/** It stands, and is not a ruin. */
export const isOpen = (c: Camp): boolean => { const s = siteById(c.id); return !!s && s.doneAt <= now() && healthOf(c.id) > 0.2; };
/** Whoever has no roof moves into what stands near them and has room. */
function settle(): void {
  for (const g of Object.values(S().groups)) {
    if (g.border) continue; const near = new Set([g.pid, ...neighbours(g.pid)]); let left = g.n;
    for (const c of Object.values(S().camps)) {
      if (left < 1) break; if (c.nation !== g.nation || !(near.has(c.pid) || c.meant === g.id) || !isOpen(c) || !ours(c.pid, c.nation)) continue; const room = roomIn(c) * C.crammed - livesIn(c); if (room < 1) continue;
      const k = shift(g.pid, c.pid, Math.min(left, room), g.zone, c.zone); if (k < 1) continue; left -= k; const who = c.who.map((x) => ({ ...x })), same = who.find((x) => x.from === g.from && x.cause === g.cause && x.why === g.why);
      if (same) same.n += k; else who.push({ n: k, from: g.from, home: g.home, cause: g.cause, why: g.why, at: now() }); putCamp({ ...c, who, sick: Math.max(c.sick, g.sick * 0.6), empty: 0 });
    }
    if (left < 500) { dropGroup(g.id); if (g.nation === me()) news(g.id, 'LOW', `Everybody in ${place(g.pid)} has a roof`, `${compact(g.n)} people have moved into the camp.`, g.pid); } else if (left !== g.n) putGroup({ ...g, n: left });
  }
}

/* ---- how it is run ----------------------------------------------------------------------------------------------------------------------------------------- */

/** Those it has to look after: everybody in a camp, everybody on the zone once it is a village. */
export const heads = (c: Camp): number => (c.code === 'CIV-03' ? livesIn(c) : Math.max(livesIn(c), zonePeople(c.zone)));
/** Dollars and food a turn. */
export function billOf(c: Camp, run = c.run): { money: number; food: number } {
  const n = heads(c), r = RUNS[run], x = HOMES[c.code]; return { money: (n * r.each * x.cost * clamp(perCapitaFor(c.nation) / 12_000, 0.35, 4)) / 52, food: Math.round((n / 1e6) * D.answers.food.perMillion * r.food * x.food * 10) / 10 };
}
export const setRun = (id: string, run: number): Did => { const c = S().camps[id]; if (!c || !RUNS[run]) return { ok: false, reason: 'It no longer stands there' }; putCamp({ ...c, run, good: run === 3 ? c.good : 0 }); return { ok: true }; };
export const campsOf = (n = me()): Camp[] => Object.values(S().camps).filter((c) => c.nation === n);
export const groupsOf = (n = me()): Roofless[] => Object.values(S().groups).filter((g) => g.nation === n).sort((a, b) => a.due - b.due);
/** What our camps and settlements take next turn. */
export const nextCamps = (n = me()): number => campsOf(n).filter(isOpen).reduce((t, c) => t + billOf(c).money, 0);
/** What it becomes next, and why not yet. */
export function nextOf(c: Camp): { word: string; why: string | null; cost: number; left: number } {
  const x = HOMES[c.code], n = heads(c), towns = zonesOf(c.pid).filter(isTown).length, why = x.next === 'town' ? (n < C.town ? `It needs ${compact(C.town)} people` : towns >= C.towns ? 'This province has towns enough' : null) : x.next === 'SOC-02' && n < C.suburb ? `It needs ${compact(C.suburb)} people` : n < 1000 ? 'Nobody lives here' : null;
  return { word: x.next === 'town' ? 'town of its own' : HOMES[x.next].word, why, cost: Math.round(n * x.raise * clamp(perCapitaFor(c.nation) / 12_000, 0.35, 4)), left: Math.max(1, C.ripe - c.good) };
}
/** By hand, for money: it is done next turn. */
export function raiseCamp(id: string): Did { const c = S().camps[id], n = c && nextOf(c); if (!c || !n) return { ok: false, reason: 'It no longer stands there' }; if (n.why || c.raise) return { ok: false, reason: n.why ?? 'It is under way' }; if (n.cost > useSimStore.getState().treasury) return { ok: false, reason: 'The treasury cannot pay for it' }; spendTreasury(n.cost, 'home'); putCamp({ ...c, raise: true }); return { ok: true }; }

/** Their home can be lived in again. */
function safe(g: Guest, h: number): boolean {
  if (g.cause === 'dam' || g.cause === 'raze' || g.cause === 'camp') return false; const p = prov(g.from); if (!p) return false;
  if (g.cause === 'disaster') { const d = g.why ? disasterById(g.why) : undefined; return d?.done.rebuild !== undefined || (!(d && !d.over) && h - g.at > C.safe * WEEK); }
  return p.nationId === g.home && controllerOf(g.from) === g.home && (g.cause === 'flood' ? h - g.at > C.safe * WEEK : !foesOf(g.home).size);
}
const grown = (c: Camp): void => {
  const x = HOMES[c.code], us = c.nation === me(), was = x.word, n = heads(c), { why } = nextOf(c); if (why) return putCamp({ ...c, raise: undefined });
  if (x.next === 'town') { const name = namesFor(c.nation, c.zone, 1)[0] ?? ''; tearSite(c.id); dropCamp(c.id); useCamps.setState((s) => ({ towns: [...s.towns, c.zone] })); if (name) nameZone(c.zone, name); if (us) news(c.id, 'MEDIUM', `${name || 'A suburb'} is a town of its own`, `${compact(n)} people live there. ${place(c.pid)} has a second town.`, c.pid); return; }
  const id = changeSite(c.id, x.next); if (!id) return; dropCamp(c.id); putCamp({ ...c, id, code: x.next, good: 0, raise: undefined, meant: undefined }); if (us) news(id, 'MEDIUM', `The ${was} in ${place(c.pid)} is ${/^[aeiou]/.test(HOMES[x.next].word) ? 'an' : 'a'} ${HOMES[x.next].word} now`, `${compact(n)} people live there.`, c.pid);
};

function lifeOf(c: Camp, h: number, paid: boolean, empty: string[]): void {
  const us = c.nation === me(), level = paid ? c.run : 0, r = RUNS[level], K = C.sick, bill = billOf(c, level), hungry = bill.food > 0 && !!bagShort(c.nation, { FOOD: bill.food }), codes = new Set((useBuildingStore.getState().sites[c.pid] ?? []).filter((s) => s.doneAt <= h).map((s) => s.code)); if (bill.food > 0 && !hungry) spendBag(c.nation, { FOOD: bill.food }, 'Food for the camps');
  const n0 = livesIn(c), full = n0 / roomIn(c), up = Math.max(0, r.sick) + Math.max(0, full - 1) * K.full * 4 + (hungry ? 0.04 : 0), sick = clamp(c.sick + (r.sick < 0 ? r.sick : 0) + up * (codes.has('CIV-01') ? K.hospital : 1) * (codes.has('CIV-06') ? K.water : 1));
  const dead = n0 > 0 ? die(c.pid, n0 * (r.dead * (hungry ? 3 : 1) + sick * K.kills), 'homeless', c.zone) : 0, keep = n0 > 0 ? 1 - dead / n0 : 1; let settled = c.settled * keep, gone = 0; const who: Guest[] = [];
  for (const g of c.who) {
    let n = g.n * keep; if (g.home !== c.nation && dead) ledger(g.home, c.nation, -(g.n - n)); const root = n * r.root; settled += root; n -= root; if (g.home !== c.nation) ledger(g.home, c.nation, -root);
    if (safe(g, h)) { const back = shift(c.pid, g.from, n < 1500 ? n : n * C.back, c.zone); n -= back; gone += back; if (g.home !== c.nation) ledger(g.home, c.nation, -back); }
    if (n >= 1) who.push({ ...g, n });
  }
  if (r.pull && c.code !== 'CIV-03' && !hungry) move(c.pid, c.pid, zonePeople(c.zone) * r.pull, undefined, c.zone);
  if (r.anger && n0 >= C.least) usePoliticsStore.getState().addResentment(c.pid, r.anger * Math.min(2, n0 / C.late.size + 0.3));
  const next: Camp = { ...c, who, settled, sick, dead: c.dead + dead, good: level === 3 && !hungry ? c.good + 1 : 0, empty: livesIn({ ...c, who, settled }) < 1000 ? c.empty + 1 : 0 }; putCamp(next); outbreak(c.pid, next.sick, h, () => putCamp({ ...S().camps[c.id], sick: Math.max(0, next.sick - K.calm) }));
  if (us && gone >= 1 && !who.length && n0 >= C.least) news(c.id, 'LOW', `The last guests have left the ${HOMES[c.code].word} in ${place(c.pid)}`, 'They have gone home.', c.pid);
  if (next.raise || (next.good >= C.ripe && !nextOf(next).why)) grown(next); else if (!us && next.empty > 8 && c.code === 'CIV-03') empty.push(c.id);
}
/** Sickness gets out of a camp, to our own people there and then to the province beside it. */
function outbreak(pid: number, sick: number, h: number, calm: () => void): void {
  const K = C.sick, land = prov(pid)?.nationId; if (sick < K.out || unit('ill', pid, h) > K.chance || Object.entries(S().ill).some(([q, t]) => t > h - K.land * WEEK && prov(Number(q))?.nationId === land)) return; const at = [pid, ...(sick >= K.beside ? [...neighbours(pid)].filter((q) => ours(q, prov(pid)!.nationId!)) : [])].find((q) => (S().ill[q] ?? -1e9) < h - K.rest * WEEK && !disasterAt(q)); if (at === undefined || !begin('fever', at, h, sick >= K.beside ? 1 : 0, false)) return;
  useCamps.setState((s) => ({ ill: { ...s.ill, [at]: h } })); calm();
}
/** The time is up and they still sleep outside. */
function lateFor(g: Roofless, h: number): void {
  const L = C.late, us = g.nation === me(), size = clamp(g.n / L.size, 0.3, 2), cold = clamp((8 - warmthOf(g.pid, h)) / 15), hungry = !!bagShort(g.nation, { FOOD: 1 }), sick = clamp(g.sick + L.sick), dead = die(g.pid, g.n * L.dead * (1 + (L.cold - 1) * cold) * (hungry ? L.hunger : 1) * (1 + sick), 'homeless', g.zone); if (g.home !== g.nation) ledger(g.home, g.nation, -dead);
  putGroup({ ...g, n: g.n - dead, dead: g.dead + dead, sick, told: true }); outbreak(g.pid, sick, h, () => putGroup({ ...S().groups[g.id], sick: Math.max(0, sick - C.sick.calm) })); usePoliticsStore.getState().addResentment(g.pid, L.anger * size); pushUnrest(g.nation, L.unrest * size);
  if (us) { deed(-L.support * size, `People without a roof in ${place(g.pid)}`); losePrestige(L.prestige * size, 'We leave people without a roof'); if (!g.told) news(g.id, 'CRITICAL', `People are dying in the open in ${place(g.pid)}`, `${compact(g.n)} still have no roof. More die each turn, and sickness spreads.`, g.pid); }
}

/* ---- the others ---------------------------------------------------------------------------------------------------------------------------------------------- */

function theirs(g: Roofless, h: number): void {
  const O = C.others, care = (O.poor + (O.rich - O.poor) * rich(g.nation)) * (isHarsh(g.nation) ? O.harsh : 1), going = Object.values(S().camps).some((c) => c.meant === g.id && !isOpen(c));
  if (!going && unit(g.id, h, 'care') < care) { const z = bestPlace(placesFor(g), g.pid); if (z) campFor(g.id, z.id); }
  if (g.home === g.nation || h < g.due || unit(g.id, h, 'on') > O.onward) return; const foes = foesOf(g.home), next = [...borderNations(g.nation)].filter((x) => x !== g.home && !foes.has(x) && !g.passed?.includes(x))[0]; if (!next || g.n * 0.5 < C.least) return;
  const n = g.n * 0.5, back = shift(g.pid, g.from, n); ledger(g.home, g.nation, -back); putGroup({ ...S().groups[g.id], n: g.n - back, passed: [...(g.passed ?? []), next] }); if (!come(g.home, next, back, g.from, [...(g.passed ?? []), g.nation])) ledger(g.home, g.home, back);
}

/* ---- time ------------------------------------------------------------------------------------------------------------------------------------------------------ */

export const campsTurn = (h: number): void => whole(campsSteps(h));
export function* campsSteps(h: number): Bits {
  const wk = Math.floor(h / WEEK + 1e-6); if (S().week >= wk) return; useCamps.setState({ week: wk });
  // what was built, and what no longer stands
  const { sites } = useBuildingStore.getState(); for (const l of Object.values(sites)) for (const s of l) if (!s.seed && s.zone !== undefined && isHomeCode(s.code) && !S().camps[s.id]) putCamp(newCamp(s.id, s.code, s.zone, s.pid, s.nation));
  for (const c of Object.values(S().camps)) { if (!siteById(c.id)) { roofGone(c); continue; } const own = prov(c.pid)?.nationId; if (own && own !== c.nation) putCamp({ ...c, nation: own, run: usual(own) }); }
  yield; together(settle); yield;
  const open = Object.values(S().camps).filter(isOpen), us = me(), purse = open.filter((c) => c.nation === us), sum = purse.reduce((t, c) => t + billOf(c).money, 0), can = sum <= useSimStore.getState().treasury; if (sum > 0 && can) spendTreasury(sum, 'home');
  for (const c of open) if (c.nation !== us && !isHarsh(c.nation)) { const O = C.others, low = usual(c.nation), run = c.sick > O.wake ? Math.max(1, low) : c.sick < O.calm ? low : c.run; if (run !== c.run) putCamp({ ...c, run }); }
  const empty: string[] = [], some = <T>(l: readonly T[], n: number): T[][] => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
  for (const l of some(open.map((c) => c.id), 25)) { together(() => { for (const id of l) { const c = S().camps[id]; if (c) lifeOf(c, h, c.nation === us ? can : livesIn(c) < 1 || aiPay(c.nation, billOf(c).money), empty); } }); yield; }
  if (empty.length) { tearSites(empty); useCamps.setState((s) => { const camps = { ...s.camps }; for (const id of empty) delete camps[id]; return { camps }; }); yield; }
  for (const l of some(Object.keys(S().groups), 12)) { together(() => { for (const id of l) { const g = S().groups[id]; if (!g) continue; if (g.border) { if (h >= g.due) refuse(g.id); continue; } if (g.nation !== us) theirs(g, h); const x = S().groups[g.id]; if (x && h >= x.due) lateFor(x, h); } }); yield; }
}
/** The camp is gone: whoever lived in it stands outside again. */
function roofGone(c: Camp): void { dropCamp(c.id); const n = c.who.reduce((t, g) => t + g.n, 0) + (c.code === 'CIV-03' ? c.settled : 0); if (n < C.least) return; const g = c.who[0]; lost({ pid: c.pid, n, cause: 'camp', zone: c.zone, from: g?.from }); }

homeless.lost = lost;
homeless.come = come;
homeless.together = together;
homeless.kept = (home, host) => Object.values(S().camps).reduce((t, c) => (c.nation === host ? t + c.who.reduce((a, g) => a + (g.home === home ? g.n : 0), 0) : t), 0) + Object.values(S().groups).reduce((t, g) => (g.nation === host && g.home === home && !g.border ? t + g.n : t), 0);
homeless.livesIn = (site) => { const c = S().camps[site]; return c ? livesIn(c) : 0; };
homeless.bill = nextCamps;
homeless.torn = (site) => { const c = S().camps[site]; if (c) roofGone(c); };
