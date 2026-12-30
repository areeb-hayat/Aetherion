/** Where a nuclear weapon is about to fall: the window that asks before it is fired (features/war/NukeWindow). A leaf. */
import { create } from 'zustand';
import type { StrikeKind } from '@/config/nuclear';
export const useNukeAsk = create<{ at: { kind: StrikeKind; foe: string; zone: number } | null }>(() => ({ at: null }));
