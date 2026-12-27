/**
 * What runs by itself until we say stop (S12, war spec 18): generals who run a front to our aim, and rules that keep units and stocks up to a number. They use the same
 * orders, prices and refusals as our own hand, never touch a unit we have kept for ourselves or one already under orders, and every turn's work is told in the account.
 * Saved with the campaign ('aetherion-standing').
 */
import { amountGoods, amountOf } from '@/lib/amount';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { STANDING, type FrontAim } from '@/config/govern';
import { STOCKS, TURN_DAYS, type StockId } from '@/config/stockpiles';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { INSTALLATION_LABEL, RAISED_AT } from '@/config/installations';
import { ROLES } from '@/config/combat';
import type { SlotId } from '@/config/people';
import { landmass } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { useAiCampaign } from '@/store/aiCampaign';
import { assaultPlan } from '@/store/assault';
import { assignCommander, COMMAND_SLOTS } from '@/store/command';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { frontierWith, planOffensive } from '@/store/landWar';
import { useNotificationStore } from '@/store/notificationStore';
import { holderOf } from '@/store/peopleStore';
import { recruitOptions } from '@/store/recruit';
import { useSimStore } from '@/store/simStore';
import { buy, listingsFor, stockOf } from '@/store/stockpiles';
import { controllerOf, usableBases, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { gameDate, money } from '@/lib/format';

const TURN = TURN_DAYS * 24;
export interface Front { foe: string; slot: SlotId; aim: FrontAim; /** The province to take. */ target?: number; since: number; /** Units he has sent off: they stop when we take command back. */ sent?: string[]; /** Where he has attacked: how often, and when last. */ tried?: Record<number, { n: number; at: number }> }
export type Rule = { id: string; kind: 'units'; type: UnitType; keep: number; stuck?: string } | { id: string; kind: 'stock'; res: StockId; above: number; stuck?: string };
interface State {
  fronts: Front[]; rules: Rule[];
  /** Units we command ourselves: no general moves them. */
  apart: Record<string, true>;
  /** Where new brigades march once they are ready (S13). */
  rally: number | null;
  /** Groups we have named, to pick again with one click (S13). */
  groups: { name: string; ids: string[] }[];
  /** What was done by itself this turn, for the turn account. */
  done: string[];
  seq: number; week: number;
}
const fresh = (): State => ({ fronts: [], rules: [], apart: {}, groups: [], rally: null, done: [], seq: 0, week: 0 });
export const useStanding = create<State>()(persist(fresh, { name: 'aetherion-standing', version: 1, storage: deferredStorage<State>() }));
export const resetStanding = () => useStanding.setState(fresh(), true);

const S = () => useStanding.getState(), U = () => useUnitStore.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor();
const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
type Result = { ok: boolean; reason?: string };

/* ---- fronts ------------------------------------------------------------------------------------------------------------------------------- */

/** Whose wars we fight against, our own first and those where we only help: who leads the other side, and whom we help there (null: it is our war). */
export function foesWeFace(us: string): { foe: string; beside: string | null }[] {
  const out: { foe: string; beside: string | null }[] = [];
  for (const w of Object.values(useDiplomacyStore.getState().wars)) {
    if (w.attacker === us || w.attackerAllies.includes(us)) out.push({ foe: w.defender, beside: w.attacker === us ? null : w.attacker });
    else if (w.defender === us || w.defenderAllies.includes(us)) out.push({ foe: w.attacker, beside: w.defender === us ? null : w.defender });
  }
  return out.sort((a, b) => Number(!!a.beside) - Number(!!b.beside)).filter((x, i, l) => l.findIndex((y) => y.foe === x.foe) === i);
}
const fighting = (foe: string) => foesWeFace(me()!).some((x) => x.foe === foe);
/** The generals who can take a front. */
export const generals = (): { slot: SlotId; name: string; label: string }[] => COMMAND_SLOTS.map((slot) => { const p = holderOf(me()!, slot); return { slot, name: p.name, label: p.role.label }; });

export function giveFront(foe: string, slot: SlotId, aim: FrontAim, target?: number): Result {
  if (!fighting(foe)) return { ok: false, reason: `We are not at war with ${nm(foe)}` };
  if (!COMMAND_SLOTS.includes(slot)) return { ok: false, reason: 'Only a general can run a front' };
  if (aim === 'take' && (target === undefined || controllerOf(target) !== foe)) return { ok: false, reason: 'Pick a province the enemy holds' };
  if (S().fronts.some((f) => f.slot === slot && f.foe !== foe)) return { ok: false, reason: 'That general runs another front' };
  useStanding.setState((s) => ({ fronts: [...s.fronts.filter((f) => f.foe !== foe), { foe, slot, aim, target: aim === 'take' ? target : undefined, since: now() }] }));
  return { ok: true };
}
/** Ours again: the units he sent off stop where they are and wait for our word. */
export const takeBackFront = (foe: string): void => {
  const sent = new Set(S().fronts.find((f) => f.foe === foe)?.sent ?? []), us = me();
  useStanding.setState((s) => ({ fronts: s.fronts.filter((f) => f.foe !== foe) }));
  for (const u of U().units) if (sent.has(u.id) && u.nation === us && u.order?.kind === 'MOVE') U().halt(u.id);
};
/** Keep these units together under a name (the same name again: the new list). */
export const keepGroup = (name: string, ids: readonly string[]): void => useStanding.setState((s) => ({ groups: [...s.groups.filter((g) => g.name !== name), { name, ids: [...ids] }] }));
export const dropGroup = (name: string): void => useStanding.setState((s) => ({ groups: s.groups.filter((g) => g.name !== name) }));
/** New brigades gather here from now on; null: they stay at their base. */
export const rallyAt = (pid: number | null): void => useStanding.setState({ rally: pid });
/** Send on the brigades that were ready since last turn and still stand at a base. */
function runRally(us: string, h: number): string[] {
  const pid = S().rally;
  if (pid === null) return [];
  if (controllerOf(pid) !== us) { rallyAt(null); return [`New units no longer gather at ${place(pid)}: we do not hold it.`]; }
  const base = new Set(U().installations.filter((i) => i.nation === us).map((i) => i.province));
  const sent = U().units.filter((u) => free(us)(u) && u.born !== undefined && u.born > 0 && u.born > h - 2 * TURN && u.location !== pid && base.has(u.location)).filter((u) => U().move(u.id, pid).ok).length;
  return sent ? [`${sent} new ${sent === 1 ? 'unit marches' : 'units march'} to ${place(pid)}.`] : [];
}
/** Keep a unit under our own hand, or let the generals have it. */
export const keepApart = (id: string, on: boolean): void => useStanding.setState((s) => { const apart = { ...s.apart }; if (on) apart[id] = true; else delete apart[id]; return { apart }; });

const free = (us: string) => (u: Unit) => u.nation === us && u.strength > 0 && isActive(u) && !u.order && !S().apart[u.id] && domainOfType(u.type) === 'land';

/** One front's week: tired units back to a base, gaps filled, a reserve kept near, and the attack if that is the aim. */
function runFront(us: string, f: Front): string[] {
  const store = U(), said: string[] = [], took = new Set<string>(), who = holderOf(us, f.slot), ours = free(us);
  const edge = frontierWith(us, f.foe).filter((p) => controllerOf(p) === us);
  if (!edge.length) return [];
  const bases = usableBases(us, 'ACADEMY').map((b) => b.province), closest = (from: number, list: readonly number[]) => [...list].filter((p) => landmass(p) === landmass(from)).sort((a, b) => distanceKm(from, a) - distanceKm(from, b) || a - b)[0];
  // the troops of this front: no garrison from the other end of the country, and none that stands on another border we fight on (playtest 2026-12-24)
  const others = new Set(foesWeFace(us).map((x) => x.foe).filter((n) => n !== f.foe).flatMap((n) => frontierWith(us, n)));
  const near = (u: Unit) => !others.has(u.location) && edge.some((p) => landmass(p) === landmass(u.location) && distanceKm(p, u.location) <= STANDING.reachKm);
  let moves = 0;
  const go = (u: Unit, to: number) => { if (moves >= STANDING.moves || !store.order(u.id, to)) return false; moves++; took.add(u.id); return true; };
  // tired units go back
  let tired = 0;
  for (const u of store.units.filter((x) => ours(x) && x.strength < STANDING.heal && near(x))) { const b = closest(u.location, bases); if (b !== undefined && b !== u.location && go(u, b)) tired++; }
  if (tired) said.push(`${tired} tired ${tired === 1 ? 'unit' : 'units'} sent back to heal`);
  // the attack comes first where there is one to make
  if (f.aim !== 'hold') {
    if (f.aim === 'take' && f.target !== undefined && controllerOf(f.target) === f.foe) useAiCampaign.setState((s) => ({ goals: { ...s.goals, [`${us}>${f.foe}`]: { pid: f.target!, at: now(), left: 1 } } }));
    let sent = 0;
    const at: string[] = [], tried = { ...f.tried };
    for (const plan of planOffensive(us, f.foe, [], (u) => ours(u) && !took.has(u.id) && near(u))) {
      // the same forecast we are shown ourselves; and where he was thrown back he waits longer each time before he tries again
      const odds = assaultPlan([...plan.units], plan.target), last = tried[plan.target];
      if (!odds.ok || (odds.verdict !== 'strong' && odds.verdict !== 'fair')) continue;
      if (last && now() - last.at < last.n * STANDING.again * TURN) continue;
      const before = sent;
      for (const id of plan.units) if (store.order(id, plan.target)) { sent++; took.add(id); }
      if (sent > before) { at.push(place(plan.target)); tried[plan.target] = { n: (last?.n ?? 0) + 1, at: now() }; }
    }
    if (sent) said.push(`${sent} ${sent === 1 ? 'unit attacks' : 'units attack'} ${at.slice(0, 2).join(' and ')}${at.length > 2 ? ` and ${at.length - 2} more places` : ''}`);
    f = { ...f, tried };
  }
  // then the gaps in the line
  const held = new Map<number, number>();
  for (const u of U().units) if (u.nation === us && u.strength > 0 && ROLES[u.type]?.holds) { const at = u.order?.kind === 'MOVE' ? u.order.path[u.order.path.length - 1] : u.location; held.set(at, (held.get(at) ?? 0) + 1); }
  const spare = () => U().units.filter((u) => ours(u) && !took.has(u.id) && ROLES[u.type]?.holds && u.strength >= STANDING.heal && near(u) && ((held.get(u.location) ?? 0) > 1 || !edge.includes(u.location)));
  let filled = 0;
  for (const p of edge.filter((x) => !held.get(x)).sort((a, b) => (useWorldStore.getState().provinces.get(b)?.data.value ?? 0) - (useWorldStore.getState().provinces.get(a)?.data.value ?? 0) || a - b)) {
    const u = spare().filter((x) => landmass(x.location) === landmass(p)).sort((a, b) => distanceKm(a.location, p) - distanceKm(b.location, p) || (a.id < b.id ? -1 : 1))[0];
    if (!u || moves >= STANDING.moves) break;
    if (go(u, p)) { filled++; held.set(p, 1); }
  }
  if (filled) said.push(`${filled} ${filled === 1 ? 'gap' : 'gaps'} in the line filled`);
  // and a reserve at the base nearest the front, ours or leased
  const rest = spare().filter((u) => !bases.includes(u.location)), post = [...bases].filter((b) => edge.some((p) => landmass(p) === landmass(b))).sort((a, b) => Math.min(...edge.map((p) => distanceKm(a, p))) - Math.min(...edge.map((p) => distanceKm(b, p))) || a - b)[0];
  let back = 0;
  if (post !== undefined) for (const u of rest.sort((a, b) => distanceKm(a.location, post) - distanceKm(b.location, post) || (a.id < b.id ? -1 : 1)).slice(0, Math.ceil(rest.length * STANDING.reserve))) if (!edge.includes(u.location) && go(u, post)) back++;
  if (back) said.push(`${back} in reserve near ${place(post!)}`);
  // on the defensive they dig in
  if (f.aim === 'hold') for (const u of U().units) if (ours(u) && !took.has(u.id) && edge.includes(u.location) && !u.posture && ROLES[u.type]?.holds) store.setPosture(u.id, 'ENTRENCH');
  if (f.aim !== 'hold') for (const u of U().units) if (ours(u) && u.posture === 'ENTRENCH' && edge.includes(u.location)) store.setPosture(u.id, 'HOLD');
  if (took.size) assignCommander([...took], who.id);
  const marching = new Set(U().units.filter((u) => u.order?.kind === 'MOVE').map((u) => u.id)), sentNow = [...new Set([...(f.sent ?? []), ...took])].filter((id) => marching.has(id));
  useStanding.setState((s) => ({ fronts: s.fronts.map((x) => (x.foe === f.foe ? { ...x, sent: sentNow, tried: f.tried } : x)) }));
  if (f.aim === 'take' && f.target !== undefined && controllerOf(f.target) === us) { said.push(`${place(f.target)} is taken`); giveFront(f.foe, f.slot, 'hold'); }
  return said.length ? [`${who.name}, against ${nm(f.foe)}: ${said.join('; ')}.`] : [];
}

/* ---- rules -------------------------------------------------------------------------------------------------------------------------------- */

export function addUnitRule(type: UnitType, keep: number): Result {
  if (!UNIT_TYPES[type] || !(keep > 0)) return { ok: false, reason: 'Say how many to keep' };
  return add((id) => ({ id, kind: 'units', type, keep: Math.round(keep) }), (r) => r.kind === 'units' && r.type === type);
}
export function addStockRule(res: StockId, above: number): Result {
  if (!STOCKS[res] || !(above > 0)) return { ok: false, reason: 'Say how much to keep' };
  return add((id) => ({ id, kind: 'stock', res, above: Math.round(above) }), (r) => r.kind === 'stock' && r.res === res);
}
function add(make: (id: string) => Rule, same: (r: Rule) => boolean): Result {
  const rest = S().rules.filter((r) => !same(r));
  if (rest.length >= STANDING.rules) return { ok: false, reason: `At most ${STANDING.rules} standing orders` };
  useStanding.setState((s) => ({ seq: s.seq + 1, rules: [...rest, make(`o${s.seq + 1}`)] }));
  return { ok: true };
}
export const dropRule = (id: string): void => useStanding.setState((s) => ({ rules: s.rules.filter((r) => r.id !== id) }));
/** "1 infantry brigade", "4 anti-ship batteries": the word for so many of a kind. */
export const unitWords = (t: UnitType, n = 2): string => { const w = UNIT_TYPES[t].label.replace(/^(?!SAM)[A-Z](?=[a-z-])/, (c) => c.toLowerCase()); return n === 1 || /aircraft$/.test(w) ? w : w.endsWith('y') ? `${w.slice(0, -1)}ies` : `${w}s`; };
export const ruleWords = (r: Rule): string => (r.kind === 'units' ? `Keep ${r.keep} ${unitWords(r.type, r.keep)}` : `Keep ${STOCKS[r.res].label.toLowerCase()} above ${amountOf(r.res, r.above)}`);
/** How many of the kind we have, forming ones too. */
export const haveOf = (type: UnitType): number => U().units.filter((u) => u.nation === me() && u.type === type && (u.strength > 0 || !isActive(u))).length;

function runUnits(us: string, r: Rule & { kind: 'units' }): { did?: string; stuck?: string } {
  let made = 0, stuck: string | undefined;
  for (let k = 0; k < STANDING.orders && haveOf(r.type) < r.keep; k++) {
    const purse = useSimStore.getState().treasury, options = recruitOptions(us).filter((o) => o.type === r.type).sort((a, b) => Number(b.ok) - Number(a.ok) || b.cost - a.cost);
    const o = options.find((x) => x.ok && x.cost <= purse * STANDING.spend) ?? undefined, kind = RAISED_AT[domainOfType(r.type)];
    if (!o) { const cheap = options.filter((x) => x.ok).at(-1); stuck = cheap ? `it would cost ${money(cheap.cost)}, more than a tenth of the treasury` : options[0]?.reason ?? 'nothing of the kind can be raised'; break; }
    const spots = U().installations.filter((i) => i.nation === us && i.kind === kind && !i.lease && controllerOf(i.province) === us).sort((a, b) => U().occupancy(a) - U().occupancy(b) || a.province - b.province);
    if (!spots.length) { stuck = `it needs a ${INSTALLATION_LABEL[kind].toLowerCase()}`; break; }
    let ok = false;
    for (const s of spots) { const x = U().raise(r.type, s.province, o.code); if (x.ok) { ok = true; break; } stuck = x.reason; }
    if (!ok) break;
    made++; stuck = undefined;
  }
  return { did: made ? `${made} ${UNIT_TYPES[r.type].label.toLowerCase()} ${made === 1 ? 'unit' : 'units'} started, to keep ${r.keep}` : undefined, stuck };
}
function runStock(us: string, r: Rule & { kind: 'stock' }): { did?: string; stuck?: string } {
  const lack = r.above - stockOf(us, r.res);
  if (lack <= 0) return {};
  const purse = useSimStore.getState().treasury * STANDING.spend;
  let got = 0, spent = 0, stuck: string | undefined;
  for (const l of listingsFor(us, r.res).filter((x) => x.ok).sort((a, b) => a.price - b.price || (a.id < b.id ? -1 : 1))) {
    if (got >= lack - 1e-6) break;
    const n = Math.floor(Math.min(lack - got, l.units * l.arrives, (purse - spent) / Math.max(1e-9, l.price)));
    if (n < 1) { stuck = 'money is short'; continue; }
    const t0 = useSimStore.getState().treasury, x = buy(l.id, n);
    if (!x.ok) { stuck = x.reason; continue; }
    got += n; spent += t0 - useSimStore.getState().treasury;
  }
  if (got < lack - 1 && !stuck) stuck = 'nobody has more to sell us';
  return { did: got ? `${amountGoods(r.res, got)} bought for ${money(spent)}` : undefined, stuck: got >= lack - 1 ? undefined : stuck };
}

/** Once a turn. */
export function standingWeek(h: number): void {
  const week = Math.floor(h / TURN), us = me();
  if (S().week >= week || !us) return;
  const done: string[] = [], over = S().fronts.filter((f) => !fighting(f.foe));
  useStanding.setState((s) => ({ week, done: [], fronts: s.fronts.filter((f) => fighting(f.foe)) }));
  for (const f of over) done.push(`The war with ${nm(f.foe)} is over: ${holderOf(us, f.slot).name} hands the front back.`);
  for (const f of S().fronts) done.push(...runFront(us, f));
  done.push(...runRally(us, h));
  for (const r of S().rules) {
    const x = r.kind === 'units' ? runUnits(us, r) : runStock(us, r);
    if (x.did) done.push(`${x.did[0].toUpperCase()}${x.did.slice(1)}.`);
    // it asks once when it cannot go on, not every turn
    if (x.stuck !== r.stuck) {
      useStanding.setState((s) => ({ rules: s.rules.map((q) => (q.id === r.id ? { ...q, stuck: x.stuck } : q)) }));
      if (x.stuck) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DOMESTIC', severity: 'MEDIUM', headline: `A standing order waits: ${ruleWords(r).replace(/^K/, 'k')}`, detail: `${x.stuck[0].toUpperCase()}${x.stuck.slice(1)}. Change the order, or help it along.` });
    }
  }
  const alive = new Set(U().units.map((u) => u.id)), apart = Object.fromEntries(Object.entries(S().apart).filter(([id]) => alive.has(id)));
  useStanding.setState({ done, ...(Object.keys(apart).length !== Object.keys(S().apart).length ? { apart } : {}) });
}

