/**
 * Ground we have taken and do not yet own (S12, war spec 22.1). It is angry; police or militia, at a price, or soldiers standing there keep it quiet; left alone it goes
 * back to its people. We may take what is there, or make it ours. The same rules for every occupier. Saved with the campaign ('aetherion-occupation').
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { OCCUPY, type Guard } from '@/config/govern';
import { cultureOf } from '@/config/people';
import { TURN_DAYS, type Bag } from '@/config/stockpiles';
import { setSettleSource, setYieldSource } from '@/sim/homeChannel';
import { unit } from '@/sim/people';
import { legitimacyOf } from '@/sim/regime';
import { capitalProvinceOf } from '@/sim/territory';
import { domainOfType } from '@/sim/units';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiMoney, aiPay, aiReceive } from '@/store/aiTreasury';
import { temperOf } from '@/store/aiTemper';
import { coBelligerents, useUnitStore } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { nationalismOf, pushUnrest } from '@/store/emblemStore';
import { useNotificationStore } from '@/store/notificationStore';
import { losePrestige } from '@/store/prestige';
import { useRegimeStore } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';
import { addInfamy, transferByTreaty } from '@/store/statecraft';
import { flowsNow, spendBag, stockOf } from '@/store/stockpiles';
import { useWorldStore } from '@/store/worldStore';
import { gameDate, money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';

const TURN = TURN_DAYS * 24;
export interface Held { by: string; since: number; anger: number; guard: Guard; /** When it was last stripped. */ seized?: number }
interface State {
  land: Record<number, Held>;
  /** Who keeps order in what we take from now on. */
  standing: Guard;
  week: number;
}
const fresh = (): State => ({ land: {}, standing: 1, week: 0 });
export const useOccupation = create<State>()(persist(fresh, { name: 'aetherion-occupation', version: 1, storage: deferredStorage<State>() }));
export const resetOccupation = () => useOccupation.setState(fresh(), true);

const S = () => useOccupation.getState(), W = () => useWorldStore.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor();
const place = (pid: number) => W().provinces.get(pid)?.name ?? 'the province', nm = (n: string) => W().nations.get(n)?.name ?? n;
const outputOf = (pid: number) => W().provinces.get(pid)?.data.economy.gdp ?? 0;
const news = (severity: 'INFO' | 'MEDIUM' | 'HIGH', headline: string, detail: string, pid: number) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', severity, headline, detail, pid });

setYieldSource((pid) => { const h = S().land[pid]; return h ? 1 - (OCCUPY.yieldLost * h.anger) / 100 : 1; });

/** A year's cost of the police or militia in a place. */
export const guardCost = (pid: number, g: Guard): number => outputOf(pid) * OCCUPY.guards[g].share;
/** What keeping order costs `n` a year, all told. */
export const guardBill = (n: string): number => Object.entries(S().land).reduce((t, [pid, h]) => t + (h.by === n ? guardCost(Number(pid), h.guard) : 0), 0);

export interface Mood { level: number; parts: { label: string; points: number }[]; troops: boolean }
/** Where the anger of a place is heading, and what pushes it. */
export function moodOf(pid: number, h: Held | undefined = S().land[pid]): Mood {
  const owner = W().provinces.get(pid)?.nationId ?? '', by = h?.by ?? '';
  const troops = useUnitStore.getState().units.some((u) => u.location === pid && u.strength > 0 && domainOfType(u.type) === 'land' && (u.nation === by || coBelligerents(u.nation, by)));
  const trust = legitimacyOf(useRegimeStore.getState().factsFor(owner, now())) / 100, guard = h?.guard ?? 0;
  const parts = [
    { label: 'A foreign army has taken it', points: OCCUPY.base },
    { label: 'Pride in their country', points: OCCUPY.pride * nationalismOf(owner) },
    { label: 'We share no ways with them', points: cultureOf(owner) === cultureOf(by) ? 0 : OCCUPY.unlike },
    { label: 'They trusted their own government', points: OCCUPY.loyal * trust },
    { label: `${OCCUPY.guards[guard].label} of ours on the streets`, points: -OCCUPY.guards[guard].calm },
    { label: 'Our soldiers stand there', points: troops ? -OCCUPY.troops : 0 },
  ].filter((p) => Math.abs(p.points) >= 0.5);
  return { level: Math.max(0, Math.min(100, parts.reduce((n, p) => n + p.points, 0))), parts, troops };
}
/** The chance a turn that rebels take it back. */
export const revoltChance = (anger: number, troops: boolean): number => (troops || anger < OCCUPY.revoltFrom ? 0 : (OCCUPY.revolt * (anger - OCCUPY.revoltFrom)) / (100 - OCCUPY.revoltFrom));

export function setGuard(pid: number, g: Guard): { ok: boolean; reason?: string } {
  const h = S().land[pid];
  if (!h || h.by !== me()) return { ok: false, reason: 'We do not occupy it' };
  useOccupation.setState((s) => ({ land: { ...s.land, [pid]: { ...h, guard: g } } }));
  return { ok: true };
}
/** For everything we hold now and everything we take later. */
export function setStandingGuard(g: Guard): void {
  const us = me();
  useOccupation.setState((s) => ({ standing: g, land: Object.fromEntries(Object.entries(s.land).map(([k, h]) => [k, h.by === us ? { ...h, guard: g } : h])) }));
}

/* ---- taking what is there --------------------------------------------------------------------------------------------------------------- */

export interface Haul { ok: boolean; reason?: string; money: number; bag: Bag }
export function haulOf(pid: number, by = me()): Haul {
  const h = S().land[pid], out = outputOf(pid) / 52, V = OCCUPY.seize;
  // what a place has in store: its share of what the country uses of food, oil and metal in a few weeks
  const owner = W().provinces.get(pid)?.nationId ?? '', f = flowsNow().get(owner), whole = useWorldStore.getState().provinces, bag: Bag = {};
  if (f) {
    let all = 0; for (const p of whole.values()) if (p.nationId === owner && !p.isSea) all += p.data.economy.gdp;
    const share = all > 0 ? outputOf(pid) / all : 0;
    for (const id of ['FOOD', 'OIL', 'METAL'] as const) { const n = Math.round(Math.min(stockOf(owner, id), stockOf(owner, id) * share * V.weeks * V.stock) * 10) / 10; if (n > 0) bag[id] = n; }
  }
  const base = { money: Math.round(out * V.weeks * V.cash), bag };
  if (!h || h.by !== by) return { ...base, ok: false, reason: 'We do not occupy it' };
  const wait = h.seized === undefined ? 0 : h.seized + V.restTurns * TURN - now();
  if (wait > 0) return { ...base, ok: false, reason: `There is nothing left to take for ${turnWord(wait / 24)}` };
  return { ...base, ok: true };
}
export function requisition(pid: number, by = me()!): Haul {
  const h = haulOf(pid, by), V = OCCUPY.seize;
  if (!h.ok) return h;
  const owner = W().provinces.get(pid)!.nationId, minus: Bag = {};
  for (const [k, v] of Object.entries(h.bag)) minus[k as 'OIL'] = -v!;
  spendBag(owner, h.bag); spendBag(by, minus);
  if (by === me()) spendTreasury(-h.money, 'seized'); else aiReceive(by, h.money);
  useOccupation.setState((s) => ({ land: { ...s.land, [pid]: { ...s.land[pid], anger: Math.min(100, s.land[pid].anger + V.anger), seized: now() } } }));
  addInfamy(by, V.infamy); pushUnrest(by, V.unrest);
  if (owner === me()) news('MEDIUM', `${nm(by)} strips ${place(pid)}`, `Food, fuel and ${money(h.money)} are carried off. Our people there will not forget it.`, pid);
  return h;
}

/* ---- making it ours --------------------------------------------------------------------------------------------------------------------- */

export interface Offer { ok: boolean; reason?: string; price: number; quiet: boolean }
export function annexOffer(pid: number, by = me()): Offer {
  const h = S().land[pid], A = OCCUPY.annex, p = W().provinces.get(pid);
  if (!h || h.by !== by || !p) return { ok: false, reason: 'We do not occupy it', price: 0, quiet: false };
  const turns = (now() - h.since) / TURN, quiet = turns >= A.quietTurns && h.anger <= A.quietAnger, price = quiet ? 0 : outputOf(pid) * A.price;
  const no = (reason: string): Offer => ({ ok: false, reason, price, quiet });
  if (capitalProvinceOf(p.nationId) === pid) return no('A capital is only given up by treaty');
  if (turns < A.turns) return no(`Held too short a time: ${turnWord((A.turns - turns) * TURN_DAYS)} more`);
  if (h.anger > A.anger) return no('Too angry: calm it first');
  if (by === me() ? useSimStore.getState().treasury < price : aiMoney(by!) < price) return no(`Needs ${money(price)}`);
  return { ok: true, price, quiet };
}
export function annex(pid: number, by = me()!): Offer {
  const o = annexOffer(pid, by), A = OCCUPY.annex;
  if (!o.ok) return o;
  const owner = W().provinces.get(pid)!.nationId;
  if (o.price > 0) { if (by === me()) spendTreasury(o.price, 'annexed'); else if (!aiPay(by, o.price)) return { ...o, ok: false }; }
  transferByTreaty(owner, by, [pid], o.quiet);
  useUnitStore.setState((s) => { const control = { ...s.control }; delete control[pid]; return { control, rev: s.rev + 1 }; });
  useOccupation.setState((s) => { const land = { ...s.land }; delete land[pid]; return { land }; });
  if (!o.quiet) { addInfamy(by, A.infamy); if (by === me()) losePrestige(A.prestige, `annexed ${place(pid)}`); }
  if (by === me()) news('HIGH', `${place(pid)} is ours`, o.quiet ? 'It has been quiet under us for a year, and the world has got used to it.' : `${nm(owner)} will want it back, and others will remember how we got it.`, pid);
  else if (owner === me()) news('HIGH', `${nm(by)} annexes ${place(pid)}`, 'They call it their own land now. We have every ground to fight for it.', pid);
  return o;
}
/** Years until a people taken from `from` accepts `to`, as a share of the usual generation. */
setSettleSource((from, to) => Math.max(OCCUPY.settle.floor, (cultureOf(from) === cultureOf(to) ? OCCUPY.settle.like : 1) * (1 - OCCUPY.settle.pride / 2 + OCCUPY.settle.pride * nationalismOf(from))));

/* ---- time ------------------------------------------------------------------------------------------------------------------------------------ */

/** Keep the list in step with who holds what (as fronts move, and once a turn). */
export function occupationSync(control: Readonly<Record<number, string>>): void {
  const s = S(), us = me();
  let land: Record<number, Held> | null = null;
  const put = () => (land ??= { ...s.land });
  for (const [k, by] of Object.entries(control)) if (s.land[Number(k)]?.by !== by) put()[Number(k)] = { by, since: now(), anger: OCCUPY.base, guard: by === us ? s.standing : 1 };
  for (const k of Object.keys(s.land)) if (control[Number(k)] === undefined) delete put()[Number(k)];
  if (land) useOccupation.setState({ land });
}

/** Once a turn: anger moves, order is paid for, rebels rise, and the others decide about what they hold. */
export function occupationWeek(h: number): void {
  const week = Math.floor(h / TURN);
  if (S().week >= week) return;
  occupationSync(useUnitStore.getState().control);
  useOccupation.setState({ week });
  const us = me(), land = { ...S().land }, back: number[] = [];
  for (const [k, held] of Object.entries(land).sort((a, b) => Number(a[0]) - Number(b[0]))) {
    const pid = Number(k), mine = held.by === us;
    // the others put militia where police will not do, and nobody where they cannot pay; ours is in the budget
    let guard = held.guard;
    if (!mine) { guard = held.anger > OCCUPY.annex.anger ? 2 : 1; if (!aiPay(held.by, guardCost(pid, guard) / 52)) guard = 0; }
    const mood = moodOf(pid, { ...held, guard }), anger = held.anger + (mood.level - held.anger) * OCCUPY.pace;
    land[pid] = { ...held, guard, anger };
    if (unit('rebels', pid, week) < revoltChance(anger, mood.troops)) back.push(pid);
  }
  for (const pid of back) {
    const { by } = land[pid], owner = W().provinces.get(pid)!.nationId;
    delete land[pid];
    if (by === us) news('HIGH', `Rebels take back ${place(pid)}`, 'Nobody of ours stood there, and too little was done to keep order.', pid);
    else if (owner === us) news('HIGH', `Our people free ${place(pid)}`, `They rose against ${nm(by)} and it is ours again.`, pid);
  }
  if (back.length) useUnitStore.setState((s) => { const control = { ...s.control }, contest = { ...s.contest }; for (const p of back) { delete control[p]; delete contest[p]; } return { control, contest, rev: s.rev + 1 }; });
  useOccupation.setState({ land });
  for (const [k, held] of Object.entries(land)) {
    const pid = Number(k);
    if (held.by === us) continue;
    if (annexOffer(pid, held.by).quiet) { annex(pid, held.by); continue; }
    // a hard government short of money helps itself
    if (temperOf(held.by).bold > 0.6 && aiMoney(held.by) < guardBill(held.by) && unit('strip', pid, week) < 0.1) requisition(pid, held.by);
  }

}
