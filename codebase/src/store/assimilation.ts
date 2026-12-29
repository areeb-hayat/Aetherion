/**
 * Land that became ours by war or treaty and is not yet ours at heart (docs/SPEC_REALISM.md 7.2). One way per province: gentle, settle or hard. A bar fills week by week;
 * soldiers, schools, work, roads and a people like ours speed it, war, hunger and cruelty turn it back. Full: the grudge is gone and it counts as home land. The same rules
 * for every holder. Saved with the campaign ('aetherion-assimilation').
 */
import { work } from '@/sim/buildingChannel';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate, money } from '@/lib/format';
import { ASSIMILATE as A, WAYS, type Way, type WayDef } from '@/config/assimilate';
import { cultureOf } from '@/config/people';
import { TURN_DAYS } from '@/config/stockpiles';
import { setNewLandSource, setPlaceSource, settleShare } from '@/sim/homeChannel';
import { dirKey } from '@/sim/diplomacy';
import { neighbours } from '@/sim/graph';
import { baseInfra } from '@/sim/infrastructure';
import { devIndex } from '@/config/economy';
import { unmetOf } from '@/sim/stockChannel';
import { getNationStat } from '@/features/menu/nationStats';
import { aiPay } from '@/store/aiTreasury';
import { temperOf } from '@/store/aiTemper';
import { provinceDev, useBuildingStore } from '@/store/buildings';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useSimStore } from '@/store/simStore';
import { soldiersAt } from '@/store/soldiersAt';
import { addInfamy } from '@/store/statecraft';
import { controllerOf, mapEnemies } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

const TURN = TURN_DAYS * 24, YEAR_TURNS = 52;
export interface Settling { by: string; way: Way; /** 0 to 1. */ done: number }
interface State { land: Record<number, Settling>; /** For what we win from now on. */ standing: Way; week: number }
const fresh = (): State => ({ land: {}, standing: 'gentle', week: 0 });
export const useAssimilation = create<State>()(persist(fresh, { name: 'aetherion-assimilation', version: 1, storage: deferredStorage<State>() }));
export const resetAssimilation = () => { useAssimilation.setState(fresh(), true); lost.key = null; };

const S = () => useAssimilation.getState(), me = () => playerActor(), place = (pid: number) => useWorldStore.getState().provinces.get(pid);
const outputOf = (pid: number) => place(pid)?.data.economy.gdp ?? 0;
const taken = () => useDiplomacyStore.getState().annexations;
export const wayOf = (id: Way): WayDef => WAYS.find((w) => w.id === id)!;
/** The way a place is being won over, or null: it was always ours, it is ours by now, or it is not ours. */
export function settlingAt(pid: number): Settling | null {
  const a = taken()[pid], x = S().land[pid];
  if (!a || place(pid)?.nationId !== a.to) return null;
  if (x && x.by === a.to) return x.done >= 1 ? null : x;
  return { by: a.to, way: a.to === me() ? S().standing : aiWay(a.to), done: 0 };
}
/** Was it taken once, and is it home land by now? */
export const wonOver = (pid: number): boolean => { const x = S().land[pid]; return !!x && x.done >= 1 && place(pid)?.nationId === x.by; };
/** A year's cost of the way in a place, and of all of them for a country. */
export const wayCost = (pid: number, w: Way): number => outputOf(pid) * wayOf(w).share;
const mineOf = (n: string): [number, Settling][] => Object.entries(taken()).flatMap(([k, a]): [number, Settling][] => { const x = a.to === n ? settlingAt(Number(k)) : null; return x ? [[Number(k), x]] : []; });
export const settlingBill = (n: string): number => mineOf(n).reduce((t, [pid, x]) => t + wayCost(pid, x.way), 0);
export const settlingLand = mineOf;

export interface Pace { /** Share of the whole a year; below 0 it is being lost. */ year: number; helps: { label: string; has: boolean; adds: number }[]; harms: string[] }
/** What speeds it here, what turns it back, and how fast it goes. */
export function paceOf(pid: number, x: Settling, paid = true): Pace {
  const from = taken()[pid]?.from ?? '', by = x.by, d = provinceDev(pid), p = place(pid)!, sites = useBuildingStore.getState().sites[pid] ?? [];
  const has = (...codes: string[]) => sites.some((s) => codes.includes(s.code) && s.doneAt <= useSimStore.getState().gameHours);
  const roads = by === me() ? useEconomyStore.getState().levels(pid).infrastructure : baseInfra(p, devIndex(getNationStat(by)?.gdpPerCapita ?? 0)).infrastructure;
  const like = cultureOf(from) === cultureOf(by), helps = [
    { label: 'Soldiers stand there', has: soldiersAt(pid, by) > 0, adds: A.soldiers },
    { label: 'A school or a university', has: has('LIF-01', 'CIV-02'), adds: A.schools },
    { label: 'Work for its people', has: d.unemployed <= (p.data.population || 1) * A.idle, adds: A.work },
    { label: 'Good roads', has: roads >= A.roadLevel, adds: A.roads },
    { label: 'A people like ours', has: like, adds: A.like - 1 },
  ];
  const harms: string[] = [];
  let back = 0;
  const near = [pid, ...neighbours(pid)].some((q) => { const c = controllerOf(q); return !!c && c !== by && mapEnemies(c, by); });
  if (near) { back += A.back.war; harms.push('War is close by'); }
  if (unmetOf(by, 'FOOD') > A.hunger) { back += A.back.hunger; harms.push('People go hungry'); }
  if ((usePoliticsStore.getState().resentment[pid] ?? 0) > A.cruel) { back += A.back.cruel; harms.push('They were treated cruelly'); }
  if (usePoliticsStore.getState().breakaways[pid]) { back += A.back.war; harms.push('They are in revolt'); }
  const speed = (A.base + work.duty(by, 'settle', pid) + helps.reduce((t, h, i) => t + (h.has && i < 4 ? h.adds : 0), 0)) * (like ? A.like : 1 / Math.max(1, settleShare(from, by))) * (paid ? 1 : A.unpaid);
  return { year: back > 0 ? -back : speed / wayOf(x.way).years, helps, harms };
}
/** Years until it is ours at this pace, or null while it is being lost. */
export const yearsLeft = (x: Settling, p: Pace): number | null => (p.year > 0 ? (1 - x.done) / p.year : null);

/** Choose the way for one place, or several. The world hears of the hard one. */
export function chooseWay(pids: readonly number[], way: Way, by = me()!): { ok: boolean; reason?: string } {
  const land = { ...S().land }, w = wayOf(way); let hard = 0; const minds = new Set<string>();
  for (const pid of pids) {
    const x = settlingAt(pid);
    if (!x || x.by !== by) continue;
    if (x.way !== way && way === 'hard') { hard++; minds.add(taken()[pid].from); }
    land[pid] = { ...x, way };
  }
  useAssimilation.setState({ land });
  if (hard) {
    addInfamy(by, Math.min(6, hard * w.infamy));
    useDiplomacyStore.setState((s) => { const deltas = { ...s.deltas }; for (const n of minds) { const k = dirKey(n, by); deltas[k] = (deltas[k] ?? 0) + Math.max(-20, hard * w.regard); } return { deltas, rev: s.rev + 1 }; });
  }
  if (by === me()) useEconomyStore.getState().recompute();
  return { ok: true };
}
/** For everything we hold that is not yet ours, and what we win later. */
export function setStandingWay(way: Way): void {
  useAssimilation.setState({ standing: way });
  chooseWay(mineOf(me()!).map(([p]) => p), way);
}
function aiWay(n: string): Way {
  return temperOf(n).bold > A.ai.hard ? 'hard' : (getNationStat(n)?.gdpPerCapita ?? 0) > A.ai.rich ? 'settle' : 'gentle';
}

/* ---- what the layers below ask ------------------------------------------------------------------------------------------------------------- */

/** How far a place is ours at heart, 0 to 1 (1 for land nobody took), and the unrest its way brings. */
setPlaceSource((pid) => {
  const x = settlingAt(pid);
  return x ? { heart: x.done, mood: wayOf(x.way).mood * (1 - x.done), gives: 1 - A.lost * (1 - x.done) } : wonOver(pid) ? { heart: 1, mood: 0, gives: 1 } : null;
});
/** The share of a country's output that its new land does not give yet. */
const lost: { key: unknown; land: unknown; of: Map<string, number> } = { key: null, land: null, of: new Map() };
setNewLandSource((n) => {
  const a = taken(), l = S().land;
  if (lost.key !== a || lost.land !== l) {
    lost.key = a; lost.land = l; lost.of = new Map();
    for (const k of Object.keys(a)) { const x = settlingAt(Number(k)); if (x) lost.of.set(x.by, (lost.of.get(x.by) ?? 0) + (place(Number(k))?.data.population ?? 0) * A.lost * (1 - x.done)); }
  }
  const v = lost.of.get(n);
  return v ? Math.min(0.5, v / Math.max(1, getNationStat(n)?.provincePopulation ?? 1)) : 0;
});

/* ---- time ---------------------------------------------------------------------------------------------------------------------------------- */

export function assimilationWeek(h: number): void {
  const week = Math.floor(h / TURN), s = S();
  if (s.week >= week) return;
  const turns = Math.min(8, week - s.week), us = me(), land: Record<number, Settling> = {}, news = useNotificationStore.getState();
  for (const k of Object.keys(taken())) {
    const pid = Number(k), x = settlingAt(pid);
    if (!x) { if (wonOver(pid)) land[pid] = s.land[pid]; continue; }
    const paid = x.by === us || aiPay(x.by, (wayCost(pid, x.way) / YEAR_TURNS) * turns), done = Math.max(0, Math.min(1, x.done + (paceOf(pid, x, paid).year / YEAR_TURNS) * turns));
    land[pid] = { ...x, done };
    if (done >= 1 && x.by === us) news.push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DOMESTIC', severity: 'MEDIUM', headline: `${place(pid)?.name ?? 'The province'} is truly ours`, detail: 'Its people call it home land now: full taxes, goods and soldiers, and no grudge.', pid });
  }
  useAssimilation.setState({ land, week });
}
export const wayPrice = (pid: number, w: Way): string => `${money(wayCost(pid, w) / YEAR_TURNS)} a turn`;
