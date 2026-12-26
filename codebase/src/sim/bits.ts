/**
 * Long work in small bites. A job written as a generator stops at each `yield`; the scheduler (sim/aiScheduler) looks at the time there and lets the map
 * draw a picture before it goes on. Nothing else runs in between, so the result is that of one long job, whatever the machine.
 */
export type Bits<T = void> = Generator<undefined, T, void>;
/** All of it at once: for whoever cannot wait. */
export function whole<T>(g: Bits<T>): T { for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** As a job for the scheduler: each run does one bite and hands back the rest. */
/** Which run of the world's work is going on; 0 while none is. Within one run nobody keeps what a store held before, so a store may add to its own copy instead of making another. */
export const running = { id: 0 };

export function bites(start: () => Bits): () => void | (() => void)[] {
  let g: Bits | null = null;
  const step = (): void | (() => void)[] => { g ??= start(); if (!g.next().done) return [step]; };
  return Object.assign(step, { of: start });
}
