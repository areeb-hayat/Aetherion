/**
 * The two browser globals the stores touch, and nothing else.
 *
 * MUST be the first import in the suite: zustand's `persist` reads
 * localStorage while the store module is still evaluating, so a stub that
 * arrives after the store import arrives too late.
 */
const mem = new Map<string, string>();

(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
  get length() {
    return mem.size;
  },
  key: (i: number) => [...mem.keys()][i] ?? null,
};

(globalThis as any).document = {
  addEventListener() {},
  removeEventListener() {},
  visibilityState: 'visible',
};

(globalThis as any).window = globalThis;
(globalThis as any).SVGElement = class {}; // the animated cards ask for it (hudChecks draws them)
(globalThis as any).addEventListener ??= () => {}; (globalThis as any).removeEventListener ??= () => {};

/** What the campaign has persisted, so a save/load check can look at it. */
export const savedKeys = () => [...mem.keys()];
export const saved = (k: string) => mem.get(k) ?? null;
export const wipeSaves = () => mem.clear();
