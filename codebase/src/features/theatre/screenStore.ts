/** Which people screen is open. */
import { create } from 'zustand';

interface ScreenState {
  screen: 'command' | 'people' | null;
  /** a person whose file is open inside the people screen */
  personId: string | null;
  show: (screen?: 'command' | 'people', personId?: string | null) => void;
  open: (personId: string | null) => void;
  hide: () => void;
}

export const useScreenStore = create<ScreenState>()((set) => ({
  screen: null,
  personId: null,
  show: (screen = 'command', personId = null) => set({ screen, personId }),
  open: (personId) => set({ personId }),
  hide: () => set({ screen: null, personId: null }),
}));
