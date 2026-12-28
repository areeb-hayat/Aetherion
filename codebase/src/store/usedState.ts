/** The arms market as it is saved (docs/SPEC_REALISM.md 6; the rules are in store/usedMarket). Apart from them, because the campaign's reset and the armies read it before those are loaded. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import type { Unit } from '@/sim/units';

/** So many finished pieces of a design: missiles by the crate, a squadron fresh from the factory. */
export interface Goods { design: string; count: number }
/** Something on offer: a unit, as it is on the day it was listed, or goods out of a store. */
export interface Lot { id: string; seller: string; unit?: Unit; goods?: Goods; /** Asked on the first day. */ price: number; since: number }
/** Who looked at one of ours, and why it walked on. */
export interface Look { by: string; at: number; says: 'dear' | 'bid' | 'no' }
interface Kept {
  week: number; lots: Lot[];
  /** Ours: since when each is on the list (store/dealState holds which). */
  since: Record<string, number>;
  /** What we ask for each, where we named a price ourselves; what we put up out of our stores; who looked. */
  asks: Record<string, number>; ours: Lot[]; looks: Record<string, Look[]>;
  /** Bought by us and on the way. */
  coming: { id: string; unit?: Unit; goods?: Goods; from: string; due: number; told?: true }[];
  /** Of countries whose army does not stand on the map: what they bought, and which of their first day's units they let go. */
  books: Record<string, Unit[]>; gone: Record<string, string[]>;
}
const fresh = (): Kept => ({ week: -1, lots: [], since: {}, asks: {}, ours: [], looks: {}, coming: [], books: {}, gone: {} });
export const useUsed = create<Kept>()(persist(fresh, { name: 'aetherion-used', version: 1, storage: deferredStorage<Kept>() }));
export const resetUsed = (): void => { useUsed.setState(fresh(), true); };
/** A country's army as it would stand on the map: without what it let go, with what it bought. */
export function asBooked(nation: string, units: Unit[]): Unit[] {
  const { books, gone } = useUsed.getState(), less = gone[nation], more = books[nation];
  if (!less?.length && !more?.length) return units;
  const base = (u: Unit): number => units.find((x) => x.type === u.type)?.location ?? u.location;
  return [...(less?.length ? units.filter((u) => !less.includes(u.id)) : units), ...(more ?? []).map((u) => ({ ...u, location: base(u) }))];
}
