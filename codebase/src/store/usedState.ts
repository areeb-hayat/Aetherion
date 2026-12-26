/** The second-hand market as it is saved (docs/SPEC_REALISM.md 6; the rules are in store/usedMarket). Apart from them, because the campaign's reset and the armies read it before those are loaded. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import type { Unit } from '@/sim/units';

/** Another country's ship or squadron on offer. `unit`: as it is on the day it was listed. */
export interface Lot { id: string; seller: string; unit: Unit; /** Asked on the first day. */ price: number; since: number }
interface Kept {
  week: number; lots: Lot[];
  /** Ours: since when each is on the list (store/dealState holds which). */
  since: Record<string, number>;
  /** Bought by us and on the way. */
  coming: { unit: Unit; from: string; due: number; told?: true }[];
  /** Of countries whose army does not stand on the map: what they bought, and which of their first day's units they let go. */
  books: Record<string, Unit[]>; gone: Record<string, string[]>;
}
const fresh = (): Kept => ({ week: -1, lots: [], since: {}, coming: [], books: {}, gone: {} });
export const useUsed = create<Kept>()(persist(fresh, { name: 'aetherion-used', version: 1, storage: deferredStorage<Kept>() }));
export const resetUsed = (): void => { useUsed.setState(fresh(), true); };
/** A country's army as it would stand on the map: without what it let go, with what it bought. */
export function asBooked(nation: string, units: Unit[]): Unit[] {
  const { books, gone } = useUsed.getState(), less = gone[nation], more = books[nation];
  if (!less?.length && !more?.length) return units;
  const base = (u: Unit): number => units.find((x) => x.type === u.type)?.location ?? u.location;
  return [...(less?.length ? units.filter((u) => !less.includes(u.id)) : units), ...(more ?? []).map((u) => ({ ...u, location: base(u) }))];
}
