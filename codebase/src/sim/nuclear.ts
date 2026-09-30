/**
 * ============================================================================
 *  AETHERION — THE NUCLEAR LIFECYCLE  (GDD Ch.17; pure math, state in nuclearStore)
 * ============================================================================
 *  A programme advances through `config/nuclear`'s five stages; who KNOWS how
 *  far it has got is computed, never stored — `knownStage` reads each stage's
 *  start and its signature off the same evidence clock covert operations use.
 */
import { NUCLEAR, STAGES, type NuclearStage } from '@/config/nuclear';
import { coverage, type Ties } from '@/sim/intelligence';

export interface Programme {
  nation: string;
  /** 1–3: working on it. 4: tested, building to a deterrent. 5: a deterrent. */
  stage: NuclearStage;
  /** Progress through a working stage (1–3), 0..1. */
  progress: number;
  /** gameHours each stage began — the start of its signature. */
  began: Partial<Record<NuclearStage, number>>;
  /** Deliverable warheads, from the first test on. */
  warheads: number;
  /** Paused by its own government. Its signature stays where it was. */
  halted?: boolean;
  /** A superpower has already put an ultimatum over it (sim/dialogue). */
  ultimatum?: boolean;
}

const DAY = 24;

export function newProgramme(nation: string, now: number): Programme {
  return { nation, stage: 1, progress: 0, began: { 1: now }, warheads: 0 };
}

/** Advance a programme by `days`. Pure: returns what it becomes, and the
 *  stages it entered on the way (so the store can announce them). A stage
 *  boundary is stamped at the hour it was actually crossed, not the end of
 *  the step, so detection is as exact as the evidence clock. */
export function advanceProgramme(p: Programme, days: number, now: number): { next: Programme; entered: NuclearStage[] } {
  if (p.halted || days <= 0) return { next: p, entered: [] };
  const next: Programme = { ...p, began: { ...p.began } };
  const entered: NuclearStage[] = [];
  let left = days;
  while (left > 0) {
    if (next.stage <= 3) {
      const years = STAGES[next.stage].years;
      const need = (1 - next.progress) * years * 360;
      // A hair of tolerance: a day at a time, float addition leaves a stage at
      // 0.9999999 on the day it should finish.
      if (left < need - 1e-6) {
        next.progress += left / (years * 360);
        left = 0;
      } else {
        left -= need;
        const at = now - left * DAY;
        next.stage = (next.stage + 1) as NuclearStage;
        next.progress = 0;
        next.began[next.stage] = at;
        entered.push(next.stage);
        // The test IS the first warhead on a delivery vehicle.
        if (next.stage === 4) next.warheads = 1;
      }
    } else if (next.stage === 4) {
      const need = ((NUCLEAR.minimumDeterrent - next.warheads) / NUCLEAR.warheadsPerYear) * 360;
      if (left < need - 1e-6) {
        next.warheads += (left / 360) * NUCLEAR.warheadsPerYear;
        left = 0;
      } else {
        left -= need;
        next.warheads = NUCLEAR.minimumDeterrent;
        next.stage = 5;
        next.began[5] = now - left * DAY;
        entered.push(5);
      }
    } else {
      next.warheads += (left / 360) * NUCLEAR.arsenalGrowthPerYear;
      left = 0;
    }
  }
  return { next, entered };
}

/** How far along `observer` knows `p` to be, 0 (not at all) to 5. The latest
 *  stage whose signature has reached it; knowing a later stage means knowing
 *  the earlier ones. A state always knows its own. */
export function knownStage(observer: string, p: Programme, now: number, years: number, ties: Ties): number {
  if (observer === p.nation) return p.stage;
  for (let s = p.stage; s >= 1; s--) {
    const began = p.began[s as NuclearStage];
    if (began === undefined) continue;
    const def = STAGES[s as NuclearStage];
    if (def.signatureDays === 0) {
      if (now >= began) return s;
      continue;
    }
    const cov = coverage(observer, p.nation, def.seenBy, years, ties);
    if (cov > 0 && now >= began + (def.signatureDays / cov) * DAY) return s;
  }
  return 0;
}

export { publishNuclear, builtWarheads, nuclearIsolated } from '@/sim/nuclearChannel';

/* -- self-check ------------------------------------------------------------------ */

export function nuclearSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`nuclear self-check failed: ${what}`);
  };
  const H = DAY * 360;

  // The standard pace finishes the working stages in their stated years.
  const working = (STAGES[1].years + STAGES[2].years + STAGES[3].years) * 360;
  let p = newProgramme('X', 0);
  const r = advanceProgramme(p, working, working * DAY);
  ok(r.next.stage === 4 && r.next.warheads === 1, `ten years of work reaches a test (stage ${r.next.stage})`);
  ok(r.entered.join(',') === '2,3,4', 'and passes through every stage on the way');
  ok(Math.abs((r.next.began[4] ?? 0) - working * DAY) < 1e-6, 'stamped at the hour it happened');

  // Taken a day at a time, it arrives at the same place.
  p = newProgramme('X', 0);
  for (let d = 1; d <= working; d++) p = advanceProgramme(p, 1, d * DAY).next;
  ok(p.stage === 4, 'a day at a time gets there too');

  // A deterrent is the minimum, then it keeps growing.
  const deterrent = advanceProgramme(r.next, 360 * 2, working * DAY + 2 * H).next;
  ok(deterrent.stage === 5 && deterrent.warheads >= NUCLEAR.minimumDeterrent, 'a test becomes a deterrent');

  // A halted programme stands still.
  const paused = { ...p, halted: true };
  ok(advanceProgramme(paused, 400, 0).next === paused, 'a halted programme stands still');
  return true;
}
