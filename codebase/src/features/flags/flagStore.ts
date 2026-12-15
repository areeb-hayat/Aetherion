/** Saved flag designs and recent colours (UI-side, persisted). Applying a design to a nation or
 *  unit goes through the approval rules in docs/FLAGS_AND_FX_SPEC.md once darth adds flagId/insigniaId. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_FLAG, type FlagDesign } from '@/config/flagParts';

interface FlagState {
  designs: FlagDesign[];
  recent: string[];
  save: (d: FlagDesign) => void;
  remove: (name: string) => void;
  pushRecent: (hex: string) => void;
}

export const useFlagStore = create<FlagState>()(
  persist(
    (set) => ({
      designs: [],
      recent: [],
      save: (d) => set((s) => ({ designs: [...s.designs.filter((x) => x.name !== d.name), d] })),
      remove: (name) => set((s) => ({ designs: s.designs.filter((x) => x.name !== name) })),
      pushRecent: (hex) => set((s) => ({ recent: [hex, ...s.recent.filter((c) => c !== hex)].slice(0, 12) })),
    }),
    { name: 'aetherion.flags.v1', version: 1 },
  ),
);

export const blankFlag = (): FlagDesign => structuredClone(DEFAULT_FLAG);
