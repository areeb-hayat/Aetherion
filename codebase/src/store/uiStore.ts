/** Interactive UI state: hover, selection, active overlay, open panels. */
import { create } from 'zustand';
import type { OverlayId } from '@/types';

export type PanelId = 'nation' | 'district' | 'overlays';
export type DrawerId = 'nation' | 'army' | 'build' | 'world' | 'people' | 'history' | 'inbox';

/** Everything that slides out on the left: one at a time (docs/UI_SIMPLIFY.md rule 1). */
const CLOSED = { drawer: null, drawerTab: null, briefingOpen: false, postOpen: false, eventLogOpen: false } as const;

interface UIState {
  hoveredProvinceId: number | null;
  selectedProvinceId: number | null;
  activeOverlay: OverlayId;
  pointer: { x: number; y: number }; // screen px, for the map tooltip
  panels: Record<PanelId, boolean>;
  /** The open drawer, and the tab it was asked for (null = its first). */
  drawer: DrawerId | null;
  drawerTab: string | null;
  /** Open a drawer (closing whatever else is out); the open one closes. */
  openDrawer: (id: DrawerId | null, tab?: string) => void;
  /** Rolling event-log panel (bottom-left). */
  eventLogOpen: boolean;
  briefingOpen: boolean;
  postOpen: boolean;
  /** Front-of-house overlays (reachable from the main menu AND the game menu). */
  gameMenuOpen: boolean;
  settingsOpen: boolean;
  /** null = closed. Load works from the main menu; save only while playing. */
  saveLoad: null | 'save' | 'load';
  statsOpen: boolean;
  flagMakerOpen: boolean;
  tutorialOpen: boolean;
  setFrontOverlay: (patch: Partial<Pick<UIState, 'gameMenuOpen' | 'settingsOpen' | 'statsOpen' | 'flagMakerOpen' | 'saveLoad' | 'tutorialOpen'>>) => void;

  setHovered: (id: number | null) => void;
  select: (id: number | null) => void;
  setOverlay: (id: OverlayId) => void;
  setPointer: (x: number, y: number) => void;
  togglePanel: (id: PanelId) => void;
  toggleEventLog: () => void;
  toggleBriefing: () => void;
  togglePost: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  hoveredProvinceId: null,
  selectedProvinceId: null,
  activeOverlay: 'sovereignty',
  pointer: { x: 0, y: 0 },
  panels: { nation: true, district: true, overlays: true },
  drawer: null,
  drawerTab: null,
  openDrawer: (id, tab) => set((s) => ({ ...CLOSED, drawer: id === s.drawer && !tab ? null : id, drawerTab: tab ?? null })),
  eventLogOpen: false,
  briefingOpen: false,
  postOpen: false,
  gameMenuOpen: false,
  settingsOpen: false,
  saveLoad: null,
  statsOpen: false,
  flagMakerOpen: false,
  tutorialOpen: false,
  setFrontOverlay: (patch) => set(patch),

  setHovered: (id) =>
    set((s) => (s.hoveredProvinceId === id ? s : { hoveredProvinceId: id })),
  select: (id) => set({ selectedProvinceId: id }),
  setOverlay: (id) => set({ activeOverlay: id }),
  setPointer: (x, y) => set({ pointer: { x, y } }),
  togglePanel: (id) => set((s) => ({ panels: { ...s.panels, [id]: !s.panels[id] } })),
  toggleEventLog: () => set((s) => ({ ...CLOSED, eventLogOpen: !s.eventLogOpen })),
  toggleBriefing: () => set((s) => ({ ...CLOSED, briefingOpen: !s.briefingOpen })),
  togglePost: () => set((s) => ({ ...CLOSED, postOpen: !s.postOpen })),
}));
