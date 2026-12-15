/**
 * A zustand `persist` storage that writes LATER, not on every `set`.
 *
 * `createJSONStorage` stringifies the whole persisted slice on every state
 * change. For the unit store that is every march order, every day of every
 * battle, for every army on the map — with AI-vs-AI wars on the map (WAR_MODEL
 * slice 8b) two thousand units re-serialised a few dozen times a game-day,
 * which measured as 38% of the whole simulation (and the diplomacy store wrote
 * 112 MB of JSON every two game-years the same way). Every campaign store uses
 * this; the session record (sessionStore) is the one written directly, because
 * it IS the autosave. Here the latest value is kept
 * in memory and written once: at most `DELAY_MS` after it changed, or at once by
 * `flushDeferred()` — which the engine calls with every autosave and on
 * `pagehide`, so a reload never finds an older army than the clock it saved.
 */
import type { PersistStorage, StorageValue } from 'zustand/middleware';

const DELAY_MS = 2000;
const pending = new Map<string, unknown>();
let timer: ReturnType<typeof setTimeout> | null = null;

/** Write everything still pending, now. */
export function flushDeferred() {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  for (const [name, value] of pending) {
    try {
      localStorage.setItem(name, JSON.stringify(value));
    } catch {
      // Quota or a blocked store: the next flush tries again with newer state.
    }
  }
  pending.clear();
}

export function deferredStorage<S>(): PersistStorage<S> {
  return {
    getItem: (name) => {
      if (pending.has(name)) return pending.get(name) as StorageValue<S>;
      const raw = localStorage.getItem(name);
      return raw === null ? null : (JSON.parse(raw) as StorageValue<S>);
    },
    setItem: (name, value) => {
      if (frozen) return;
      pending.set(name, value);
      if (timer === null) timer = setTimeout(flushDeferred, DELAY_MS);
    },
    removeItem: (name) => {
      pending.delete(name);
      localStorage.removeItem(name);
    },
  };
}

let frozen = false;
/** Drop everything pending and ignore later writes: used right before a save is
 *  loaded and the page reloads, so the outgoing campaign cannot overwrite it. */
export function freezeDeferred() {
  if (timer !== null) clearTimeout(timer);
  timer = null;
  pending.clear();
  frozen = true;
}
export const isFrozen = () => frozen;
