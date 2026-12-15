/**
 * BATCH LANE — the way pure sim work leaves the main thread without costing
 * determinism (GDD Ch.10's AI_batch / market / events workers).
 *
 * The world's state lives in main-thread stores, so only a JOB that is a pure
 * function of a serialisable input can run elsewhere. The rule that keeps that
 * deterministic: a job is submitted on game-day D with a DUE day (D + lag) and
 * its result is APPLIED on the due day, never on arrival.
 *
 *   • The worker answered in time  → use its answer.
 *   • It has not                   → compute it right here, synchronously.
 *
 * Both are the same pure function of the same input, so the value the
 * simulation sees on the due day is identical either way, and a replay (or a
 * headless run with no worker at all) reproduces it exactly. Worker timing can
 * change how long the main thread spends, never what it computes.
 *
 * A job must therefore be pure: no store reads, no clock, no randomness that is
 * not in its input. Register it in `jobs.ts` (the worker imports the same file).
 */
export type JobFn = (input: any) => any;

const registry = new Map<string, JobFn>();

/** Register a pure job under a stable name (called from jobs.ts). */
export function registerJob(name: string, fn: JobFn) {
  registry.set(name, fn);
}

/** Run a registered job here and now — the worker's body, and the fallback. */
export function runJob(name: string, input: unknown): unknown {
  const fn = registry.get(name);
  if (!fn) throw new Error(`unknown batch job "${name}"`);
  return fn(input);
}

/** Where jobs are sent: a Worker in the app, anything in a test. */
export interface Executor {
  post(id: number, name: string, input: unknown): void;
}

export interface Ticket<O = unknown> {
  readonly id: number;
  readonly name: string;
  readonly dueDay: number;
  /** Phantom: the output type `collect` returns. */
  readonly _out?: O;
}

export interface Lane {
  /** Queue `name(input)` to be applied on `dueDay`. */
  submit<O = unknown>(name: string, input: unknown, dueDay: number): Ticket<O>;
  /** The job's value, on or after its due day. */
  collect<O>(ticket: Ticket<O>): O;
  /** A reply from the executor (any order, any time). */
  deliver(id: number, output: unknown): void;
  stats: { offloaded: number; fallback: number };
}

export function createLane(exec?: Executor): Lane {
  let next = 1;
  const inputs = new Map<number, unknown>();
  const done = new Map<number, unknown>();
  const stats = { offloaded: 0, fallback: 0 };
  return {
    stats,
    submit(name, input, dueDay) {
      const id = next++;
      inputs.set(id, input);
      exec?.post(id, name, input);
      return { id, name, dueDay } as Ticket<any>;
    },
    collect(t) {
      let out: unknown;
      if (done.has(t.id)) {
        out = done.get(t.id);
        stats.offloaded++;
      } else {
        out = runJob(t.name, inputs.get(t.id));
        stats.fallback++;
      }
      inputs.delete(t.id);
      done.delete(t.id);
      return out as any;
    },
    deliver(id, output) {
      if (inputs.has(id)) done.set(id, output);
    },
  };
}

/** The lane the app uses: jobs go to `batch.worker.ts`. Browser only. */
export function createWorkerLane(): Lane & { dispose(): void } {
  const worker = new Worker(new URL('./workers/batch.worker.ts', import.meta.url), { type: 'module' });
  const lane = createLane({ post: (id, name, input) => worker.postMessage({ id, name, input }) });
  worker.onmessage = (e: MessageEvent) => lane.deliver(e.data.id, e.data.output);
  return Object.assign(lane, { dispose: () => worker.terminate() });
}
