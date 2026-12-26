/** The whole world: a sandbox that ends when every province on earth is ours and quiet (S12, war spec 19). What a start sets out to do is store/aims. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { playerActor } from '@/store/diplomacyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { endReign } from '@/store/reign';
import { useSessionStore } from '@/store/sessionStore';
import { controllerOf } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

interface State { day: number }
const fresh = (): State => ({ day: -1 });
export const useGoals = create<State>()(persist(fresh, { name: 'aetherion-goals', version: 1, storage: deferredStorage<State>() }));
export const resetGoals = () => useGoals.setState(fresh(), true);

const S = () => useGoals.getState();
const landOf = (n: string) => provincesOf(n).filter((p) => !useWorldStore.getState().provinces.get(p)?.isSea).length;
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
  const land = landOf(us);
  useGoals.setState({ day });
  if (day % 7) return;
  // nobody can own the world while others still hold a good part of it: only then is it counted
  if (land > 1000) { const w = worldView(); if (w.all > 0 && w.quiet === w.all) endReign(useSessionStore.getState().playerNation ?? us, 'world', 'Every province on earth is ours, and quiet.', h); }
}
