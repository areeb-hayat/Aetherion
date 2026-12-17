/** Sound on/off switch, kept apart from the campaign saves. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AudioState {
  muted: boolean;
  setMuted: (muted: boolean) => void;
  toggleMuted: () => void;
}

export const useAudioStore = create<AudioState>()(
  persist(
    (set) => ({
      muted: false,
      setMuted: (muted) => set({ muted }),
      toggleMuted: () => set((s) => ({ muted: !s.muted })),
    }),
    { name: 'aetherion.audio.v1' },
  ),
);
