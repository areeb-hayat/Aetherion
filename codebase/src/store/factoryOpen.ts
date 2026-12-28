/** Which factory's board is open (docs/SPEC_CLEAR_PLAY.md 8). A leaf: nothing is imported here but the store library. */
import { create } from 'zustand';

export type FactoryTab = 'build' | 'research';
export const useFactory = create<{ /** The factory, or null: the list of all of them, where `list` is up. */ at: string | null; list: boolean; tab: FactoryTab; /** What is picked on its board. */ pick: string | null; /** What is ready lies open on the table. */ ready: boolean }>(() => ({ at: null, list: false, tab: 'build', pick: null, ready: false }));
export const openFactory = (id: string, tab: FactoryTab = 'build', pick: string | null = null): void => useFactory.setState({ at: id, list: false, tab, pick, ready: false });
export const openFactories = (): void => useFactory.setState({ at: null, list: true, ready: false });
export const closeFactory = (): void => useFactory.setState({ at: null, list: false });
export const openReady = (up?: boolean): void => useFactory.setState((s) => ({ ready: up ?? !s.ready, at: null, list: false }));
