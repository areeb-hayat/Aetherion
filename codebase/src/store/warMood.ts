/** Pride and shame of a country in its wars (sim/moods PRIDE): fed by the war score, the dead and the peace, and faded a little every turn. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { nationLedger, populationNow } from '@/sim/nationLedger';
import { PRIDE, setPride } from '@/sim/moods';
import { WAR_RULES } from '@/config/war';

interface State { pride: Record<string, number>; fade: (weariness: (id: string) => number) => void; reset: () => void }
export const useWarMood = create<State>()(persist((set, get) => ({
  pride: {},
  fade: (weariness) => {
    const next: Record<string, number> = {};
    for (const [id, v] of Object.entries(get().pride)) {
      const worn = Math.min(1, weariness(id) / WAR_RULES.unrestPerExhaustion), left = v * (v > 0 ? PRIDE.fade - (PRIDE.fade - PRIDE.worn) * worn : PRIDE.fade);
      if (Math.abs(left) >= 0.2) next[id] = Math.round(left * 100) / 100;
    }
    setPride(next); set({ pride: next });
  },
  reset: () => { setPride({}); set({ pride: {} }); },
}), { name: 'aetherion-war-mood', version: 1, storage: deferredStorage(), partialize: (s) => ({ pride: s.pride }), onRehydrateStorage: () => (s) => setPride(s?.pride ?? {}) }));

const add = (id: string, points: number): void => {
  if (!points) return;
  const p = useWarMood.getState().pride, v = Math.max(PRIDE.least, Math.min(PRIDE.most, (p[id] ?? 0) + points)), next = { ...p, [id]: v };
  setPride(next); useWarMood.setState({ pride: next });
};
const foe = (us: string, them: string): number => Math.max(PRIDE.foe[0], Math.min(PRIDE.foe[1], Math.sqrt((nationLedger(them)?.gdp ?? 1) / Math.max(1, nationLedger(us)?.gdp ?? 1))));
/** War score changed hands. */
export function gloried(winner: string, loser: string, score: number): void { add(winner, score * PRIDE.won * foe(winner, loser)); add(loser, -score * PRIDE.lost); }
/** Our dead come home. */
export function mourned(id: string, men: number): void { const people = populationNow(id); if (men > 0 && people > 0) add(id, -PRIDE.dead * (men / people) * 1e5); }
/** The war is over, and one side won it. */
export function peaceFelt(winner: string, loser: string): void { add(winner, Math.max(PRIDE.peaceLeast, PRIDE.peaceWon * foe(winner, loser))); add(loser, -PRIDE.peaceLost); }
