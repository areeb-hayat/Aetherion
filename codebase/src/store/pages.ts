/** The full pages over the map, one at a time (docs/SPEC_DOMINATION.md 11): what is open. Drawn by features/pages/PageHost. */
import { create } from 'zustand';
export type Page = { kind: 'silo'; /** The building's id. */ site: string } | { kind: 'carrier'; id: string } | { kind: 'letgo'; ids: readonly string[] };
export const usePages = create<{ now: Page | null }>(() => ({ now: null }));
export const openPage = (now: Page): void => usePages.setState({ now });
export const closePage = (): void => usePages.setState({ now: null });
