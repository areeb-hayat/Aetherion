/**
 * A zustand `persist` storage that writes LATER, not on every `set`: the latest value of each store is kept as it is and turned into text only when a
 * save is made. (Written at once it was 38% of the whole simulation.) A save turns one store into text per frame, so no frame carries them all.
 */
import type { PersistStorage, StorageValue } from 'zustand/middleware';
import { vault } from '@/lib/vault';

const pending = new Map<string, unknown>();
let frozen = false;
/** Told when a store changed after a save: lib/saveGame then writes the running campaign once things are quiet. */
let onChange: (() => void) | null = null;
export const onStoreChange = (cb: (() => void) | null): void => { onChange = cb; };

/** Turn everything still pending into text, now. */
export function flushDeferred(): void {
  for (const [name, value] of pending) vault.setItem(name, JSON.stringify(value));
  pending.clear();
}

/** The same, one store at a time with a pause between, from the values as they stand at this moment. */
export async function flushSliced(pause: () => Promise<void>): Promise<void> {
  const now = [...pending];
  for (const [name, value] of now) {
    if (frozen) return;
    vault.setItem(name, JSON.stringify(value));
    if (pending.get(name) === value) pending.delete(name);
    await pause();
  }
}

export function deferredStorage<S>(): PersistStorage<S> {
  return {
    getItem: (name) => {
      if (pending.has(name)) return pending.get(name) as StorageValue<S>;
      const raw = vault.getItem(name);
      return raw === null ? null : (JSON.parse(raw) as StorageValue<S>);
    },
    setItem: (name, value) => {
      if (frozen) return;
      pending.set(name, value);
      onChange?.();
    },
    removeItem: (name) => {
      pending.delete(name);
      vault.removeItem(name);
    },
  };
}

/** Drop everything pending and ignore later writes: used right before a save is loaded and the page starts again. */
export function freezeDeferred(): void {
  pending.clear();
  frozen = true;
}
export const isFrozen = () => frozen;
