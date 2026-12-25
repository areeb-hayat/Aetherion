/** What is playing and what has been left behind. Cosmetic only: nothing here
 *  is saved or read by the sim. */
import { create } from 'zustand';

export type FxType = 'ground' | 'air' | 'missile' | 'nuclear' | 'artillery' | 'naval' | 'drone' | 'terror' | 'unrest' | 'coup';
export const FX_TYPES: FxType[] = ['ground', 'air', 'missile', 'nuclear', 'artillery', 'naval', 'drone', 'terror', 'unrest', 'coup'];

export interface Fx {
  key: string;
  type: FxType;
  pid: number;
  /** the zones that were hit; none: the whole province */
  zones?: readonly number[];
  /** the province the firing unit, base or battery is in */
  from?: number;
  /** nation ids: who struck, and who was struck */
  side: string;
  against: string;
  /** What struck: unit type, catalogue code. */
  unit?: string; model?: string;
  outcome: 'hit' | 'repelled' | 'intercepted' | 'miss' | 'destroyed' | 'taken';
  seed: number;
  /** performance.now() and ms; loops have no end */
  start: number;
  length: number;
  loop?: boolean;
}

/** Scorch or wasteland that stays after the blast. */
export interface Mark { key: string; pid: number; zones?: readonly number[]; kind: 'scorch' | 'waste'; until: number; seed: number }

const MAX_LIVE = 14;
const MAX_MARKS = 30;

interface FxState {
  live: Fx[];
  marks: Mark[];
  play: (fx: Fx) => void;
  end: (key: string) => void;
  mark: (m: Mark) => void;
  clear: () => void;
}

export const useFxStore = create<FxState>()((set) => ({
  live: [],
  marks: [],
  // one effect of a type per province at a time: a busy front must not stack up
  play: (fx) => set((s) => ({ live: [...s.live.filter((x) => !(x.pid === fx.pid && x.type === fx.type && x.zones?.[0] === fx.zones?.[0])), fx].slice(-MAX_LIVE) })),
  end: (key) => set((s) => ({ live: s.live.filter((x) => x.key !== key) })),
  mark: (m) => set((s) => ({ marks: [...s.marks.filter((x) => !(x.pid === m.pid && x.kind === m.kind && x.zones?.[0] === m.zones?.[0])), m].slice(-MAX_MARKS) })),
  clear: () => set({ live: [], marks: [] }),
}));
