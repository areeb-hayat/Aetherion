/**
 * The battles going on, as saved with the campaign ('aetherion-battles'): a fight in its fifth day is in its fifth day after a reload, with the losses, the
 * reserves and the luck it would have had. store/landWar owns the live map and writes it here once a game-day; this module imports no store.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import type { Phase } from '@/sim/battle';
import type { Tale } from '@/sim/battleReport';

export interface Battle {
  /** The zone it is fought for, and its province. */
  zone: number;
  pid: number;
  attackers: Set<string>;
  defenders: Set<string>;
  attacker: string;
  defender: string;
  lostA: number;
  lostD: number;
  since: number;
  phase: Phase;
  reserves: number;
  stalemate: boolean;
  start: number;
  startD: number;
  resA: number;
  resD: number;
  /** Days of bad weather in it. */
  badDays: number;
  /** Kept only for a fight our own units are in: what its report will tell (S10). */
  tale?: Tale;
}
type Saved = Omit<Battle, 'attackers' | 'defenders'> & { attackers: string[]; defenders: string[] };

let onLoad: (b: Map<number, Battle>) => void = () => {};
const revive = (list: readonly Saved[]): Map<number, Battle> =>
  new Map(list.filter((b) => b.zone !== undefined).map(({ attackers, defenders, ...b }) => [b.zone, { ...b, attackers: new Set(attackers), defenders: new Set(defenders) }]));

export const useLandBattles = create<{ list: Saved[] }>()(
  persist((): { list: Saved[] } => ({ list: [] }), {
    name: 'aetherion-battles', version: 1, storage: deferredStorage(),
    onRehydrateStorage: () => (s) => { if (s) onLoad(revive(s.list)); },
  }),
);

/** Hand over the battles of the save, now and whenever another one is loaded. */
export function onBattlesLoaded(f: (b: Map<number, Battle>) => void): void {
  onLoad = f;
  f(revive(useLandBattles.getState().list));
}
export function saveBattles(live: ReadonlyMap<number, Battle>): void {
  if (!live.size && !useLandBattles.getState().list.length) return;
  useLandBattles.setState({ list: [...live.values()].map((b) => ({ ...b, attackers: [...b.attackers], defenders: [...b.defenders] })) });
}
