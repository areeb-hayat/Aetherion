/**
 * Ground we have taken and do not yet own (S12, war spec 22.1). It is angry; police or militia, at a price, or soldiers standing there keep it quiet; left alone it goes
 * back to its people. We may take what is there, or make it ours. The same rules for every occupier. Saved with the campaign ('aetherion-occupation').
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { OCCUPY, type Guard } from '@/config/govern';
import { peoples } from '@/sim/peoples';
import { TURN_DAYS } from '@/config/stockpiles';
import { setSettleSource, setYieldSource } from '@/sim/homeChannel';
import { unit } from '@/sim/people';
import { legitimacyOf } from '@/sim/regime';
import { capitalProvinceOf } from '@/sim/territory';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiMoney, aiPay } from '@/store/aiTreasury';
import { temperOf } from '@/store/aiTemper';
import { useUnitStore } from '@/store/unitStore';
import { soldiersAt } from '@/store/soldiersAt';
import { playerActor } from '@/store/diplomacyStore';
import { nationalismOf } from '@/store/emblemStore';
import { useNotificationStore } from '@/store/notificationStore';
import { losePrestige } from '@/store/prestige';
import { useRegimeStore } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';
import { addInfamy, transferByTreaty } from '@/store/statecraft';
import { useWorldStore } from '@/store/worldStore';
import { useBuildingStore } from '@/store/buildings';
import { unmetOf } from '@/sim/stockChannel';
import { gameDate, money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';

const TURN = TURN_DAYS * 24;
export interface Held { by: string; since: number; anger: number; guard: Guard; /** Since when it has been quiet. */ quiet?: number }
interface State {
  land: Record<number, Held>;
  /** Who keeps order in what we take from now on. */
  standing: Guard;
  week: number;
  /** When each zone was last pillaged (store/pillage). */
  looted: Record<number, number>;
}
const fresh = (): State => ({ land: {}, standing: 1, week: 0, looted: {} });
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
  const brigades = soldiersAt(pid, by), troops = brigades > 0;
  const trust = legitimacyOf(useRegimeStore.getState().factsFor(owner, now())) / 100, guard = h?.guard ?? 0;
  const parts = [
    { label: 'A foreign army has taken it', points: OCCUPY.base },
    { label: 'Pride in their country', points: OCCUPY.pride * nationalismOf(owner) },
    { label: 'We share no ways with them', points: by ? OCCUPY.unlike * Math.max(0, 1 - 1.5 * peoples.like(pid, by)) : OCCUPY.unlike },
    { label: 'They trusted their own government', points: OCCUPY.loyal * trust },
    { label: `${OCCUPY.guards[guard].label} of ours on the streets`, points: -OCCUPY.guards[guard].calm },
    { label: 'They go hungry', points: by && unmetOf(by, 'FOOD') > 0.1 ? OCCUPY.hungry : 0 },
    { label: 'What war broke lies in ruins', points: broken(pid) ? OCCUPY.ruins : 0 },
    { label: 'It has been quiet for long', points: h?.quiet === undefined ? 0 : -Math.min(OCCUPY.quietMost, (OCCUPY.quietYear * (now() - h.quiet)) / (52 * TURN)) },
    { label: 'Our soldiers stand there', points: -(OCCUPY.troops[Math.min(brigades, OCCUPY.troops.length - 1)]) },
  ].filter((p) => Math.abs(p.points) >= 0.5);
  return { level: Math.max(0, Math.min(100, parts.reduce((n, p) => n + p.points, 0))), parts, troops };
}
/** The chance a turn that armed rebels come out, and that something is blown up. */
export const revoltChance = (anger: number): number => (anger < OCCUPY.revoltFrom ? 0 : OCCUPY.revolt[0] + ((OCCUPY.revolt[1] - OCCUPY.revolt[0]) * (anger - OCCUPY.revoltFrom)) / (100 - OCCUPY.revoltFrom));
export const sabotageChance = (anger: number): number => (anger < OCCUPY.sabotageFrom ? 0 : (OCCUPY.sabotage * (anger - OCCUPY.sabotageFrom + 10)) / (110 - OCCUPY.sabotageFrom));
/** Something was done to the people there: it shows at once, and fades towards its level again. */
export function bumpAnger(pid: number, by: string, points: number): void {
  const h = S().land[pid]; if (h && h.by === by && points) useOccupation.setState((s) => ({ land: { ...s.land, [pid]: { ...h, anger: Math.max(0, Math.min(100, h.anger + points)), ...(points > 0 ? { quiet: now() } : {}) } } }));
}
const broken = (pid: number): boolean => { const { hurt, sites } = useBuildingStore.getState(); return (sites[pid] ?? []).some((x) => hurt[x.id]?.state === 'pillaged'); };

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
setSettleSource((from, to) => Math.max(OCCUPY.settle.floor, (peoples.kin(from, to) >= 0.5 ? OCCUPY.settle.like : 1) * (1 - OCCUPY.settle.pride / 2 + OCCUPY.settle.pride * nationalismOf(from))));

/* ---- time ------------------------------------------------------------------------------------------------------------------------------------ */

/** Keep the list in step with who holds what (as fronts move, and once a turn). */
export function occupationSync(control: Readonly<Record<number, string>>): void {
  const s = S(), us = me();
  let land: Record<number, Held> | null = null;
  const put = () => (land ??= { ...s.land });
  for (const [k, by] of Object.entries(control)) if (s.land[Number(k)]?.by !== by) put()[Number(k)] = { by, since: now(), anger: OCCUPY.base, quiet: now(), guard: by === us ? s.standing : 1 };
  for (const k of Object.keys(s.land)) if (control[Number(k)] === undefined) delete put()[Number(k)];
  if (land) useOccupation.setState({ land });
}

/** Once a turn: anger moves, order is paid for, and the others decide about what they hold. What the angry do is store/resistance. `strip`: how an army short of money helps itself (store/pillage). */
export function occupationWeek(h: number, strip: (pid: number, by: string) => void = () => {}): boolean {
  const week = Math.floor(h / TURN);
  if (S().week >= week) return false;
  occupationSync(useUnitStore.getState().control);
  useOccupation.setState({ week });
  const us = me(), land = { ...S().land };
  for (const [k, held] of Object.entries(land).sort((a, b) => Number(a[0]) - Number(b[0]))) {
    const pid = Number(k), mine = held.by === us;
    // the others put militia where police will not do, and nobody where they cannot pay; ours is in the budget
    let guard = held.guard;
    if (!mine) { guard = held.anger > OCCUPY.annex.anger ? 2 : 1; if (!aiPay(held.by, guardCost(pid, guard) / 52)) guard = 0; }
    const mood = moodOf(pid, { ...held, guard }), anger = held.anger + (mood.level - held.anger) * OCCUPY.pace;
    land[pid] = { ...held, guard, anger };
  }
  useOccupation.setState({ land });
  for (const [k, held] of Object.entries(land)) {
    const pid = Number(k);
    if (held.by === us) continue;
    if (annexOffer(pid, held.by).quiet) { annex(pid, held.by); continue; }
    // a hard government short of money helps itself
    if (temperOf(held.by).bold > 0.6 && aiMoney(held.by) < guardBill(held.by) && unit('strip', pid, week) < 0.1) strip(pid, held.by);
  }
  return true;

}
