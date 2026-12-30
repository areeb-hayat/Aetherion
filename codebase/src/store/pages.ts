/** The full pages over the map, one at a time (docs/SPEC_DOMINATION.md 11): what is open. Drawn by features/pages/PageHost. */
import { create } from 'zustand';
import type { InstallationKind } from '@/config/installations';
export type Page = { kind: 'turn' } | { kind: 'silo'; /** The building's id. */ site: string } | { kind: 'carrier'; id: string } | { kind: 'letgo'; ids: readonly string[] } | { kind: 'war'; /** The pair, as the wars are kept. */ pk: string } | { kind: 'pillage'; zone: number } | { kind: 'disaster'; id: string } | { kind: 'camps'; /** A group or a camp. */ at?: string; said?: string } | { kind: 'release'; /** The land that is to go. */ pids: readonly number[] } | { kind: 'raze'; pid: number; /** One people or faith; left out, the town. */ target?: string } | { kind: 'found'; pid: number; zone?: number } | { kind: 'tear'; /** A development's id, or `base:province:kind`. */ id: string }
  | { kind: 'build'; pid: number; /** A building of the list, or a base. */ code?: string; base?: InstallationKind; /** Left out: the best free one. */ zone?: number; after?: (r: { ok: boolean; reason?: string }) => void };
export const usePages = create<{ now: Page | null }>(() => ({ now: null }));
export const openPage = (now: Page): void => usePages.setState({ now });
export const closePage = (): void => usePages.setState({ now: null });
