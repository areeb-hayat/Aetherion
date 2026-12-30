/**
 * What runs by itself until we say stop (S12, war spec 18): generals who run a front to our aim, and rules that keep units and stocks up to a number. They use the same
 * orders, prices and refusals as our own hand, never touch a unit we have kept for ourselves or one already under orders, and every turn's work is told in the account.
 * Saved with the campaign ('aetherion-standing').
 */
import { amountGoods, amountOf } from '@/lib/amount';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { STANDING, type GroupAim } from '@/config/govern';
import { STOCKS, TURN_DAYS, type StockId } from '@/config/stockpiles';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { INSTALLATION_LABEL, RAISED_AT } from '@/config/installations';
import { ROLES } from '@/config/combat';
import type { SlotId } from '@/config/people';
import { landmass, neighbours } from '@/sim/graph';
import { isLake, linkZones, zoneById, zoneProvince } from '@/sim/zones';
import { mainZone } from '@/store/zonePlace';
import { ZONE_CAP } from '@/config/combatDictionary';
import { distanceKm } from '@/sim/movement';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { assaultPlan, launchAssault } from '@/store/assault';
import { assignCommander, COMMAND_SLOTS } from '@/store/command';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { frontierWith } from '@/store/landWar';
import { useNotificationStore } from '@/store/notificationStore';
import { holderOf } from '@/store/peopleStore';
import { recruitOptions } from '@/store/recruit';
import { useSimStore } from '@/store/simStore';
import { buy, listingsFor, stockOf } from '@/store/stockpiles';
import { coBelligerents, controllerOf, foesIn, mapEnemies, usableBases, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { gameDate, money } from '@/lib/format';

const TURN = TURN_DAYS * 24;
/** Several brigades under one name (docs/SPEC_DOMINATION.md 5.2): the front they stand on, zone after zone, and the one order they have there. */
export interface Group { name: string; ids: string[]; line?: number[]; aim?: GroupAim; /** They attack only where the chance to win is at least this. */ mark?: number; /** The general who leads them. */ slot?: SlotId;
  /** The line lies on enemy ground: they go there, and hold it once it is ours. */ goal?: boolean; /** Units the staff has sent: they stop when the order changes. */ sent?: string[]; /** Where they have attacked: how often, and when last. */ tried?: Record<number, { n: number; at: number }> }
export type Rule = { id: string; kind: 'units'; type: UnitType; keep: number; stuck?: string } | { id: string; kind: 'stock'; res: StockId; above: number; stuck?: string };
interface State {
  rules: Rule[];
  /** Units taken by hand: their group's order leaves them alone until they are given back. */
  apart: Record<string, true>;
  /** Where new brigades march once they are ready (S13). */
  rally: number | null;
  groups: Group[];
  /** What was done by itself this turn, for the turn account. */
  done: string[];
  seq: number; week: number;
}
const fresh = (): State => ({ rules: [], apart: {}, groups: [], rally: null, done: [], seq: 0, week: 0 });
export const useStanding = create<State>()(persist(fresh, { name: 'aetherion-standing', version: 1, storage: deferredStorage<State>() }));
export const resetStanding = () => useStanding.setState(fresh(), true);

const S = () => useStanding.getState(), U = () => useUnitStore.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor();
const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
type Result = { ok: boolean; reason?: string };

/* ---- army groups ------------------------------------------------------------------------------------------------------------------------- */

/** Whose wars we fight against, our own first and those where we only help: who leads the other side, and whom we help there (null: it is our war). */
export function foesWeFace(us: string): { foe: string; beside: string | null }[] {
  const out: { foe: string; beside: string | null }[] = [];
  for (const w of Object.values(useDiplomacyStore.getState().wars)) {
    if (w.attacker === us || w.attackerAllies.includes(us)) out.push({ foe: w.defender, beside: w.attacker === us ? null : w.attacker });
    else if (w.defender === us || w.defenderAllies.includes(us)) out.push({ foe: w.attacker, beside: w.defender === us ? null : w.defender });
  }
  return out.sort((a, b) => Number(!!a.beside) - Number(!!b.beside)).filter((x, i, l) => l.findIndex((y) => y.foe === x.foe) === i);
}
/** The generals who can lead a group. */
export const generals = (): { slot: SlotId; name: string; label: string }[] => COMMAND_SLOTS.map((slot) => { const p = holderOf(me()!, slot); return { slot, name: p.name, label: p.role.label }; });

const land = (p: number) => { const w = useWorldStore.getState().provinces.get(p); return !!w && !w.isSea; };
const our = (p: number) => { const h = controllerOf(p); return land(p) && (h === me() || coBelligerents(h, me()!)); }, theirs = (p: number) => land(p) && mapEnemies(controllerOf(p), me()!);
const edge = (p: number) => our(p) && neighbours(p).some(theirs);
/** Steps from any of these places over ground that `go` allows, as far as `most`. */
function stepsFrom(starts: Iterable<number>, go: (p: number) => boolean, most: number): Map<number, number> {
  const d = new Map([...starts].map((p) => [p, 0])), queue = [...d.keys()];
  for (let i = 0; i < queue.length; i++) { const n = d.get(queue[i])!; if (n < most) for (const q of neighbours(queue[i])) if (!d.has(q) && go(q)) { d.set(q, n + 1); queue.push(q); } }
  return d;
}
/** The zones from one zone to another, for a line that is drawn faster than the map can follow; null: no way over land. */
export function zonesBetween(a: number, b: number, over: (p: number) => boolean = land): number[] | null {
  const from = zoneProvince(a), to = zoneProvince(b); if (from === to) return [b];
  const prev = new Map([[from, -1]]), queue = [from];
  for (let i = 0; i < queue.length && !prev.has(to) && i < 600; i++) for (const q of neighbours(queue[i])) if (!prev.has(q) && (q === to || over(q))) { prev.set(q, queue[i]); queue.push(q); }
  if (!prev.has(to)) return null; const path = [to]; while (path[0] !== from) path.unshift(prev.get(path[0])!);
  const out: number[] = []; for (let i = 1; i < path.length; i++) for (const z of linkZones(path[i - 1], path[i])) if (z !== a && !out.includes(z)) out.push(z);
  if (out[out.length - 1] !== b) out.push(b); return out;
}
/** A line through the middles of these provinces, in the order they lie along the old one. */
function lineThrough(pids: readonly number[], along: readonly number[]): number[] {
  const at = (p: number) => useWorldStore.getState().provinces.get(p)!.centroid, a = at(zoneProvince(along[0])), b = at(zoneProvince(along[along.length - 1])), dx = b[0] - a[0], dy = b[1] - a[1];
  const list = [...new Set(pids)].map((p) => ({ p, k: at(p)[0] * dx + at(p)[1] * dy })).sort((x, y) => x.k - y.k || x.p - y.p).map((x) => mainZone(x.p));
  return list.reduce<number[]>((l, z) => { if (!l.length) return [z]; for (const q of zonesBetween(l[l.length - 1], z, our) ?? zonesBetween(l[l.length - 1], z) ?? [z]) if (!l.includes(q)) l.push(q); return l; }, []);
}
const provs = (line: readonly number[]) => [...new Set(line.map(zoneProvince))];

export const groupOf = (id: string): Group | undefined => S().groups.find((g) => g.ids.includes(id));
const change = (name: string, patch: Partial<Group>) => useStanding.setState((s) => ({ groups: s.groups.map((g) => (g.name === name ? { ...g, ...patch } : g)) }));
/** Keep these units together under a name (the same name again: the new list). A unit belongs to one group. */
export const keepGroup = (name: string, ids: readonly string[]): void => useStanding.setState((s) => ({ groups: [...s.groups.filter((g) => g.name !== name).map((g) => ({ ...g, ids: g.ids.filter((id) => !ids.includes(id)) })).filter((g) => g.ids.length), { ...s.groups.find((g) => g.name === name), name, ids: [...ids] }] }));
/** Those the staff has sent off stop where they are. */
const stopSent = (g?: Group): void => { const sent = new Set(g?.sent ?? []), us = me(); for (const u of U().units) if (sent.has(u.id) && u.nation === us && u.order?.kind === 'MOVE') { staffed.add(u.id); U().halt(u.id); } };
export const dropGroup = (name: string): void => { stopSent(S().groups.find((g) => g.name === name)); useStanding.setState((s) => ({ groups: s.groups.filter((g) => g.name !== name) })); };
/** "First army", "Second army": a name nobody has yet. */
export const freeName = (): string => { const nth = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'], had = new Set(S().groups.map((g) => g.name)); return nth.map((x) => `${x} army`).find((x) => !had.has(x)) ?? `Army ${S().groups.length + 1}`; };
/** Every brigade of ours near the front with a country, as one group on that front. */
export function groupOnFront(foe: string): Result {
  const us = me()!, front = frontierWith(us, foe).filter((p) => controllerOf(p) === us); if (!front.length) return { ok: false, reason: 'Our land does not touch theirs' };
  const ids = U().units.filter((u) => free(us)(u) && !groupOf(u.id) && front.some((p) => landmass(p) === landmass(u.location) && distanceKm(p, u.location) <= STANDING.reachKm)).map((u) => u.id);
  if (!ids.length) return { ok: false, reason: 'No free brigade stands near it' };
  const name = freeName(); keepGroup(name, ids);
  const c = (p: number) => useWorldStore.getState().provinces.get(p)!.centroid, xs = front.map((p) => c(p)[0]), ys = front.map((p) => c(p)[1]), wide = Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys), ends = [...front].sort((a, b) => c(a)[wide ? 0 : 1] - c(b)[wide ? 0 : 1] || a - b);
  return setFront(name, lineThrough(front, [mainZone(ends[0]), mainZone(ends[ends.length - 1])]));
}
/** The line this group stands on. A line on enemy ground is where it goes. */
export function setFront(name: string, line: readonly number[]): Result {
  const g = S().groups.find((x) => x.name === name); if (!g || !line.length) return { ok: false, reason: 'Draw the front over land' };
  change(name, { line: [...line], tried: {} }); return orderGroup(name, provs(line).some(theirs) ? 'push' : g.aim === 'push' ? 'push' : 'hold');
}
export function orderGroup(name: string, aim: GroupAim): Result {
  const g = S().groups.find((x) => x.name === name), us = me()!; if (!g) return { ok: false, reason: 'No such group' };
  if (!g.line?.length) return { ok: false, reason: 'Draw its front first' };
  const at = provs(g.line);
  if (aim === 'push' && !foesWeFace(us).length) return { ok: false, reason: 'We are at war with nobody' };
  let line = g.line;
  if (aim === 'back') {
    const deep = stepsFrom([...useWorldStore.getState().provinces.keys()].filter(edge), our, 12);
    if (!deep.size) return { ok: false, reason: 'No enemy stands before it' };
    const back = at.map((p) => (our(p) ? [...neighbours(p)].filter((q) => our(q) && (deep.get(q) ?? 0) > (deep.get(p) ?? 0)).sort((a, b) => distanceKm(a, p) - distanceKm(b, p) || a - b)[0] ?? p : [...deep.entries()].filter(([, n]) => n === 1).map(([q]) => q).sort((a, b) => distanceKm(a, p) - distanceKm(b, p) || a - b)[0] ?? p));
    if (back.every((p, i) => p === at[i])) return { ok: false, reason: 'There is no ground of ours behind it' };
    line = lineThrough(back, g.line);
  }
  stopSent(g);
  const taken = new Set(S().groups.filter((x) => x.name !== name && x.aim).map((x) => x.slot)), slot = g.slot ?? COMMAND_SLOTS.find((x) => !taken.has(x));
  if (slot) assignCommander(g.ids, holderOf(us, slot).id);
  // what falls back holds the new line
  change(name, { aim: aim === 'back' ? 'hold' : aim, line, slot, sent: [], goal: aim === 'push' && at.some(theirs) });
  const said = runGroup(us, S().groups.find((x) => x.name === name)!); useStanding.setState((s) => ({ done: [...s.done, ...said] }));
  return { ok: true };
}
export const setMark = (name: string, mark: number): void => change(name, { mark });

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
/** Taken by hand, or given back to its group. */
export const keepApart = (id: string, on: boolean): void => useStanding.setState((s) => { const apart = { ...s.apart }; if (on) apart[id] = true; else delete apart[id]; return { apart }; });

/** Whom the staff has moved since an order was last looked at: these were not taken by hand. */
const staffed = new Set<string>();
/** After an order of ours: a unit of a group that we moved ourselves leaves the group's order (store/undo asks, for every order there is). */
export function takenByHand(was: readonly Unit[]): void {
  const groups = S().groups.filter((g) => g.aim); if (groups.length) {
    const old = new Map(was.map((u) => [u.id, u])), ids = new Set(groups.flatMap((g) => g.ids)), mine = U().units.filter((u) => ids.has(u.id) && !staffed.has(u.id) && !S().apart[u.id]).filter((u) => { const o = old.get(u.id); return o && (o.order !== u.order || o.location !== u.location || o.aim !== u.aim || o.posture !== u.posture); });
    if (mine.length) useStanding.setState((s) => ({ apart: { ...s.apart, ...Object.fromEntries(mine.map((u) => [u.id, true as const])) } }));
  }
  staffed.clear();
}
export const giveBack = (ids: readonly string[]): void => useStanding.setState((s) => ({ apart: Object.fromEntries(Object.entries(s.apart).filter(([id]) => !ids.includes(id))) }));

const free = (us: string) => (u: Unit) => u.nation === us && u.strength > 0 && isActive(u) && !u.order && !S().apart[u.id] && domainOfType(u.type) === 'land';

/** One group's turn: tired units back to a base, the attacks that are worth it, and everybody else spread along the line. */
function runGroup(us: string, g: Group): string[] {
  if (!g.line?.length || !g.aim) return [];
  const store = U(), ours = free(us), said: string[] = [], took = new Set<string>(), W = useWorldStore.getState().provinces, tried = { ...g.tried }, mark = g.mark ?? STANDING.mark, men = () => U().units.filter((u) => g.ids.includes(u.id) && ours(u) && !took.has(u.id));
  const take = (u: Unit, r: Result) => { if (r.ok) { took.add(u.id); staffed.add(u.id); } return r.ok; }, many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
  const bases = usableBases(us, 'ACADEMY').map((b) => b.province); let tired = 0;
  for (const u of men().filter((x) => x.strength < STANDING.heal)) { const b = bases.filter((p) => landmass(p) === landmass(u.location)).sort((x, y) => distanceKm(u.location, x) - distanceKm(u.location, y) || x - y)[0]; if (b !== undefined && b !== u.location && take(u, store.move(u.id, b))) tired++; }
  if (tired) said.push(`${many(tired, 'tired unit goes', 'tired units go')} back to heal`);
  let line = g.line, aim: GroupAim = g.aim; const on = provs(line);
  if (aim === 'push' && g.goal && !on.some(theirs)) { aim = 'hold'; said.push('it has reached its line and holds it'); }
  if (aim === 'push') {
    // the ground before it: beside its line and beside where its men stand; the way to a goal comes first, then what is held least
    const from = new Set([...on, ...men().map((u) => u.location)].filter(our)), goal = g.goal ? stepsFrom(on.filter(theirs), (p) => land(p), 14) : null;
    const reach = [...new Set([...from].flatMap((p) => [...neighbours(p)]))].filter(theirs).map((p) => ({ p, far: goal?.get(p) ?? (goal ? 99 : 0), held: U().units.filter((u) => u.location === p && u.strength > 0 && mapEnemies(u.nation, us)).length, worth: W.get(p)?.data.value ?? 0 }))
      .sort((a, b) => a.far - b.far || a.held - b.held || b.worth - a.worth || a.p - b.p).slice(0, STANDING.looks);
    let sent = 0; const at: string[] = [];
    for (const { p } of reach) {
      const last = tried[p]; if (last && now() - last.at < last.n * STANDING.again * TURN) continue; // where it was thrown back it waits longer each time
      const pool = men().filter((u) => u.strength >= STANDING.heal && landmass(u.location) === landmass(p) && distanceKm(u.location, p) <= STANDING.reachKm).sort((a, b) => distanceKm(a.location, p) - distanceKm(b.location, p) || (a.id < b.id ? -1 : 1));
      for (const n of STANDING.waves) {
        const ids = pool.slice(0, n).map((u) => u.id); if (!ids.length) break;
        const plan = assaultPlan(ids, p); // the same forecast we are shown ourselves
        if (plan.ok && plan.win >= mark) { const r = launchAssault(ids, p); if (r.ok) { for (const id of ids) { took.add(id); staffed.add(id); } sent += ids.length; at.push(place(p)); tried[p] = { n: (last?.n ?? 0) + 1, at: now() }; } break; }
        if (n >= pool.length) break;
      }
    }
    if (sent) said.push(`${many(sent, 'unit attacks', 'units attack')} ${at.slice(0, 2).join(' and ')}${at.length > 2 ? ` and ${at.length - 2} more places` : ''}`);
    else if (reach.length) said.push(`no attack: nowhere better than ${Math.round(mark * 10)} in 10`);
    // the line goes forward with them
    if (!g.goal) { const near = stepsFrom(from, our, 1), next = [...near.keys()].filter(edge); if (next.length) line = lineThrough(next, line); }
  }
  // the rest stand along the line, as far from each other as it allows; whoever stands well stays
  const held = line.filter((z) => our(zoneProvince(z)) && !isLake(zoneById(z)!) && !foesIn(us, zoneProvince(z), z)), posts = held.length ? held : lineThrough([...stepsFrom(on.filter(our).length ? on.filter(our) : men().map((u) => u.location), our, 8).keys()].filter(edge).slice(0, 8), line).filter((z) => our(zoneProvince(z)));
  const rest = U().units.filter((u) => g.ids.includes(u.id) && u.nation === us && u.strength > 0 && !took.has(u.id) && !S().apart[u.id] && domainOfType(u.type) === 'land' && isActive(u)), full = Math.min(ZONE_CAP, Math.max(1, Math.ceil(rest.length / Math.max(1, posts.length))));
  const at = new Map<number, number>(), loose: Unit[] = [], end = (u: Unit) => (u.order?.kind === 'MOVE' ? u.aim ?? mainZone(u.order.path[u.order.path.length - 1]) : u.zone ?? mainZone(u.location));
  for (const u of rest) { const i = posts.indexOf(end(u)); if (i >= 0 && (at.get(i) ?? 0) < full) at.set(i, (at.get(i) ?? 0) + 1); else if (!u.order) loose.push(u); }
  let go = 0;
  while (posts.length && loose.length) {
    // the emptiest stretch of the line, and the nearest of those who are free
    const used = [...at.keys()]; let best = -1, far = -1; for (let i = 0; i < posts.length; i++) { if ((at.get(i) ?? 0) >= full) continue; const d = used.length ? Math.min(...used.map((j) => Math.abs(i - j))) : -Math.abs(i - (posts.length - 1) / 2) + posts.length; if (d > far) { far = d; best = i; } }
    if (best < 0) break; const z = posts[best], p = zoneProvince(z), u = loose.sort((a, b) => distanceKm(a.location, p) - distanceKm(b.location, p) || (a.id < b.id ? -1 : 1)).shift()!;
    if (take(u, u.location === p ? store.placeOnZone(u.id, z) : store.move(u.id, p, z))) go++; at.set(best, (at.get(best) ?? 0) + 1);
  }
  if (go) said.push(`${many(go, 'unit takes', 'units take')} post along the line`);
  // on the defensive they dig in
  for (const u of men()) if (ROLES[u.type]?.holds && posts.includes(end(u)) && (aim === 'hold' ? !u.posture : u.posture === 'ENTRENCH')) { staffed.add(u.id); store.setPosture(u.id, aim === 'hold' ? 'ENTRENCH' : 'HOLD'); }
  const marching = new Set(U().units.filter((u) => u.order?.kind === 'MOVE').map((u) => u.id));
  change(g.name, { aim, line, tried, goal: aim === 'push' && g.goal, sent: [...new Set([...(g.sent ?? []), ...took])].filter((id) => marching.has(id)) });
  return said.length ? [`${g.name}: ${said.join('; ')}.`] : [];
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
  const done: string[] = [], have = new Set(U().units.map((u) => u.id));
  useStanding.setState((s) => ({ week, done: [], groups: s.groups.map((g) => (g.ids.every((id) => have.has(id)) ? g : { ...g, ids: g.ids.filter((id) => have.has(id)) })).filter((g) => g.ids.length) }));
  for (const g of S().groups) done.push(...runGroup(us, g)); staffed.clear();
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

