/**
 * The two browser globals the stores touch, and nothing else.
 *
 * MUST be the first import in the suite: zustand's `persist` reads
 * localStorage while the store module is still evaluating, so a stub that
 * arrives after the store import arrives too late.
 */
import { vault } from '@/lib/vault';

// the campaign's own memory stands in for the browser's storage too, so a check can look at either
(globalThis as any).localStorage = vault;

(globalThis as any).document = {
  addEventListener() {},
  removeEventListener() {},
  visibilityState: 'visible',
};

(globalThis as any).window = globalThis;
(globalThis as any).SVGElement = class {}; // the animated cards ask for it (hudChecks draws them)
(globalThis as any).addEventListener ??= () => {}; (globalThis as any).removeEventListener ??= () => {};

/** What the campaign has persisted, so a save/load check can look at it. */
export const savedKeys = () => Array.from({ length: vault.length }, (_, i) => vault.key(i)!);
export const saved = (k: string) => vault.getItem(k);
export const wipeSaves = () => vault.clear();
