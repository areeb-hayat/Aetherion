/**
 * Where the running campaign is kept: in memory, one text per store. It is filled from a save file before any store is loaded (lib/boot), read back
 * when the campaign is written to disk (lib/saveGame), and never touches the browser's own storage, which held only a few campaigns and failed silently.
 */
import type { StorageLike } from '@/lib/saveSlots';

const mem = new Map<string, string>();
export const vault: StorageLike & { clear: () => void } = {
  get length() { return mem.size; },
  key: (i) => [...mem.keys()][i] ?? null,
  getItem: (k) => mem.get(k) ?? null,
  setItem: (k, v) => void mem.set(k, v),
  removeItem: (k) => void mem.delete(k),
  clear: () => mem.clear(),
};
