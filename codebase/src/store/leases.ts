/**
 * Bases abroad from week to week (S7b, war spec 14): rent, the end of a term, a host that wants us gone, and what a war or a new owner of
 * the land does to a lease. Runs in the turn's first phase, so what a war did today is only felt here next turn and nothing goes round in a
 * circle. What a lease costs is store/leaseTerms; signing one is a deal like any other (store/dealDesk).
 */
import { BASES } from '@/config/overseas';
import { RAISED_AT } from '@/config/installations';
import type { Severity } from '@/types';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';
import { pactPartnersOf } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { domainOfType, unitName } from '@/sim/units';
import { hasZones } from '@/sim/zones';
import { aiPay, aiReceive } from '@/store/aiTreasury';
import { moveTrust } from '@/store/bonds';
import { caseOf, foesOf, hours, me, nm, TURN_H, TURNS_A_YEAR } from '@/store/dealCase';
import { priceLease, quoteDeal, sendDeal } from '@/store/dealDesk';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { mostTurns, siteIn, sitesFor, standing, type LeaseItem } from '@/store/leaseTerms';
import { useNotificationStore } from '@/store/notificationStore';
import { baseCost, baseName, baseUpkeep, placeBases, setBases, useOverseasStore, type Base, type BaseKind } from '@/store/overseas';
import { useSimStore } from '@/store/simStore';
import { onStatecraftTurn } from '@/store/statecraft';
import { controllerOf, leaveBase, usableBases, useUnitStore } from '@/store/unitStore';
import { turnsText } from '@/lib/turnText';
import { useWorldStore } from '@/store/worldStore';

const L = BASES.lease;
type Result = { ok: boolean; reason?: string };
const D = () => useDiplomacyStore.getState();
const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'their country';
const books = () => useEconomyStore.getState();
const tell = (severity: Severity, headline: string, detail: string, pid?: number, id: string = crypto.randomUUID()) =>
  useNotificationStore.getState().push({ id, gameDate: gameDate(hours()), category: 'DIPLOMATIC', severity, headline, detail, ...(pid === undefined ? {} : { pid }) });
export const turnsTo = (at: number, h = hours()): number => Math.max(0, Math.ceil((at - h) / TURN_H));
export const baseTitle = (b: Pick<Base, 'kind' | 'tier' | 'province'>): string => `${baseName(b.kind, b.tier)} in ${place(b.province)}`;
const change = (id: string, to: Partial<Base>) => setBases((l) => l.map((b) => (b.id === id ? { ...b, ...to } : b)));

/* ---- the end of a lease ------------------------------------------------------------------------------------------------------------- */

/** The zone goes back, and what we had there leaves: ships put to sea, aircraft fly to another base, brigades are shipped home. In a war the brigades stay and
 *  fight. `ours`: the land itself is ours now, and the base with it. Returns the names of what was lost. */
export function endLease(b: Base, how: 'peace' | 'war' | 'ours'): string[] {
  setBases((l) => l.filter((x) => x.id !== b.id));
  const kind = BASES.kinds[b.kind].installation, lost: string[] = [];
  if (how === 'ours') {
    const s = useUnitStore.getState();
    if (useWorldStore.getState().provinces.get(b.province)?.nationId === b.owner && !s.installations.some((i) => i.province === b.province && i.kind === kind && !i.lease))
      useUnitStore.setState({ installations: [...s.installations, { id: `${b.owner}:${kind}:${b.province}`, nation: b.owner, province: b.province, kind, level: 1, zone: b.zone }], rev: s.rev + 1 });
  } else for (const { id } of useUnitStore.getState().units.filter((u) => u.nation === b.owner && u.location === b.province && !u.carrier && u.order?.kind !== 'TRANSFER' && RAISED_AT[domainOfType(u.type)] === kind)) {
    if (controllerOf(b.province) === b.owner || usableBases(b.owner, kind).some((i) => i.province === b.province)) break;
    const s = useUnitStore.getState(), u = s.units.find((x) => x.id === id)!, next = leaveBase(u, how === 'war');
    if (next === u) continue;
    if (!next) lost.push(unitName(u));
    useUnitStore.setState({ units: next ? s.units.map((x) => (x.id === id ? next : x)) : s.units.filter((x) => x.id !== id), rev: s.rev + 1 });
  }
  if (b.owner === me()) books().recompute();
  return lost;
}
/** What leaving before the term is up costs: part of the rent still to come. */
export const quitCost = (b: Base): number => (b.until === undefined || b.leaveBy !== undefined ? 0 : ((b.rent ?? 0) / TURNS_A_YEAR) * Math.min(L.quit, turnsTo(b.until)));
/** We give up a base of ours. */
export function closeBase(id: string): Result {
  const b = useOverseasStore.getState().bases.find((x) => x.id === id);
  if (!b || b.owner !== me()) return { ok: false, reason: 'Not one of ours' };
  const cost = quitCost(b);
  if (cost > 0) { spendTreasury(cost, 'bases'); aiReceive(b.host, cost); }
  endLease(b, 'peace');
  return { ok: true };
}
/** We tell a guest to leave our land. */
export function tellToLeave(id: string): Result {
  const b = useOverseasStore.getState().bases.find((x) => x.id === id);
  if (!b || b.host !== me()) return { ok: false, reason: 'That is not on our land' };
  if (b.leaveBy !== undefined) return { ok: false, reason: `They leave in ${turnsText(turnsTo(b.leaveBy))}` };
  D().applyDelta(b.owner, b.host, L.evict.regard);
  if (b.until !== undefined) moveTrust(b.owner, b.host, -L.evict.trust);
  change(id, { leaveBy: hours() + L.leave * TURN_H });
  return { ok: true };
}

/* ---- asking for one, and for more time ------------------------------------------------------------------------------------------------- */

export interface BaseOption { kind: BaseKind; tier: 1 | 2 | 3; label: string; cost: number; upkeep: number; rent: number; turns: number; place?: string; consent: 'likely' | 'refused'; says: string; ok: boolean; reason?: string }
const itemFor = (host: string, kind: BaseKind, size: 1 | 2 | 3, province?: number, turns?: number): LeaseItem => ({ kind: 'base', base: kind, size, province: province ?? sitesFor(host, kind)[0]?.province, turns: turns ?? L.standard });
/** What we could ask of a host, what it would cost, and how it would answer. */
export function baseOptions(host: string, province?: number): BaseOption[] {
  const us = me();
  if (!us || host === us) return [];
  const out: BaseOption[] = [];
  for (const kind of Object.keys(BASES.kinds) as BaseKind[]) for (const tier of [1, 2, 3] as const) {
    const item = priceLease(host, itemFor(host, kind, tier, province)), a = quoteDeal({ partner: host, turns: 1, give: [], get: [item] });
    out.push({ kind, tier, label: baseName(kind, tier).replace(/^./, (c) => c.toUpperCase()), cost: baseCost(kind, tier), upkeep: baseUpkeep(kind, tier), rent: item.rent ?? 0, turns: item.turns ?? L.standard, place: item.province === undefined ? undefined : place(item.province),
      consent: a.ok ? 'likely' : 'refused', ok: a.ok, reason: a.ok ? undefined : a.says, says: a.ok ? `They would lease it to us for ${money(item.rent ?? 0)} a year` : a.says });
  }
  return out;
}
export function requestBase(host: string, kind: BaseKind, tier: 1 | 2 | 3, province?: number, turns?: number): Result & { id?: string; waits?: number } {
  const r = sendDeal({ partner: host, turns: 1, give: [], get: [priceLease(host, itemFor(host, kind, tier, province, turns))] });
  return { ok: r.ok, reason: r.reason, waits: r.waits, id: r.ok ? standing(me(), host, kind)?.id : undefined };
}
/** What another term would cost, and whether they would sign it. */
export function renewal(id: string): { rent: number; turns: number; ok: boolean; reason?: string } | null {
  const b = useOverseasStore.getState().bases.find((x) => x.id === id);
  if (!b || b.owner !== me() || b.until === undefined) return null;
  const c = caseOf(b.host);
  if (typeof c === 'string') return { rent: 0, turns: 0, ok: false, reason: c };
  const more = { kind: 'base' as const, base: b.kind, size: b.tier, renew: true as const }, turns = Math.max(L.terms[0], Math.min(L.standard, mostTurns(more, c))), item = priceLease(b.host, { ...more, turns });
  const a = quoteDeal({ partner: b.host, turns: 1, give: [], get: [item] });
  return { rent: item.rent ?? 0, turns, ok: a.ok, reason: a.ok ? undefined : a.says };
}
export function renewLease(id: string): Result & { turns?: number } {
  const b = useOverseasStore.getState().bases.find((x) => x.id === id), r = renewal(id);
  if (!b || !r) return { ok: false, reason: 'There is nothing to renew' };
  if (!r.ok) return { ok: false, reason: r.reason };
  const done = sendDeal({ partner: b.host, turns: 1, give: [], get: [{ kind: 'base', base: b.kind, size: b.tier, turns: r.turns, rent: r.rent, renew: true }] });
  return { ok: done.ok, reason: done.reason, turns: r.turns };
}

/* ---- the turn --------------------------------------------------------------------------------------------------------------------------- */

/** The opening postings are given their ground: the first zone that suits them, on the coast for a yard. Also a save from before there were zones. */
function settle(): void {
  if (!hasZones() || !useOverseasStore.getState().bases.some((b) => b.zone === undefined)) return;
  for (const b of useOverseasStore.getState().bases.filter((x) => x.zone === undefined)) {
    const here = b.kind === 'GARRISON' || b.kind === 'AIR' ? siteIn(b.province, b.host, b.kind) : null, s = here && typeof here !== 'string' ? here : sitesFor(b.host, b.kind)[0];
    if (s) change(b.id, { province: s.province, zone: s.zone }); else setBases((l) => l.filter((x) => x.id !== b.id));
  }
}

/** What happened to the land it stands on: true when that ended the lease. */
function landTurn(b: Base): boolean {
  const mine = b.owner === me(), theirs = b.host === me(), holder = controllerOf(b.province), foes = foesOf(b.owner);
  if (foes.includes(b.host) || (holder !== b.owner && foes.includes(holder))) {
    const lost = endLease(b, 'war');
    if (mine) tell('CRITICAL', `We lose our ${baseTitle(b)}`, `${nm(holder)} is at war with us and has taken it.${lost.length ? ` Lost with it: ${lost.join(', ')}.` : ' What could leave has left.'}`, b.province);
    if (theirs) tell('HIGH', `We take the ${baseTitle(b)}`, `${nm(b.owner)} is at war with us: the lease is over.`, b.province);
    return true;
  }
  if (holder === b.host) return false;
  if (holder === b.owner) { endLease(b, 'ours'); return true; }
  const keeps = isSovereign(holder) && D().opinionOf(holder, b.owner) >= L.honourAt;
  if (keeps) {
    change(b.id, { host: holder });
    if (mine) tell('MEDIUM', `${nm(holder)} keeps our lease`, `It holds the land under our ${baseTitle(b)} now, and we stay on the same terms.`, b.province);
    return false;
  }
  endLease(b, 'peace');
  if (mine) tell('HIGH', `We lose our ${baseTitle(b)}`, `${nm(holder)} holds that land now and does not want us there.`, b.province);
  return true;
}

/** Rent other countries should pay us next turn for bases on our soil (what we pay ourselves is in the budget). */
export const nextRents = (nation: string): number => useOverseasStore.getState().bases.reduce((n, b) => n + (b.host === nation && b.owner !== nation ? (b.rent ?? 0) / TURNS_A_YEAR : 0), 0);

/** A week's rent changes hands. The money of our own bases leaves the treasury through the budget (store/recruit), so here only the host is paid. */
function rentTurn(b: Base): void {
  const due = (b.rent ?? 0) / TURNS_A_YEAR;
  if (due <= 0) return;
  const mine = b.owner === me(), broke = mine ? books().financing?.mode === 'reserves' && useSimStore.getState().treasury < 0 : !aiPay(b.owner, due);
  if (!broke) {
    if (b.host === me()) spendTreasury(-due, 'bases'); else aiReceive(b.host, due);
    if (b.missed) change(b.id, { missed: undefined });
    return;
  }
  if (mine) spendTreasury(-due, 'bases');
  const missed = (b.missed ?? 0) + 1;
  change(b.id, { missed, ...(missed >= L.missed && b.leaveBy === undefined ? { leaveBy: hours() + L.leave * TURN_H } : {}) });
  if (mine && missed === 1) tell('HIGH', `The rent on our ${baseTitle(b)} is not paid`, `The treasury is empty. After ${turnsText(L.missed)} like this ${nm(b.host)} tells us to leave.`, b.province);
  if (mine && missed === L.missed) tell('CRITICAL', `${nm(b.host)} wants us out of our ${baseTitle(b)}`, `The rent has not been paid. We have ${turnsText(L.leave)} to go.`, b.province, `lease-leave:${b.id}`);
}

/** The end of the term: a warning, then the ground goes back. True when it is over. */
function termTurn(b: Base, h: number): boolean {
  if (b.until === undefined) return false;
  const mine = b.owner === me();
  if (b.until <= h) {
    endLease(b, 'peace');
    if (mine) tell('HIGH', `The lease on our ${baseTitle(b)} has run out`, 'The ground is theirs again, and what we had there is on its way to other bases.', b.province);
    if (b.host === me()) tell('MEDIUM', `The lease on the ${baseTitle(b)} has run out`, `The ground is ours again, and ${nm(b.owner)} is leaving.`, b.province);
    return true;
  }
  if (mine && !b.warned && turnsTo(b.until, h) <= L.warn) {
    change(b.id, { warned: true });
    const r = renewal(b.id);
    tell('HIGH', `The lease on our ${baseTitle(b)} runs out in ${turnsText(turnsTo(b.until, h))}`, r?.ok ? `${nm(b.host)} would sign for ${r.turns} more turns at ${money(r.rent)} a year.` : `${nm(b.host)} will not renew it as things stand.`, b.province, `lease-end:${b.id}`);
  }
  return false;
}

/** How the host feels about us: told to go, let off, or gone. */
function welcomeTurn(b: Base, h: number): void {
  const mine = b.owner === me(), ours = b.host === me(), regard = D().opinionOf(b.host, b.owner), unpaid = (b.missed ?? 0) >= L.missed;
  if (b.leaveBy === undefined) {
    if (ours || regard >= BASES.ejectBelow || pactPartnersOf(b.host).includes(b.owner)) return;
    change(b.id, { leaveBy: h + L.leave * TURN_H });
    if (mine) tell('CRITICAL', `${nm(b.host)} tells us to leave our ${baseTitle(b)}`, `Feeling against us has risen past what its government can ignore. We have ${turnsText(L.leave)}. If we stay, it is a reason for war for them, and their friends will call it an occupation.`, b.province, `lease-leave:${b.id}`);
    return;
  }
  // (standing on their land against their will is itself what they hold against us: it is not counted when they think again)
  if (!ours && !unpaid && regard - (b.defied ? L.defied.regard : 0) >= BASES.ejectBelow + BASES.easesBy) {
    change(b.id, { leaveBy: undefined, defied: undefined });
    if (mine) tell('MEDIUM', `${nm(b.host)} lets us stay`, `Our ${baseTitle(b)} may go on.`, b.province);
    return;
  }
  if (b.leaveBy > h || b.defied) return;
  if (!mine) {
    endLease(b, 'peace');
    if (ours) tell('MEDIUM', `${nm(b.owner)} has left the ${baseTitle(b)}`, 'The ground is ours again.', b.province);
    return;
  }
  change(b.id, { defied: true });
  moveTrust(b.host, b.owner, -L.defied.trust);
  D().addCasusBelli(b.host, b.owner, 'Refusing to leave a base on its land', 'defiedLease');
  tell('CRITICAL', `We are in ${nm(b.host)} against its will`, `The time they gave us is up and our ${baseTitle(b)} still stands. They have a reason for war against us.`, b.province, `lease-leave:${b.id}`);
}

/** Bases struck on the land of a country that is not in the war (S7b): it takes it as an attack on itself. */
function struckTurn(): void {
  const list = useOverseasStore.getState().struck;
  if (!list.length) return;
  useOverseasStore.setState({ struck: [] });
  for (const x of list) {
    if (foesOf(x.by).includes(x.host)) continue;
    D().applyDelta(x.host, x.by, L.struck.regard);
    moveTrust(x.host, x.by, -L.struck.trust);
    D().addCasusBelli(x.host, x.by, `Striking ${place(x.pid)}`, 'struckBase');
    if (x.by === me()) tell('HIGH', `${nm(x.host)} is outraged`, `The base we struck in ${place(x.pid)} stands on its land. It has a reason for war against us.`, x.pid);
    if (x.host === me()) tell('CRITICAL', `${nm(x.by)} strikes ${place(x.pid)}`, 'It was after a foreign base, but it is our land. We have a reason for war.', x.pid);
  }
}

export function leasesTurn(h: number): void {
  settle();
  placeBases();
  struckTurn();
  for (const { id } of useOverseasStore.getState().bases) {
    const now = () => useOverseasStore.getState().bases.find((x) => x.id === id);
    // one that ends may take others with it: each step asks again whether it still stands
    for (const step of [landTurn, termTurn, rentTurn, welcomeTurn] as ((b: Base, h: number) => unknown)[]) { const b = now(); if (!b || step(b, h) === true) break; }
  }
}
onStatecraftTurn(leasesTurn);

/** What our bases abroad cost a turn, rent and running costs together (the abroad tab). */
export const billPerTurn = (b: Base): number => ((b.rent ?? 0) + (b.seed ? 0 : baseUpkeep(b.kind, b.tier))) / TURNS_A_YEAR;
