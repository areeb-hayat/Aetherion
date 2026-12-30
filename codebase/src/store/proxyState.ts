/** What store/proxy keeps: who helps whom in a war that is not its own. A leaf, so that a new campaign can empty it. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { HelpKind } from '@/config/proxy';
import { deferredStorage } from '@/lib/deferredStorage';

export interface Help { by: string; /** The war, and the side of it that is helped. */ pk: string; to: string; foe: string; kind: HelpKind; since: number; /** Turns it has gone on. */ turns: number; /** The turn it was found out. */ known?: number; /** Dollars so far. */ spent: number }
export const useProxy = create<{ list: Help[]; rev: number }>()(persist(() => ({ list: [] as Help[], rev: 0 }), { name: 'aetherion-proxy', storage: deferredStorage(), version: 1, partialize: (s) => ({ list: s.list }) as never }));
export const resetProxy = (): void => useProxy.setState({ list: [], rev: 0 });
