/** Saved flag designs and recent colours (on this computer, for every game). What flies where is saved with the campaign (store/marks);
 *  a country's own flag changes by the rules in store/emblemStore. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_FLAG, type FlagDesign } from '@/config/flagParts';
import { playerActor } from '@/store/diplomacyStore';
import { useMarks } from '@/store/marks';
import { useUIStore } from '@/store/uiStore';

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
    { name: 'aetherion.flags.v1', version: 2, migrate: (s) => { const { designs = [], recent = [] } = (s ?? {}) as Partial<FlagState>; return { designs, recent } as FlagState; } },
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

/** The flag of its own that a unit or ship of ours flies, if we gave it one. A group on the map flies that of its first member with one. */
export function useUnitFlag(ids: readonly string[], nation: string): FlagDesign | undefined {
  return useMarks((s) => { if (nation !== playerActor()) return undefined; const id = ids.find((x) => s.units[x]); return id ? s.units[id] : undefined; });
}
export const giveUnitFlag = (ids: readonly string[], design: FlagDesign | null): void => useMarks.setState((s) => { const units = { ...s.units }; for (const id of ids) if (design) units[id] = structuredClone(design); else delete units[id]; return { units }; });
