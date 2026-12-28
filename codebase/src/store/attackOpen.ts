/** The attack that is being put together (store/attackFlow): a leaf, so that the map, the light and the clicks can ask for it. */
import { create } from 'zustand';

export type Arm = 'land' | 'air' | 'naval';
export const ARMS_OF_ATTACK: readonly Arm[] = ['land', 'air', 'naval'];
/** Somebody of ours who could go, and when he is there (0: this turn). */
export interface Goer { id: string; days: number }
export interface Choice { goers: Goer[]; /** Why nobody of this arm can go. */ why?: string }
export interface Attack {
  pid: number; /** The zone; null at sea. */ zone: number | null;
  arm: Arm | null; picked: readonly string[]; choices: Record<Arm, Choice>;
  /** Units were picked first and the target after: they stay picked if we think better of it. */
  brought: boolean;
}
export const useAttack = create<{ now: Attack | null }>(() => ({ now: null }));
