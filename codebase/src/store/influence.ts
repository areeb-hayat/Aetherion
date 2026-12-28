/** Influence: what every country holds, and paying for an act out of it (config/influence). What comes in each turn is counted in store/influenceIncome. A leaf: it asks nothing of the diplomacy it pays for. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { INFLUENCE } from '@/config/influence';
import { deferredStorage } from '@/lib/deferredStorage';
import { turnsText } from '@/lib/turnText';

export interface Spent { at: number; delta: number; why: string }
interface State { points: Record<string, number>; /** What the last turn brought each. */ income: Record<string, number>; /** How many think well of each, as last counted. */ friends: Record<string, number>; /** What we paid lately, newest first. */ log: Spent[]; turn: number }
const fresh = (): State => ({ points: {}, income: {}, friends: {}, log: [], turn: -1 });
export const useInfluence = create<State>()(persist(fresh, { name: 'aetherion-influence', version: 1, storage: deferredStorage() as never }));
export const resetInfluence = (): void => useInfluence.setState(fresh());

export const influenceOf = (n: string): number => useInfluence.getState().points[n] ?? INFLUENCE.start;
export const canPay = (n: string, price: number): boolean => price <= 0 || influenceOf(n) >= price - 1e-9;
/** Why a price cannot be paid, with the turns until it can: "Needs 6 Influence, we have 3: in 1 turn". Null if it can. */
export function lacksInfluence(n: string, price: number): string | null {
  if (canPay(n, price)) return null;
  const has = influenceOf(n), a = Math.max(INFLUENCE.least, useInfluence.getState().income[n] ?? INFLUENCE.least);
  return `Needs ${price} Influence, we have ${Math.floor(has)}: in ${turnsText(Math.ceil((price - has) / a - 1e-9))}`;
}
/** Pay for an act, or as much of it as there is (an answer to something that happened is never held back for want of points). `ours`: written in our own book. */
export function payInfluence(n: string, price: number, ours?: { why: string; at: number }): void {
  if (price <= 0) return;
  const has = influenceOf(n), left = Math.max(0, has - price);
  useInfluence.setState((s) => ({ points: { ...s.points, [n]: left }, ...(ours ? { log: [{ at: ours.at, delta: left - has, why: ours.why }, ...s.log].slice(0, 30) } : {}) }));
}
