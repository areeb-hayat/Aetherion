/** Simulation clock + treasury, fed by the engine worker each frame. */
import { create } from 'zustand';
import type { SimSpeed } from '@/types';
import { SIM } from '@/config/gameConfig';
import { CLOCK } from '@/sim/units';

interface SimState {
  speed: SimSpeed;
  gameHours: number;
  treasury: number;
  setSpeed: (s: SimSpeed) => void;
  setSnapshot: (gameHours: number, treasury: number) => void;
}

export const useSimStore = create<SimState>((set) => ({
  speed: 1,
  gameHours: 0,
  treasury: SIM.startingTreasury,
  setSpeed: (speed) => set({ speed }),
  setSnapshot: (gameHours, treasury) => set({ gameHours, treasury }),
}));
// the rules' own date follows ours at once, so a new or loaded campaign never starts with the last one's date
useSimStore.subscribe((s) => { CLOCK.hours = s.gameHours; });
