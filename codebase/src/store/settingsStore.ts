/** Player settings: volume, graphics, key rebinds, tutorial. Persisted separately
 *  from the campaign (a save/load never touches them). */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { SETTINGS_DEFAULTS, type Graphics } from '@/config/ui';
import { applyLight } from '@/config/cssVars';
import type { LightName } from '@/config/tokens';
import { applyBindings, type KeyAction, type KeyMap } from '@/config/keybindings';

interface SettingsState {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  graphics: Graphics;
  showTutorial: boolean;
  taught: string[];
  turnPage: boolean;
  /** Paper by day or by night. */
  light: LightName;
  /** The second set of country colours, for red-green colour blindness. */
  colourBlind: boolean;
  /** The interface, in hundredths of its usual size; 0 goes by the screen (lib/interfaceSize). */
  size: number;
  bindings: Partial<KeyMap>;
  set: (patch: Partial<Omit<SettingsState, 'set' | 'bind' | 'resetBindings'>>) => void;
  bind: (a: KeyAction, code: string) => void;
  resetBindings: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      ...SETTINGS_DEFAULTS,
      colourBlind: false,
      size: 0,
      bindings: {},
      set: (patch) => { if (patch.light) applyLight(patch.light); set(patch); },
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
      // v4: day and night are back (v3 had taken them away), and everyone starts by day
      version: 4,
      migrate: (old) => { const s = { light: 'day', ...(old as Record<string, unknown>) } as Record<string, unknown>; delete s.theme; return s as unknown as SettingsState; },
      storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (s) => {
        applyBindings(s?.bindings ?? {}); applyLight(s?.light ?? 'day');
      },
    },
  ),
);
