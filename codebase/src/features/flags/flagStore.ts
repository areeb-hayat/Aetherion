/** Saved flag designs and recent colours (UI-side, persisted). Applying a design to a nation or
 *  unit goes through the approval rules in docs/FLAGS_AND_FX_SPEC.md once darth adds flagId/insigniaId. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_FLAG, type FlagDesign } from '@/config/flagParts';
import { useUIStore } from '@/store/uiStore';

interface FlagState {
  designs: FlagDesign[];
  recent: string[];
  /** unit id -> saved insignia design name (units may change insignia freely). */
  insignia: Record<string, string>;
  assign: (unitId: string, name: string | null) => void;
  save: (d: FlagDesign) => void;
  remove: (name: string) => void;
  pushRecent: (hex: string) => void;
}

export const useFlagStore = create<FlagState>()(
  persist(
    (set) => ({
      designs: [],
      recent: [],
      insignia: {},
      assign: (unitId, name) => set((s) => { const m = { ...s.insignia }; if (name) m[unitId] = name; else delete m[unitId]; return { insignia: m }; }),
      save: (d) => set((s) => ({ designs: [...s.designs.filter((x) => x.name !== d.name), d] })),
      remove: (name) => set((s) => ({ designs: s.designs.filter((x) => x.name !== name) })),
      pushRecent: (hex) => set((s) => ({ recent: [hex, ...s.recent.filter((c) => c !== hex)].slice(0, 12) })),
    }),
    { name: 'aetherion.flags.v1', version: 1 },
  ),
);

/** What a flag is being drawn for: the maker shows a button that puts it there. */
export interface FlagAsk { start?: FlagDesign; label: string; note?: string; square?: boolean; use: (d: FlagDesign) => void }
export const useFlagAsk = create<{ ask: FlagAsk | null }>()(() => ({ ask: null }));
/** Open the maker for something. */
export function drawFlag(ask: FlagAsk): void { useFlagAsk.setState({ ask }); useUIStore.getState().setFrontOverlay({ flagMakerOpen: true }); }

export const blankFlag = (): FlagDesign => structuredClone(DEFAULT_FLAG);

/** A design is an insignia when it is a square badge on a plain field (the maker's Insignia mode). */
export const isInsignia = (d: FlagDesign) => d.ratio === '1:1' && d.field === 'plain';

/** The insignia design assigned to a unit, if any. */
export function useInsignia(unitId: string | undefined): FlagDesign | undefined {
  return useFlagStore((s) => (unitId ? s.designs.find((d) => d.name === s.insignia[unitId]) : undefined));
}
