/** Which message is on stage. UI state only: nothing here is saved or simulated. */
import { create } from 'zustand';
import type { PaperMessage } from './types';

export const usePaperStore = create<{ message: PaperMessage | null; open: (m: PaperMessage) => void; close: () => void }>((set) => ({
  message: null,
  open: (message) => set({ message }),
  close: () => set({ message: null }),
}));
