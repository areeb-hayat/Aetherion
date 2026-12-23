/** The goal of the game (S12, war spec 19): a sandbox that ends when every province on earth is ours and quiet, and, beside it, the goal chosen at the start, tracked to its end. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { GOAL, GOALS, type GoalId } from '@/config/govern';
import { YEAR_HOURS } from '@/config/economy';
import { bindsToFight } from '@/config/diplomacy';
import { gameDate } from '@/lib/format';
import { rankOf } from '@/store/aiTemper';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { endReign } from '@/store/reign';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { controllerOf } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

interface State { base: { gdp: number; land: number; at: number } | null; reached?: number; lostLand?: number; /** What we owned yesterday. */ land?: number; day: number }
const fresh = (): State => ({ base: null, day: -1 });
export const useGoals = create<State>()(persist(fresh, { name: 'aetherion-goals', version: 1, storage: deferredStorage<State>() }));
export const resetGoals = () => useGoals.setState(fresh(), true);

const S = () => useGoals.getState(), now = () => useSimStore.getState().gameHours, gdpNow = () => useEconomyStore.getState().ledger?.gdp ?? 0;
const landOf = (n: string) => provincesOf(n).filter((p) => !useWorldStore.getState().provinces.get(p)?.isSea).length;
export const goalNow = (): GoalId => useSessionStore.getState().options.goal ?? 'free';

export interface GoalView { id: GoalId; label: string; says: string; /** 0 to 1. */ progress: number; stands: string; reached: boolean; failed: boolean }
export function goalView(): GoalView {
  const id = goalNow(), G = GOALS[id], s = S(), us = playerActor(), b = s.base;
  const v = (progress: number, stands: string, failed = false): GoalView => ({ id, ...G, progress: Math.max(0, Math.min(1, progress)), stands, reached: s.reached !== undefined, failed });
  if (!us || !b || id === 'free') return v(0, '');
  if (id === 'grow') { const x = b.gdp > 0 ? gdpNow() / b.gdp : 1; return v((x - 1) / (GOAL.grow - 1), `Output is ${Math.round((x - 1) * 100)}% ${x >= 1 ? 'above' : 'below'} where we began; we need ${Math.round((GOAL.grow - 1) * 100)}%.`); }
  if (id === 'conquer') { const n = landOf(us), want = b.land * GOAL.conquer; return v((n - b.land) / Math.max(1, want - b.land), `We own ${n.toLocaleString('en-US')} provinces; we need ${want.toLocaleString('en-US')}.`); }
  if (id === 'bloc') {
    const d = useDiplomacyStore.getState(), sworn = [...new Set(Object.entries(d.treaties).filter(([k, l]) => k.split('|').includes(us) && bindsToFight(l)).map(([k]) => k.split('|').find((x) => x !== us)!))];
    const first = sworn.every((o) => rankOf(us) < rankOf(o));
    return v((sworn.length / GOAL.bloc) * (first ? 1 : 0.9), `${sworn.length} of ${GOAL.bloc} countries are sworn to us${sworn.length && !first ? ', and one of them is stronger than we are' : ''}.`);
  }
  const years = (now() - b.at) / YEAR_HOURS;
  return s.lostLand !== undefined ? v(0, 'We lost a province: the goal is lost.', true) : v(years / GOAL.surviveYears, `${Math.floor(years)} of ${GOAL.surviveYears} years without losing a province.`);
}

/** The whole world: how much of it is ours and quiet. */
export function worldView(): { ours: number; quiet: number; all: number } {
  const us = playerActor(), broken = usePoliticsStore.getState().breakaways;
  let ours = 0, quiet = 0, all = 0;
  for (const p of useWorldStore.getState().provinces.values()) {
    if (p.isSea || !p.nationId || !(p.data.population > 0)) continue;
    all++;
    if (p.nationId !== us || controllerOf(p.id) !== us) continue;
    ours++;
    if (!broken[p.id]) quiet++;
  }
  return { ours, quiet, all };
}

/** Daily. */
export function goalsDay(h: number): void {
  const day = Math.floor(h / 24), us = playerActor();
  if (S().day >= day || !us) return;
  const land = landOf(us), had = S().land ?? land;
  useGoals.setState({ day, land });
  if (!S().base) { if (gdpNow() > 0) useGoals.setState({ base: { gdp: gdpNow(), land, at: h } }); return; }
  if (S().lostLand === undefined && (land < had || Object.keys(usePoliticsStore.getState().breakaways).some((p) => useWorldStore.getState().provinces.get(Number(p))?.nationId === us) || Object.keys(controlOfOurs(us)).length)) useGoals.setState({ lostLand: h });
  if (day % 7) return;
  const g = goalView();
  if (!g.reached && !g.failed && g.id !== 'free' && g.progress >= 1) {
    useGoals.setState({ reached: h });
    useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DOMESTIC', severity: 'CRITICAL', headline: `Our goal is reached: ${g.label.toLowerCase()}`, detail: `${g.stands} The world goes on, and so may we.` });
  }
  // nobody can own the world while others still hold a good part of it: only then is it counted
  if (land > 1000) { const w = worldView(); if (w.all > 0 && w.quiet === w.all) endReign(useSessionStore.getState().playerNation ?? us, 'world', 'Every province on earth is ours, and quiet.', h); }
}
/** Ground of ours in enemy hands. */
function controlOfOurs(us: string): Record<number, true> {
  const out: Record<number, true> = {};
  for (const p of provincesOf(us)) if (controllerOf(p) !== us) { out[p] = true; break; }
  return out;
}
