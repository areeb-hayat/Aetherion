/** Player settings: volume, graphics, key rebinds, tutorial. Persisted separately
 *  from the campaign (a save/load never touches them). */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { SETTINGS_DEFAULTS, type Graphics, type MapArt } from '@/config/ui';
import { applyTheme } from '@/config/cssVars';
import type { ThemeName } from '@/config/tokens';
import { applyBindings, type KeyAction, type KeyMap } from '@/config/keybindings';

interface SettingsState {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  graphics: Graphics;
  mapArt: MapArt;
  showTutorial: boolean;
  theme: ThemeName;
  /** The second set of country colours, for red-green colour blindness. */
  colourBlind: boolean;
  bindings: Partial<KeyMap>;
  set: (patch: Partial<Omit<SettingsState, 'set' | 'bind' | 'resetBindings'>>) => void;
  bind: (a: KeyAction, code: string) => void;
  resetBindings: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      ...SETTINGS_DEFAULTS,
      theme: 'day' as ThemeName,
      colourBlind: false,
      bindings: {},
      set: (patch) => {
        set(patch);
        if (patch.theme) applyTheme(patch.theme);
      },
      bind: (a, code) => {
        const bindings = { ...get().bindings, [a]: code };
        applyBindings(bindings);
        set({ bindings });
      },
      resetBindings: () => {
        applyBindings({});
        set({ bindings: {} });
      },
    }),
    {
      name: 'aetherion.settings.v1',
      // v2: Day became the default. A theme stored by v1 was the old default, not a choice, so it is dropped once.
      version: 2,
      migrate: (old, from) => { const s = { ...(old as Record<string, unknown>) }; if (from < 2) delete s.theme; return s as unknown as SettingsState; },
      storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (s) => {
        applyBindings(s?.bindings ?? {});
        applyTheme(s?.theme ?? 'day');
      },
    },
  ),
);
