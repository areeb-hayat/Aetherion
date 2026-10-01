/**
 * Historical memory's runtime channel (GDD Ch.22). No imports, for the reason
 * nuclearChannel has none: diplomacyStore reads it (opinion) and writes to it
 * (the events a memory is made of), and the memory store reads diplomacy.
 */

/** What each live epochal memory adds to opinion, `a>b` (a's view of b). */
let shift: ReadonlyMap<string, number> = new Map();
/** Who holds a live epochal grievance against whom, `a>b`. */
let live: ReadonlySet<string> = new Set();

export function publishEpochal(s: ReadonlyMap<string, number>, l: ReadonlySet<string>) {
  shift = s;
  live = l;
}

export const epochalOpinion = (a: string, b: string): number => shift.get(`${a}>${b}`) ?? 0;
export const epochalGrievance = (a: string, b: string): boolean => live.has(`${a}>${b}`);

/** Events the diplomacy layer records as they happen, drained by the memory
 *  store on its next tick — with the perpetrator's framework of that day. */
export interface MemoryEvent {
  kind: 'INVASION' | 'BETRAYAL';
  victim: string;
  perpetrator: string;
  what: string;
}

let pending: MemoryEvent[] = [];

export function noteMemory(e: MemoryEvent) {
  pending.push(e);
}

export function drainMemory(): MemoryEvent[] {
  const out = pending;
  pending = [];
  return out;
}
