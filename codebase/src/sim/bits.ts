/**
 * Long work in small bites. A job written as a generator stops at each `yield`; the scheduler (sim/aiScheduler) looks at the time there and lets the map
 * draw a picture before it goes on. Nothing else runs in between, so the result is that of one long job, whatever the machine.
 */
export type Bits<T = void> = Generator<undefined, T, void>;
/** All of it at once: for whoever cannot wait. */
export function whole<T>(g: Bits<T>): T { for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** As a job for the scheduler: each run does one bite and hands back the rest. */
/** Which run of the world's work is going on; 0 while none is. Within one run nobody keeps what a store held before, so a store may add to its own copy instead of making another. */
export const running = { id: 0, /** Counts the world's days as their work begins: what is kept for a day is thrown away with it. */ day: 0 };
/** Something about a pair of places that is asked again and again in a day's work and does not change in it. Outside that work it is always worked out anew. */
export function perDay<T>(work: (a: number, b: number) => T): (a: number, b: number) => T {
  const kept = new Map<number, T>(); let day = -1;
  return (a, b) => {
    if (!running.id) return work(a, b);
    if (day !== running.day) { day = running.day; kept.clear(); }
    const k = a * 1_000_003 + b; let v = kept.get(k);
    if (v === undefined) kept.set(k, (v = work(a, b)));
    return v;
  };
}

export function bites(start: () => Bits): () => void | (() => void)[] {
  let g: Bits | null = null;
  const step = (): void | (() => void)[] => { g ??= start(); if (!g.next().done) return [step]; };
  return Object.assign(step, { of: start });
}
