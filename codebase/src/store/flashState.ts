/** What store/flashpoints keeps: the crises that burn, and when the next one comes. A leaf, so that a new campaign can empty it. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { FlashKind } from '@/config/flashpoints';
import { deferredStorage } from '@/lib/deferredStorage';

export interface Flash { by: string; them: string; kind: FlashKind; pid: number; at: number; /** Talks end it at this hour, if nobody has fired by then. */ talks?: number }
interface State { list: Flash[]; next: number; week: number; past: number; /** How often it has flared up between the same two. */ had: Record<string, number> }
const fresh = (): State => ({ list: [], next: -1, week: -1, past: 0, had: {} });
export const useFlashpoints = create<State>()(persist(fresh, { name: 'aetherion-flashpoints', version: 1, storage: deferredStorage<State>() }));
export const resetFlashpoints = (): void => useFlashpoints.setState(fresh(), true);
