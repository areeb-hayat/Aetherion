/**
 * ============================================================================
 *  AETHERION — EPOCHAL MEMORY  (GDD Ch.22; pure math, state in memoryStore)
 * ============================================================================
 *  Which memories are live, and what they move. See config/memory for why a
 *  seeded memory counts only by how it has changed since the campaign began.
 */
import { MEMORY, EPOCHAL_SEEDS, type EpochKind } from '@/config/memory';
import type { RegimeFamily } from '@/config/regime';

export interface Epoch {
  victim: string;
  perpetrator: string;
  family: RegimeFamily;
  kind: EpochKind;
  what: string;
  /** gameHours it was made; absent for history. */
  at?: number;
}

export interface EpochalView {
  /** Opinion shift, `victim>perpetrator`. */
  shift: Map<string, number>;
  /** Live grievances, `victim>perpetrator`. */
  live: Set<string>;
}

/** What every memory adds now. `familyNow` and `familyAtStart` say which
 *  framework each state has today and had the day the campaign began. */
export function epochalView(
  made: readonly Epoch[],
  familyNow: (id: string) => RegimeFamily,
  familyAtStart: (id: string) => RegimeFamily,
  seeds: readonly Epoch[] = EPOCHAL_SEEDS,
): EpochalView {
  const shift = new Map<string, number>();
  const live = new Set<string>();
  const add = (e: Epoch, v: number) => {
    if (v === 0) return;
    const k = `${e.victim}>${e.perpetrator}`;
    shift.set(k, (shift.get(k) ?? 0) + v);
  };
  for (const e of seeds) {
    const now = familyNow(e.perpetrator) === e.family;
    const then = familyAtStart(e.perpetrator) === e.family;
    if (now) live.add(`${e.victim}>${e.perpetrator}`);
    // Today's baselines already hold it as it stood on day one.
    add(e, ((now ? 1 : 0) - (then ? 1 : 0)) * MEMORY.opinion);
  }
  for (const e of made) {
    if (familyNow(e.perpetrator) !== e.family) continue;
    live.add(`${e.victim}>${e.perpetrator}`);
    add(e, MEMORY.opinion);
  }
  return { shift, live };
}

/* -- self-check ------------------------------------------------------------------ */

export function memorySelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`memory self-check failed: ${what}`);
  };
  const today = (id: string): RegimeFamily => (id === 'RUS' || id === 'CHN' ? 'CLOSED' : 'ELECTORAL');
  const seeds: Epoch[] = [
    { victim: 'POL', perpetrator: 'DEU', family: 'CLOSED', kind: 'INVASION', what: 'x' },
    { victim: 'POL', perpetrator: 'RUS', family: 'CLOSED', kind: 'INVASION', what: 'y' },
  ];
  const v0 = epochalView([], today, today, seeds);
  ok(v0.shift.size === 0, 'on the first day history moves nothing: the baselines already hold it');
  ok(v0.live.has('POL>RUS') && !v0.live.has('POL>DEU'), 'a memory is live only while its framework rules');
  const fascist = (id: string): RegimeFamily => (id === 'DEU' ? 'CLOSED' : today(id));
  const v1 = epochalView([], fascist, today, seeds);
  ok(v1.shift.get('POL>DEU') === MEMORY.opinion && v1.live.has('POL>DEU'), 'a Germany that turns closed inherits what a closed Germany did');
  const free = (id: string): RegimeFamily => (id === 'RUS' ? 'ELECTORAL' : today(id));
  const v2 = epochalView([], free, today, seeds);
  ok(v2.shift.get('POL>RUS') === -MEMORY.opinion && !v2.live.has('POL>RUS'), 'and a Russia that turns electoral lays the Soviet one to rest');
  const made: Epoch[] = [{ victim: 'UKR', perpetrator: 'RUS', family: 'CLOSED', kind: 'INVASION', what: 'z', at: 0 }];
  ok(epochalView(made, today, today, []).shift.get('UKR>RUS') === MEMORY.opinion, 'a memory made in the campaign counts in full');
  ok(!epochalView(made, free, today, []).shift.has('UKR>RUS'), 'for as long as its framework holds');
  return true;
}
