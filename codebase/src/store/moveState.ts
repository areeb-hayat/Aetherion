/** What is remembered of great moves (store/greatMoves) and of the world's front page (store/frontPage). Apart from the rules, because the campaign's reset reads it before those are loaded. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MoveId } from '@/config/aiPlans';
import { deferredStorage } from '@/lib/deferredStorage';
import type { PaintedName } from '@/ui/icons/Painted';

export interface Move { id: string; kind: MoveId; by: string; on: string; third?: string; from: number; at: number; signs: number; done?: 'yes' | 'dropped' }
interface Moves { list: Move[]; seq: number; month: number; /** Governments the army is about to take, by the hour it was settled. */ coups: Record<string, number>; /** Fronts a landing is to go round, whether they are stuck or not. */ landings: string[] }
const noMoves = (): Moves => ({ list: [], seq: 0, month: -1, coups: {}, landings: [] });
export const useGreatMoves = create<Moves>()(persist(noMoves, { name: 'aetherion-great-moves', version: 1, storage: deferredStorage<Moves>() }));

export interface Page { id: string; at: number; title: string; says: string; icon: PaintedName; nations: string[]; pid?: number; weight: number; /** What else was in the paper. */ also: string[] }
interface Pages { pages: Page[]; /** The one that lies open. */ open: string | null; week: number }
const noPages = (): Pages => ({ pages: [], open: null, week: -1 });
export const useFrontPage = create<Pages>()(persist(noPages, { name: 'aetherion-front-page', version: 1, storage: deferredStorage<Pages>() }));

export function resetMoves(): void { useGreatMoves.setState(noMoves(), true); useFrontPage.setState(noPages(), true); }

/** A coup somebody has prepared: due this month, and it does not fail (store/regimeStore asks). A landing somebody has prepared for months (store/navalWar asks). */
export const coupHook: { done: (n: string) => void } = { done: () => undefined };
export const coupDue = (n: string): boolean => useGreatMoves.getState().coups[n] !== undefined;
export const landsNow = (side: string, foe: string): boolean => useGreatMoves.getState().landings.includes(`${side}>${foe}`);
