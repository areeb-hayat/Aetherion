/**
 * The player's regions and who runs them (S12, war spec 18 and 24.6). A region runs by hand until a minister is appointed with a yearly budget; then the minister builds,
 * repairs and keeps order in it each turn, well or badly, honestly or not. What a minister skims shows only as less done for the money, until an audit finds it.
 * Saved with the campaign ('aetherion-regions').
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { MINISTER, REGIONS, type Policy } from '@/config/govern';
import { POLITICS } from '@/config/autonomy';
import { TURN_DAYS } from '@/config/stockpiles';
import { neighbours } from '@/sim/graph';
import { personAt, unit, type Person } from '@/sim/people';
import { familyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { setRegionMood } from '@/sim/homeChannel';
import { capFor, cutInTwo, defaultRegions, touching, upToDate, type Region } from '@/sim/regions';
import { spendTreasury } from '@/engine/engineSingleton';
import { build, buildOptions, repair, revenueOf, useBuildingStore } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { pushUnrest } from '@/store/emblemStore';
import { useNotificationStore } from '@/store/notificationStore';
import { usePeopleStore } from '@/store/peopleStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { postureOf } from '@/store/security';
import { useSimStore } from '@/store/simStore';
import { controllerOf } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { gameDate, money } from '@/lib/format';

const TURN = TURN_DAYS * 24, MONTH = 720;
export interface Post {
  /** Which candidate: with the country and the region it names the person. */
  salt: number; since: number; budget: number; policy: Policy;
  /** Left of what has been set aside so far. */ purse: number;
  /** What has been done with it: spent on works, orders given, and the part nobody can account for. */ spent: number; given: number; works: number; skimmed: number;
  /** An audit under way, or what the last one said. */ audit?: { until: number } | { at: number; found: boolean; share: number };
}
interface State {
  /** The player's cuts; empty until the first change, when the defaults are written down. */
  regions: Region[];
  owner: string | null;
  posts: Record<string, Post>;
  /** Unrest a region's running adds (or calms), in points. */
  mood: Record<string, number>;
  /** What ministers did this turn, for the turn account. */
  done: string[];
  seq: number; week: number; month: number;
}
const fresh = (): State => ({ regions: [], owner: null, posts: {}, mood: {}, done: [], seq: 0, week: 0, month: 0 });
export const useRegions = create<State>()(persist(fresh, { name: 'aetherion-regions', version: 1, storage: deferredStorage<State>() }));
export const resetRegions = () => { useRegions.setState(fresh(), true); memo = null; at = null; };

const S = () => useRegions.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor();
const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const news = (severity: 'INFO' | 'MEDIUM' | 'HIGH', headline: string, detail: string, pid?: number) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'DOMESTIC', severity, headline, detail, pid });

/* ---- the cut ------------------------------------------------------------------------------------------------------------------------------ */

let memo: { key: unknown; rev: number; me: string; list: Region[] } | null = null;
export function regionsNow(): Region[] {
  const us = me();
  if (!us) return [];
  const w = useWorldStore.getState(), s = S();
  if (memo && memo.key === s.regions && memo.rev === w.sovereigntyRev && memo.me === us) return memo.list;
  const pids = provincesOf(us).filter((p) => !w.provinces.get(p)?.isSea);
  const list = s.owner === us && s.regions.length ? upToDate(s.regions, pids, neighbours) : defaultRegions(pids, neighbours, nm(us));
  memo = { key: s.regions, rev: w.sovereigntyRev, me: us, list };
  return list;
}
export const regionById = (id: string): Region | undefined => regionsNow().find((r) => r.id === id);
let at: { list: Region[]; m: Map<number, Region> } | null = null;
export function regionOf(pid: number): Region | undefined {
  const list = regionsNow();
  if (at?.list !== list) at = { list, m: new Map(list.flatMap((r) => r.pids.map((p) => [p, r] as const))) };
  return at.m.get(pid);
}
const save = (regions: Region[]) => useRegions.setState({ regions, owner: me() });
type Result = { ok: boolean; reason?: string };

export function renameRegion(id: string, name: string): Result {
  const clean = name.replace(/\s+/g, ' ').trim().slice(0, REGIONS.nameMax);
  if (!clean) return { ok: false, reason: 'It needs a name' };
  if (regionsNow().some((r) => r.id !== id && r.name.toLowerCase() === clean.toLowerCase())) return { ok: false, reason: 'Another region has that name' };
  save(regionsNow().map((r) => (r.id === id ? { ...r, name: clean } : r)));
  return { ok: true };
}
export function mayMerge(a: string, b: string): Result {
  const A = regionById(a), B = regionById(b);
  if (!A || !B || a === b) return { ok: false, reason: 'Pick two regions' };
  if (!touching(A.pids, B.pids, neighbours)) return { ok: false, reason: 'They do not touch' };
  const cap = capFor(provincesOf(me()!).length);
  if (A.pids.length + B.pids.length > cap) return { ok: false, reason: `Too large: a region of ours holds at most ${cap} provinces` };
  return { ok: true };
}
/** `b` joins `a`; its minister goes home. */
export function mergeRegions(a: string, b: string): Result {
  const may = mayMerge(a, b);
  if (!may.ok) return may;
  const B = regionById(b)!;
  save(regionsNow().filter((r) => r.id !== b).map((r) => (r.id === a ? { ...r, pids: [...r.pids, ...B.pids].sort((x, y) => x - y) } : r)));
  useRegions.setState((s) => { const posts = { ...s.posts }, mood = { ...s.mood }; delete posts[b]; delete mood[b]; return { posts, mood }; });
  return { ok: true };
}
export function splitRegion(id: string): Result {
  const r = regionById(id), next = `r${Math.max(0, ...regionsNow().map((x) => Number(x.id.slice(1)) || 0)) + 1}`, cut = r && cutInTwo(r, neighbours, next);
  if (!cut) return { ok: false, reason: 'One province cannot be split' };
  const taken = new Set(regionsNow().map((x) => x.name)); let name = cut[1].name;
  for (let k = 2; taken.has(name); k++) name = `${cut[1].name} ${k}`;
  save(regionsNow().flatMap((x) => (x.id === id ? [cut[0], { ...cut[1], name }] : [x])));
  return { ok: true };
}

/* ---- ministers ----------------------------------------------------------------------------------------------------------------------------- */

/** The people who can be put in charge of a region: three, always the same three until one of them has served. */
export function candidates(id: string): { salt: number; person: Person }[] {
  const base = S().posts[id]?.salt, from = base === undefined ? S().seq * MINISTER.candidates : (Math.floor(base / MINISTER.candidates) + 1) * MINISTER.candidates;
  return Array.from({ length: MINISTER.candidates }, (_, i) => ({ salt: from + i, person: personFor(id, from + i) }));
}
const faces = new Map<string, Person>();
function personFor(id: string, salt: number): Person {
  const n = me()!, epoch = usePeopleStore.getState().epoch, k = `${n}|${id}|${salt}|${epoch}`;
  let p = faces.get(k);
  if (!p) faces.set(k, (p = personAt(n, 'interior', 100 + (Number(id.slice(1)) || 0), salt, epoch, epoch)));
  return p;
}
export const ministerOf = (id: string): Person | null => { const p = S().posts[id]; return p ? personFor(id, p.salt) : null; };

/** What a region yields the treasury in a year, for sizing its budget. */
export function regionYield(r: Region): number {
  const l = useEconomyStore.getState().ledger, w = useWorldStore.getState().provinces;
  if (!l || l.gdp <= 0) return 0;
  let all = 0, here = 0; const inside = new Set(r.pids);
  for (const p of provincesOf(me()!)) { const g = w.get(p)?.data.economy.gdp ?? 0; all += g; if (inside.has(p)) here += g; }
  return all > 0 ? (l.revenue.total * here) / all : 0;
}
export const budgetsFor = (r: Region): number[] => MINISTER.budgets.map((b) => Math.round((regionYield(r) * b) / 1e5) * 1e5);

export function appoint(id: string, salt: number, budget: number, policy: Policy = 'balanced'): Result {
  const r = regionById(id);
  if (!r) return { ok: false, reason: 'No such region' };
  if (S().posts[id]) return { ok: false, reason: 'Someone runs it already: let them go first' };
  if (!(budget >= 0)) return { ok: false, reason: 'Set a budget first' };
  if (!S().regions.length || S().owner !== me()) save(regionsNow()); // the cut they are given is written down
  useRegions.setState((s) => ({ seq: s.seq + 1, posts: { ...s.posts, [id]: { salt, since: now(), budget, policy, purse: 0, spent: 0, given: 0, works: 0, skimmed: 0 } } }));
  news('INFO', `${personFor(id, salt).name} runs ${r.name}`, `${money(budget)} a year, ${MINISTER.policies[policy].toLowerCase()}. We can take the region back at any time.`, r.pids[0]);
  return { ok: true };
}
const patch = (id: string, p: Partial<Post>) => useRegions.setState((s) => (s.posts[id] ? { posts: { ...s.posts, [id]: { ...s.posts[id], ...p } } } : s));
export const setBudget = (id: string, budget: number): void => patch(id, { budget: Math.max(0, budget) });
export const setPolicyOf = (id: string, policy: Policy): void => patch(id, { policy });

/** The share of the money that goes missing. */
export function skimShare(p: Person): number {
  const n = me()!, open = familyOf(governmentFor(n)) === 'ELECTORAL' ? 0.65 : 1;
  return MINISTER.skim * p.stats.corruption * open * (1 - 0.1 * postureOf(n).intel);
}
const dear = (p: Person): number => MINISTER.thrift * (1 - 2 * p.stats.competence) + MINISTER.cronies * Math.max(0, 0.6 - p.stats.loyalty);

export function auditPrice(id: string): number { return Math.round((S().posts[id]?.budget ?? 0) * MINISTER.audit.price); }
export function audit(id: string): Result {
  const p = S().posts[id], price = auditPrice(id);
  if (!p) return { ok: false, reason: 'We run it ourselves: there is nobody to audit' };
  if (p.audit && 'until' in p.audit) return { ok: false, reason: 'The auditors are there already' };
  if (useSimStore.getState().treasury < price) return { ok: false, reason: `Needs ${money(price)}` };
  if (price > 0) spendTreasury(price, 'regions');
  patch(id, { audit: { until: now() + MINISTER.audit.turns * TURN } });
  return { ok: true };
}
/** Back to our own hands. A disloyal and ambitious one has friends who may hit back; one caught stealing has fewer. */
export function letGo(id: string): Result & { backlash?: boolean } {
  const p = S().posts[id], r = regionById(id), O = MINISTER.oust;
  if (!p) return { ok: false, reason: 'We run it ourselves' };
  const who = personFor(id, p.salt), caught = !!p.audit && 'found' in p.audit && p.audit.found && p.audit.share > 0.02;
  const chance = O.backlash * who.stats.ambition * (1 - who.stats.loyalty) * (caught ? O.caught : 1), backlash = unit('ousted', id, p.salt, Math.floor(now() / TURN)) < chance;
  useRegions.setState((s) => { const posts = { ...s.posts }; delete posts[id]; return { posts, seq: s.seq + 1, mood: { ...s.mood, [id]: (s.mood[id] ?? 0) + (caught ? O.unrest / 2 : O.unrest) } }; });
  if (backlash) { pushUnrest(me()!, O.nation); news('HIGH', `${who.name}'s friends hit back`, `Letting them go in ${r?.name ?? 'the region'} has cost us: strikes, leaks and angry crowds.`, r?.pids[0]); }
  else news('INFO', `${who.name} leaves ${r?.name ?? 'the region'}`, 'We run it ourselves again.', r?.pids[0]);
  return { ok: true, backlash };
}

/* ---- their work ----------------------------------------------------------------------------------------------------------------------------- */

const NOT = new Set(['Military']);
/** What a minister would do next: mend, calm or build, in the order of the policy. Returns the money it cost, or 0. */
function oneJob(r: Region, post: Post, who: Person): { cost: number; what: string } | null {
  const held = r.pids.filter((p) => controllerOf(p) === me()), t0 = useSimStore.getState().treasury, paid = () => t0 - useSimStore.getState().treasury;
  const mend = () => {
    const hurt = useBuildingStore.getState().hurt, inside = new Set(held);
    for (const id of Object.keys(hurt).filter((k) => hurt[k].state !== 'repairing' && inside.has(Number(k.split(':')[0]))).sort()) if (hurt[id].cost <= post.purse * 4 && repair(id).ok) return { cost: paid(), what: `Repairs in ${place(Number(id.split(':')[0]))}` };
    return null;
  };
  const calm = () => {
    const pol = usePoliticsStore.getState(), w = useWorldStore.getState().provinces, price = Math.round(regionYield(r) * MINISTER.police.price);
    if (price > post.purse || price > t0) return null;
    const worst = held.filter((p) => !pol.breakaways[p] && !pol.ops[p]).map((p) => ({ p, u: pol.unrestOf(w.get(p)!) })).filter((x) => x.u >= POLITICS.unrest.insurgencyThreshold - (post.policy === 'order' ? 20 : 8)).sort((a, b) => b.u - a.u || a.p - b.p)[0];
    if (!worst) return null;
    spendTreasury(price, 'regions');
    usePoliticsStore.setState((x) => ({ police: { ...x.police, [worst.p]: Math.min(60, (x.police[worst.p] ?? 0) + MINISTER.police.relief) }, rev: x.rev + 1 }));
    return { cost: price, what: `Police sent to ${place(worst.p)}` };
  };
  const make = () => {
    const w = useWorldStore.getState().provinces, busy = useBuildingStore.getState().sites;
    // the best payer in the few places with the most people; a poor hand settles for the second or third best
    const spots = held.filter((p) => !(busy[p] ?? []).some((s) => now() < s.doneAt)).sort((a, b) => w.get(b)!.data.population - w.get(a)!.data.population || a - b).slice(0, 6);
    const list = spots.flatMap((p) => buildOptions(p).filter((o) => o.ok && !NOT.has(o.group) && o.cost <= post.purse).map((o) => ({ p, o, gain: revenueOf(o.code, p, me()!).revenue / Math.max(1, o.cost) }))).filter((x) => x.gain > 0).sort((a, b) => b.gain - a.gain || a.p - b.p || (a.o.code < b.o.code ? -1 : 1));
    const pick = list[Math.min(list.length - 1, Math.floor((1 - who.stats.competence) * 3))];
    return pick && build(pick.o.code, pick.p).ok ? { cost: paid(), what: `${pick.o.name} in ${place(pick.p)}` } : null;
  };
  const order = { balanced: [mend, calm, make], build: [make, mend, calm], order: [calm, mend, make], repair: [mend, make, calm] }[post.policy];
  for (const f of order) { const j = f(); if (j) return j; }
  return null;
}

/** Once a turn: money is set aside, some of it goes missing, and the rest is put to work. Once a month: what people think of how they are run. */
export function regionsWeek(h: number): void {
  const week = Math.floor(h / TURN), s = S();
  if (s.week >= week || !me()) return;
  useRegions.setState({ week, done: [] });
  const list = regionsNow(), done: string[] = [];
  for (const r of list) {
    const post = S().posts[r.id];
    if (!post) continue;
    const who = personFor(r.id, post.salt), week$ = post.budget / 52, gone = Math.min(week$ * skimShare(who), Math.max(0, useSimStore.getState().treasury));
    if (gone > 0) spendTreasury(gone, 'regions');
    patch(r.id, { purse: Math.min(post.budget, post.purse + week$ - gone), skimmed: post.skimmed + gone, given: post.given + week$ });
    const jobs: string[] = [];
    for (let k = 0; k < MINISTER.works; k++) {
      const p = S().posts[r.id], j = oneJob(r, p, who);
      if (!j) break;
      const more = Math.max(-j.cost * MINISTER.thrift, j.cost * dear(who));
      if (more > 0) spendTreasury(more, 'regions');
      else if (more < 0) spendTreasury(more, 'build'); // a careful hand gets it cheaper
      patch(r.id, { purse: Math.max(0, p.purse - j.cost - more), spent: p.spent + j.cost + more, works: p.works + 1 });
      jobs.push(j.what);
    }
    if (jobs.length) done.push(`${r.name}: ${jobs.join('; ')}.`);
    const a = S().posts[r.id]?.audit;
    if (a && 'until' in a && h >= a.until) {
      const share = skimShare(who), found = unit('audit', r.id, post.salt, a.until) < MINISTER.audit.finds + (MINISTER.audit.service * postureOf(me()!).intel) / 3;
      patch(r.id, { audit: { at: h, found, share: found ? share : 0 } });
      if (!found) news('INFO', `The audit of ${r.name} finds nothing`, 'Either the books are clean or they are well kept.', r.pids[0]);
      else if (share > 0.02) news('HIGH', `${who.name} is stealing in ${r.name}`, `${Math.round(share * 100)}% of the budget goes missing: about ${money(S().posts[r.id].skimmed)} so far. Let them go, or look away.`, r.pids[0]);
      else news('INFO', `${who.name} keeps honest books`, `Every dollar for ${r.name} is accounted for.`, r.pids[0]);
    }
  }
  if (done.length) useRegions.setState({ done });
  const month = Math.floor(h / MONTH);
  if (month > S().month) {
    const mood = { ...S().mood };
    for (const r of list) {
      const p = S().posts[r.id], who = p && personFor(r.id, p.salt), had = mood[r.id] ?? 0;
      const to = !p || !who ? 0 : (p.budget <= 0 ? MINISTER.neglect * 3 : 0) + MINISTER.abuse * Math.max(0, skimShare(who) - 0.1) * 6 - MINISTER.care * who.stats.competence * (p.policy === 'order' ? 1.5 : 1) * (p.budget > 0 ? 1 : 0);
      const next = Math.round((had + (to - had) / MINISTER.oust.months) * 100) / 100;
      if (Math.abs(next) < 0.05) delete mood[r.id]; else mood[r.id] = next;
      if (p && who && next >= 3 && had < 3) news('MEDIUM', `${r.name} blames ${who.name}`, 'Money meant for them has not reached them. An audit would show where it went.', r.pids[0]);
    }
    useRegions.setState({ month, mood });
  }
}

setRegionMood((pid) => { const m = S().mood; if (!Object.keys(m).length) return 0; const r = regionOf(pid); return r ? m[r.id] ?? 0 : 0; });
