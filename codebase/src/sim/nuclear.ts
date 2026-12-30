/**
 * ============================================================================
 *  AETHERION — THE NUCLEAR LIFECYCLE  (GDD Ch.17; pure math, state in nuclearStore)
 * ============================================================================
 *  A programme advances through `config/nuclear`'s five stages; who KNOWS how
 *  far it has got is computed, never stored — `knownStage` reads each stage's
 *  start and its signature off the same evidence clock covert operations use.
 */
import { DOCTRINE, FIRST_USE, JUDGED, NUCLEAR, STAGES, type NuclearStage, type StrikeKind } from '@/config/nuclear';
import { TERRITORY } from '@/config/territory';
import { coverage, sharersOf, type Ties } from '@/sim/intelligence';
import type { Discipline } from '@/config/intelligence';
import { pactPartnersOf } from '@/sim/diplomacy';
import { forcesOf } from '@/sim/military';
import { advanceWar, outcomeOf } from '@/sim/war';
import type { War, Side } from '@/sim/war';
import { falloutUnrest, seenNuclear, tradeDropAt, deepenTradeDrop } from '@/sim/nuclearChannel';

export interface Programme {
  nation: string;
  /** 1–3: working on it. 4: the first is ready. 5: a deterrent. */
  stage: NuclearStage;
  /** gameHours each stage began — the start of its signature. */
  began: Partial<Record<NuclearStage, number>>;
  /** Paused by its own government. Its signature stays where it was. */
  halted?: boolean;
  /** Ready, and never tested: only spies find it out (owner, 2026-12-27). The player's alone; the others test at once. */
  /** We told the world ourselves. */
  open?: true;
  secret?: boolean;
  /** A superpower has already put an ultimatum over it (sim/dialogue). */
  ultimatum?: boolean;
}

const DAY = 24;

export function newProgramme(nation: string, now: number): Programme {
  return { nation, stage: 1, began: { 1: now } };
}

/** It has come to `stage` (never back). Says which stages it entered on the way. */
export function reachStage(p: Programme, stage: number, now: number): { next: Programme; entered: NuclearStage[] } {
  if (stage <= p.stage || p.halted) return { next: p, entered: [] };
  const next: Programme = { ...p, stage: stage as NuclearStage, began: { ...p.began } }, entered: NuclearStage[] = [];
  for (let s = p.stage + 1; s <= stage; s++) { next.began[s as NuclearStage] = now; entered.push(s as NuclearStage); }
  if (p.stage < 4 && stage >= 4) next.secret = true; // untested: only spies find it out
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
  warheadsNow,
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

/** Who answers `by`'s strike on `victim` in kind: the victim, if it has the
 *  warheads; if not, the strongest nuclear power whose umbrella covers it —
 *  and not one that is also `by`'s ally, which is not going to fire on it for
 *  them. Null if nobody can. The MAD brake reads the same answer before a
 *  state fires, so an umbrella deters whether or not its holder has joined the
 *  war yet: that is what an umbrella is. */
export function answererFor(by: string, victim: string, ties: Ties, asSeen = false): string | null {
  // before it fires, a government counts only what it knows of
  const counts = (id: string) => !asSeen || seenNuclear.share(by, id) > 0;
  if (forcesOf(victim).warheads > 0 && counts(victim)) return victim;
  const friends = new Set(sharersOf(by, ties));
  let best: string | null = null;
  let bestDeterrence = 0;
  for (const id of sharersOf(victim, ties)) {
    if (id === by || friends.has(id)) continue;
    const f = forcesOf(id);
    if (f.warheads > 0 && counts(id) && f.deterrence > bestDeterrence) {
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

/** How bad a blow is, 0 to 1 (docs/SPEC_DOMINATION.md 6A.4). */
export const howBad = (kind: StrikeKind, x: { town: boolean; answer: boolean; lastStand: boolean }): number => Math.min(1, (JUDGED.kind[kind] + (x.town ? JUDGED.town : 0)) * (x.answer ? JUDGED.answer : 1) * (x.lastStand ? JUDGED.lastStand : 1));
/** How angry one government is about it: what was done, less what it thinks of whoever did it. weight: 0 to 1, the striker's in the world. */
export const angerOf = (bad: number, x: { regard: number; pact: boolean; tied: boolean; rival: boolean; weight: number }): number => (bad <= 0 ? 0 : Math.max(0, bad * 100 - x.regard * JUDGED.regard - (x.pact ? JUDGED.pact : 0) - x.weight * JUDGED.weight + (x.tied ? JUDGED.tied * Math.min(1, bad * 2) : 0) + (x.rival ? JUDGED.rival * Math.min(1, bad * 2) : 0)));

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

  // It moves by what the country does, never backwards, and says every stage it passed.
  const a = reachStage(newProgramme('X', 0), 3, 100);
  ok(a.next.stage === 3 && a.entered.join(',') === '2,3' && a.next.began[2] === 100, 'a stage is entered when it is reached');
  ok(reachStage(a.next, 1, 200).next === a.next, 'and never left');
  const hid = reachStage(a.next, 4, 0).next;
  ok(!!hid.secret, 'the first weapon is ready and untested');
  ok(knownStage('Y', hid, 0, 0, {} as Ties, () => 1) === 2 + 1 || knownStage('Y', hid, (NUCLEAR.secret.days + 101) * DAY, 0, {} as Ties, () => 1) === 4, 'and is found out by spies alone');
  ok(reachStage({ ...a.next, halted: true }, 5, 0).entered.length === 0, 'a halted programme stands still');
  // THE JUDGEMENT. A town is worse than an army, the first worse than an answer, and a well-liked great power gets away with more.
  const no = { town: false, answer: false, lastStand: false }, them = { regard: 0, pact: false, tied: false, rival: false, weight: 0 };
  ok(howBad('ATOMIC', { ...no, town: true }) > howBad('ATOMIC', no) && howBad('ATOMIC', { ...no, answer: true }) < howBad('TACTICAL', no), 'a town is worse than an army, an answer far milder');
  ok(angerOf(0.85, them) >= JUDGED.war && angerOf(0.35, { ...them, regard: 70, pact: true, weight: 1 }) < JUDGED.embargo, 'friends forgive what others go to war over');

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
  ok(strikeWar(war, 'HYDROGEN', 'attacker').defenderExhaustion > byAtt.defenderExhaustion, 'a city tires a country more than a front');
  ok(strikeWar({ ...war, front: 95 }, 'TACTICAL', 'attacker').front === 100, 'the front stays on its scale');

  // World trade: GDD 17's 20–40%, deepening and never past the top, back in
  // the recovery years.
  const t1 = deepenTradeDrop(null, 'TACTICAL', 0);
  ok(Math.abs(tradeDropAt(t1, 0) - FIRST_USE.tradeDrop.TACTICAL) < 1e-9, 'a tactical strike takes the bottom of the range');
  const t2 = deepenTradeDrop(t1, 'HYDROGEN', 0);
  ok(Math.abs(tradeDropAt(deepenTradeDrop(t2, 'HYDROGEN', 0), 0) - FIRST_USE.tradeDropMax) < 1e-9, 'repeated strikes stop at the top');
  ok(tradeDropAt(t2, FIRST_USE.tradeRecoveryYears * H) === 0, 'and world trade comes back');
  ok(tradeDropAt(t2, H) > 0 && tradeDropAt(t2, H) < t2.depth, 'gradually');

  // Fallout fades over decades, not months, and never goes negative.
  const ash = { kind: 'HYDROGEN' as const, at: 0, by: 'A', killed: 1 };
  ok(falloutUnrest(ash, 0) === FIRST_USE.falloutUnrest.HYDROGEN, 'fallout is felt at once');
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
