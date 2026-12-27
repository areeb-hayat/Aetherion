/**
 * ============================================================================
 *  AETHERION — THE NUCLEAR LIFECYCLE  (GDD Ch.17; pure math, state in nuclearStore)
 * ============================================================================
 *  A programme advances through `config/nuclear`'s five stages; who KNOWS how
 *  far it has got is computed, never stored — `knownStage` reads each stage's
 *  start and its signature off the same evidence clock covert operations use.
 */
import { DOCTRINE, FIRST_USE, NUCLEAR, STAGES, type NuclearStage, type StrikeKind } from '@/config/nuclear';
import { TERRITORY } from '@/config/territory';
import { coverage, sharersOf, type Ties } from '@/sim/intelligence';
import type { Discipline } from '@/config/intelligence';
import { pactPartnersOf } from '@/sim/diplomacy';
import { forcesOf } from '@/sim/military';
import { advanceWar, outcomeOf } from '@/sim/war';
import { capitalProvinceOf } from '@/sim/territory';
import type { War, Side } from '@/sim/war';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { getNationStat } from '@/features/menu/nationStats';
import { falloutUnrest, seenNuclear, tradeDropAt, deepenTradeDrop } from '@/sim/nuclearChannel';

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
  /** Ready, and never tested: only spies find it out (owner, 2026-12-27). The player's alone; the others test at once. */
  secret?: boolean;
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
export function advanceProgramme(p: Programme, days: number, now: number, pace: (stage: NuclearStage) => number = () => 1, quiet = false): { next: Programme; entered: NuclearStage[] } {
  if (p.halted || days <= 0) return { next: p, entered: [] };
  const next: Programme = { ...p, began: { ...p.began } };
  const entered: NuclearStage[] = [];
  let left = days;
  while (left > 0) {
    const by = pace(next.stage); // places at work on it (store/atom): none, and it stands still
    if (by <= 0) return { next: entered.length || next.progress !== p.progress || next.warheads !== p.warheads ? next : p, entered };
    if (next.stage <= 3) {
      const years = STAGES[next.stage].years;
      const need = ((1 - next.progress) * years * 360) / by;
      // A hair of tolerance: a day at a time, float addition leaves a stage at
      // 0.9999999 on the day it should finish.
      if (left < need - 1e-6) {
        next.progress += (left * by) / (years * 360);
        left = 0;
      } else {
        left -= need;
        const at = now - left * DAY;
        next.stage = (next.stage + 1) as NuclearStage;
        next.progress = 0;
        next.began[next.stage] = at;
        entered.push(next.stage);
        // The test IS the first warhead on a delivery vehicle.
        if (next.stage === 4) { next.warheads = 1; if (quiet) next.secret = true; }
      }
    } else if (next.stage === 4) {
      const need = ((NUCLEAR.minimumDeterrent - next.warheads) / (NUCLEAR.warheadsPerYear * by)) * 360;
      if (left < need - 1e-6) {
        next.warheads += (left / 360) * NUCLEAR.warheadsPerYear * by;
        left = 0;
      } else {
        left -= need;
        next.warheads = NUCLEAR.minimumDeterrent;
        next.stage = 5;
        next.began[5] = now - left * DAY;
        entered.push(5);
      }
    } else {
      next.warheads += (left / 360) * NUCLEAR.arsenalGrowthPerYear * by;
      left = 0;
    }
  }
  return { next, entered };
}

/** How far along `observer` knows `p` to be, 0 (not at all) to 5. The latest
 *  stage whose signature has reached it; knowing a later stage means knowing
 *  the earlier ones. A state always knows its own. */
export function knownStage(
  observer: string,
  p: Programme,
  now: number,
  years: number,
  ties: Ties,
  cov: (observer: string, nation: string, d: Discipline) => number = (a, b, d) => coverage(a, b, d, years, ties),
): number {
  if (observer === p.nation) return p.stage;
  if (p.secret) {
    const c = cov(observer, p.nation, 'GEOINT');
    if (c > 0 && now >= (p.began[4] ?? now) + (NUCLEAR.secret.days / c) * DAY) return 4;
  }
  for (let s = p.secret ? 3 : p.stage; s >= 1; s--) {
    const began = p.began[s as NuclearStage];
    if (began === undefined) continue;
    const def = STAGES[s as NuclearStage];
    if (def.signatureDays === 0) {
      if (now >= began) return s;
      continue;
    }
    const c = cov(observer, p.nation, def.seenBy);
    if (c > 0 && now >= began + (def.signatureDays / c) * DAY) return s;
  }
  return 0;
}

export {
  publishNuclear,
  builtWarheads,
  spentWarheads,
  nuclearIsolated,
  falloutUnrest,
  falloutAt,
  falloutUnrestAt,
  worldTradeDrop,
  tradeDropAt,
  deepenTradeDrop,
  type Fallout,
  type TradeShock,
} from '@/sim/nuclearChannel';

/* -- first use ------------------------------------------------------------------ */

/** The provinces of `target` a strike lands on. STRATEGIC: its capital.
 *  TACTICAL: the ones nearest `facing` — its enemy in the war, which is where
 *  the front is — ranked the way a peace ranks what an army reached
 *  (sim/territory.spoilsFrom), ties by id so the same strike always hits the
 *  same ground. */
export function strikeTargets(kind: StrikeKind, target: string, facing: string): number[] {
  if (kind === 'STRATEGIC') {
    const c = capitalProvinceOf(target);
    return c === null ? [] : [c];
  }
  const from = getNationStat(facing)?.centroid;
  if (!from) return [];
  const { provinces } = useWorldStore.getState();
  return provincesOf(target)
    .map((id) => {
      const c = provinces.get(id)!.centroid;
      return { id, d: Math.hypot(c[0] - from[0], c[1] - from[1]) };
    })
    .sort((a, b) => a.d - b.d || a.id - b.id)
    .slice(0, FIRST_USE.tacticalProvinces)
    .map((r) => r.id);
}

/** Who answers `by`'s strike on `victim` in kind: the victim, if it has the
 *  warheads; if not, the strongest nuclear power whose umbrella covers it —
 *  and not one that is also `by`'s ally, which is not going to fire on it for
 *  them. Null if nobody can. The MAD brake reads the same answer before a
 *  state fires, so an umbrella deters whether or not its holder has joined the
 *  war yet: that is what an umbrella is. */
export function answererFor(by: string, victim: string, kind: StrikeKind, ties: Ties, asSeen = false): string | null {
  const need = FIRST_USE.warheads[kind];
  // before it fires, a government counts only what it knows of
  const counts = (id: string) => !asSeen || seenNuclear.share(by, id) > 0;
  if (forcesOf(victim).warheads >= need && counts(victim)) return victim;
  const friends = new Set(sharersOf(by, ties));
  let best: string | null = null;
  let bestDeterrence = 0;
  for (const id of sharersOf(victim, ties)) {
    if (id === by || friends.has(id)) continue;
    const f = forcesOf(id);
    if (f.warheads >= need && counts(id) && f.deterrence > bestDeterrence) {
      bestDeterrence = f.deterrence;
      best = id;
    }
  }
  return best;
}

/** Where the front stands AGAINST `id`, -100..100: positive is ground lost. */
export function frontAgainst(war: War, id: string): number {
  return war.attacker === id ? -war.front : war.front;
}

/** Run a war forward to its end with the war model itself, and say who loses —
 *  null for a negotiated end (or none inside the horizon). */
export function projectedLoser(war: War, now: number, years: number): string | null {
  let w = war;
  let t = now;
  const step = DOCTRINE.projectionStepDays;
  for (let d = 0; d < DOCTRINE.projectionYears * 360; d += step) {
    w = advanceWar(w, step, years + d / 360);
    t += step * DAY;
    const out = outcomeOf(w, t);
    if (out.kind === 'ongoing') continue;
    return out.kind === 'negotiated' ? null : out.loser;
  }
  return null;
}

/** DOCTRINE's existential test for a principal: the war is already taking its
 *  land, and run to its end, it loses. */
export function facingDefeat(war: War, id: string, now: number, years: number): boolean {
  if (war.attacker !== id && war.defender !== id) return false;
  if (frontAgainst(war, id) < TERRITORY.minFront) return false;
  return projectedLoser(war, now, years) === id;
}

/** The kind of strike a state with `warheads` can make: tactical if it has the
 *  salvo, a city if it has fewer, none at all without any. */
export function doctrineKind(warheads: number): StrikeKind | null {
  if (warheads >= FIRST_USE.warheads.TACTICAL) return 'TACTICAL';
  if (warheads >= FIRST_USE.warheads.STRATEGIC) return 'STRATEGIC';
  return null;
}

/** MOTIVE's restraint: a nuclear power is bound to defend `id` — by a
 *  military bloc or a bilateral defence treaty (`pactPartnersOf`), or an
 *  ALLIANCE treaty in force (`ties`). */
export function underUmbrella(id: string, ties: Ties): boolean {
  return [...pactPartnersOf(id), ...ties.treatyAllies(id)].some((p) => forcesOf(p).warheads > 0);
}

/** Why an AI programme began (config/nuclear MOTIVE): a defeat by `other`,
 *  or `other`'s bomb. */
export interface Motive {
  kind: 'DEFEAT' | 'RIVAL';
  other: string;
}

/** What the motive review needs to know, read from the world by the store. */
export interface MotiveView {
  underUmbrella: boolean;
  /** Does `holder` still hold provinces taken from `loser`, with the claim
   *  to them still alive? */
  stillHolds: (loser: string, holder: string) => boolean;
  /** A programme under way, or a weapon. */
  armed: (id: string) => boolean;
  atWar: (a: string, b: string) => boolean;
}

/** THE WAY BACK: has the reason `id` began its programme gone? The reason it
 *  has, in the world's own terms — or null if it still holds. */
export function motiveGone(id: string, m: Motive, v: MotiveView): 'UMBRELLA' | 'DEFEAT' | 'RIVAL' | null {
  if (v.underUmbrella) return 'UMBRELLA';
  if (m.kind === 'DEFEAT' && !v.stillHolds(id, m.other)) return 'DEFEAT';
  if (m.kind === 'RIVAL' && !v.armed(m.other) && !v.atWar(id, m.other)) return 'RIVAL';
  return null;
}


/** What a strike does to the war it is fired in, by the side `by` firing it:
 *  TACTICAL breaks the front toward the striker, and both kinds tire the side
 *  it lands on. Pure. */
export function strikeWar(war: War, kind: StrikeKind, by: Side): War {
  const sign = by === 'attacker' ? 1 : -1;
  const front = Math.max(-100, Math.min(100, war.front + sign * FIRST_USE.front[kind]));
  const hit = FIRST_USE.exhaustion[kind];
  return by === 'attacker'
    ? { ...war, front, defenderExhaustion: Math.min(1, war.defenderExhaustion + hit) }
    : { ...war, front, attackerExhaustion: Math.min(1, war.attackerExhaustion + hit) };
}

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
  ok(r.next.stage === 4 && r.next.warheads === 1, `the working years reach a test (stage ${r.next.stage})`);
  ok(r.entered.join(',') === '2,3,4', 'and passes through every stage on the way');
  ok(Math.abs((r.next.began[4] ?? 0) - working * DAY) < 1e-6, 'stamped at the hour it happened');

  // Taken a day at a time, it arrives at the same place.
  p = newProgramme('X', 0);
  for (let d = 1; d <= working; d++) p = advanceProgramme(p, 1, d * DAY).next;
  ok(p.stage === 4, 'a day at a time gets there too');

  // A deterrent is the minimum, then it keeps growing.
  const deterrent = advanceProgramme(r.next, 360 * 2, working * DAY + 2 * H).next;
  ok(deterrent.stage === 5 && deterrent.warheads >= NUCLEAR.minimumDeterrent, 'a test becomes a deterrent');

  // One kept quiet is ready and untested: nobody hears of it the day it happens, spies do in time.
  const hid = advanceProgramme(newProgramme('X', 0), working, working * DAY, () => 1, true).next;
  ok(hid.stage === 4 && !!hid.secret && hid.warheads === 1, 'a weapon can be made without a test');
  ok(knownStage('Y', hid, working * DAY, 0, {} as Ties, () => 1) === 3 && knownStage('Y', hid, (working + NUCLEAR.secret.days + 1) * DAY, 0, {} as Ties, () => 1) === 4, 'and is found out by spies alone');

  // A halted programme stands still.
  const paused = { ...p, halted: true };
  ok(advanceProgramme(paused, 400, 0).next === paused, 'a halted programme stands still');

  // FIRST USE. A tactical strike breaks the front toward whoever fired it,
  // from either side, and tires the side it lands on.
  const war = {
    attacker: 'A', defender: 'B', attackerAllies: [], defenderAllies: [], since: 0,
    front: 0, attackerExhaustion: 0.2, defenderExhaustion: 0.2,
  } as War;
  const byAtt = strikeWar(war, 'TACTICAL', 'attacker');
  const byDef = strikeWar(war, 'TACTICAL', 'defender');
  ok(byAtt.front > 0 && byDef.front < 0, 'a tactical strike moves the front toward the striker');
  ok(byAtt.defenderExhaustion > war.defenderExhaustion && byAtt.attackerExhaustion === war.attackerExhaustion, 'and tires its victim, not its user');
  ok(strikeWar(war, 'STRATEGIC', 'attacker').defenderExhaustion > byAtt.defenderExhaustion, 'a city tires a country more than a front');
  ok(strikeWar({ ...war, front: 95 }, 'TACTICAL', 'attacker').front === 100, 'the front stays on its scale');

  // World trade: GDD 17's 20–40%, deepening and never past the top, back in
  // the recovery years.
  const t1 = deepenTradeDrop(null, 'TACTICAL', 0);
  ok(Math.abs(tradeDropAt(t1, 0) - FIRST_USE.tradeDrop.TACTICAL) < 1e-9, 'a tactical strike takes the bottom of the range');
  const t2 = deepenTradeDrop(t1, 'STRATEGIC', 0);
  ok(Math.abs(tradeDropAt(deepenTradeDrop(t2, 'STRATEGIC', 0), 0) - FIRST_USE.tradeDropMax) < 1e-9, 'repeated strikes stop at the top');
  ok(tradeDropAt(t2, FIRST_USE.tradeRecoveryYears * H) === 0, 'and world trade comes back');
  ok(tradeDropAt(t2, H) > 0 && tradeDropAt(t2, H) < t2.depth, 'gradually');

  // Fallout fades over decades, not months, and never goes negative.
  const ash = { kind: 'STRATEGIC' as const, at: 0, by: 'A', killed: 1 };
  ok(falloutUnrest(ash, 0) === FIRST_USE.falloutUnrest.STRATEGIC, 'fallout is felt at once');
  ok(falloutUnrest(ash, 10 * H) > falloutUnrest(ash, 20 * H) && falloutUnrest(ash, 20 * H) > 0, 'and for decades');
  ok(falloutUnrest(ash, 100 * H) === 0, 'and then it is gone');

  // THE WAY BACK: a motive holds until its reason goes, and an umbrella ends
  // any of them.
  const view = (o: Partial<MotiveView>): MotiveView => ({
    underUmbrella: false, stillHolds: () => true, armed: () => true, atWar: () => false, ...o,
  });
  const defeat: Motive = { kind: 'DEFEAT', other: 'B' };
  const rival: Motive = { kind: 'RIVAL', other: 'B' };
  ok(motiveGone('A', defeat, view({})) === null && motiveGone('A', rival, view({})) === null, 'a motive holds while its reason does');
  ok(motiveGone('A', defeat, view({ underUmbrella: true })) === 'UMBRELLA', 'an umbrella ends it');
  ok(motiveGone('A', defeat, view({ stillHolds: () => false })) === 'DEFEAT', 'so does the land coming back');
  ok(motiveGone('A', rival, view({ armed: () => false })) === 'RIVAL', 'and a rival standing down');
  ok(motiveGone('A', rival, view({ armed: () => false, atWar: () => true })) === null, 'but not while the two are at war');
  return true;
}
