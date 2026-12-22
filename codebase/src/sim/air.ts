/**
 * ============================================================================
 *  AETHERION — A DAY OVER THE TARGET  (WAR_MODEL slice 5; pure)
 * ============================================================================
 *  One strike, resolved as config/air's sequence: escorts against the
 *  defending fighters, the interceptors that are not tied up against the
 *  strike aircraft, every SAM in range against what is left, and what gets
 *  through against the target. Each stage is the same Lanchester step as the
 *  land battle: loss = dailyLoss × enemy fire / own strength.
 */
import { AIR, AIR_ROLE } from '@/config/air';
import type { UnitType } from '@/config/units';

export interface Flyer {
  id: string;
  type: UnitType;
  /** Worth now: share of national air power × strength × effectiveness. */
  power: number;
  /** Multiplier on its fire (skill, supply, luck), 1 when absent. */
  fire?: number;
  /** Share of the air defence's fire that finds it (stealth, low flying), 1 when absent. */
  exposure?: number;
}

export interface StrikeSide {
  strikers: readonly Flyer[];
  escorts: readonly Flyer[];
  aew: boolean;
}
export interface DefenceSide {
  patrol: readonly Flyer[];
  scramble: readonly Flyer[];
  sams: readonly Flyer[];
  aew: boolean;
  /** What is left of the scrambled fighters when the strike was not seen coming, 1 when absent. */
  ready?: number;
}

export interface StrikeOutcome {
  /** Share of strength each squadron / battery loses, by id. */
  losses: Map<string, number>;
  /** Share of strength the target loses. */
  targetLoss: number;
  /** Fire that reached the target. */
  delivered: number;
  /** Strength (in squadron-equivalents) each side's aircraft shot down, by
   *  shooter id — for the records. */
  downedBy: Map<string, number>;
}

const sum = (xs: readonly Flyer[], f: (x: Flyer) => number) => xs.reduce((n, x) => n + f(x), 0);
const aa = (x: Flyer) => x.power * (AIR_ROLE[x.type]?.airToAir ?? 0) * (x.fire ?? 1);

export function resolveStrike(pkg: StrikeSide, def: DefenceSide, targetPower: number): StrikeOutcome {
  const losses = new Map<string, number>();
  const downedBy = new Map<string, number>();
  const L = AIR.dailyLoss;
  const pkgBonus = 1 + (pkg.aew ? AIR.aewBonus : 0);
  const defBonus = 1 + (def.aew ? AIR.aewBonus : 0);

  /* -- 1–2. the fight for the air -------------------------------------------- */
  const interceptors = [...def.patrol, ...def.scramble];
  const intFire = (sum(def.patrol, aa) + sum(def.scramble, aa) * AIR.scrambleEffect * (def.ready ?? 1)) * defBonus;
  const escFire = sum(pkg.escorts, aa) * pkgBonus;
  const strikeAA = sum(pkg.strikers, aa) * pkgBonus;
  // Escorts tie up the interceptors in proportion to their own weight;
  // whatever is not tied up reaches the strike aircraft.
  const tied = intFire > 0 ? Math.min(1, escFire / intFire) : 0;
  const pEsc = sum(pkg.escorts, (x) => x.power);
  const pStr = sum(pkg.strikers, (x) => x.power);
  const pInt = sum(interceptors, (x) => x.power);
  const escLoss = pEsc > 0 ? Math.min(1, (L * intFire * tied) / pEsc) : 0;
  const strLossAir = pStr > 0 ? Math.min(1, (L * intFire * (1 - tied)) / pStr) : 0;
  const intLoss = pInt > 0 ? Math.min(1, (L * (escFire + strikeAA)) / pInt) : 0;
  for (const x of pkg.escorts) losses.set(x.id, escLoss);
  for (const x of interceptors) losses.set(x.id, intLoss);

  // Who shot whom down, in squadron-equivalents: interceptors share the
  // package's losses by their fire; escorts and strikers share the
  // interceptors'.
  const packageDown = escLoss * pEsc + strLossAir * pStr;
  const intDown = intLoss * pInt;
  const share = (shooters: readonly Flyer[], total: number, fire: (x: Flyer) => number) => {
    const f = sum(shooters, fire);
    if (f <= 0 || total <= 0) return;
    for (const x of shooters) downedBy.set(x.id, (downedBy.get(x.id) ?? 0) + (total * fire(x)) / f);
  };
  share(interceptors, packageDown, aa);
  share([...pkg.escorts, ...pkg.strikers], intDown, aa);

  /* -- 3. the SAM belt -------------------------------------------------------- */
  const samFire = sum(def.sams, (x) => x.power * (x.fire ?? 1));
  const flying = [...pkg.escorts, ...pkg.strikers];
  const left = (x: Flyer) => x.power * (1 - (pkg.escorts.includes(x) ? escLoss : strLossAir));
  const pLeft = sum(flying, left);
  const samLoss = pLeft > 0 ? Math.min(1, (L * samFire) / pLeft) : 0;
  const found = (x: Flyer) => samLoss * (x.exposure ?? 1);
  for (const x of pkg.strikers) losses.set(x.id, 1 - (1 - strLossAir) * (1 - found(x)));
  for (const x of pkg.escorts) losses.set(x.id, 1 - (1 - escLoss) * (1 - found(x)));
  share(def.sams, sum(flying, (x) => found(x) * left(x)), (x) => x.power * (x.fire ?? 1));

  /* -- 4. over the target ----------------------------------------------------- */
  const delivered = pkg.strikers.reduce((n, x) => n + x.power * (AIR_ROLE[x.type]?.airToGround ?? 0) * (1 - losses.get(x.id)!), 0);
  const targetLoss = targetPower > 0 ? Math.min(1, (L * delivered) / targetPower) : 0;
  return { losses, targetLoss, delivered, downedBy };
}

/* -- self-check ------------------------------------------------------------------ */

export function airSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => {
    if (!c) throw new Error(`air self-check failed: ${w}`);
  };
  const f = (id: string, type: UnitType, power = 1): Flyer => ({ id, type, power });
  const none: DefenceSide = { patrol: [], scramble: [], sams: [], aew: false };
  const free = resolveStrike({ strikers: [f('s', 'STRIKE')], escorts: [], aew: false }, none, 1);
  ok(free.losses.get('s') === 0 && free.targetLoss > 0, 'an undefended target is hit for nothing');
  const bare = resolveStrike({ strikers: [f('s', 'STRIKE')], escorts: [], aew: false }, { ...none, patrol: [f('i', 'FIGHTER')] }, 1);
  const escorted = resolveStrike({ strikers: [f('s', 'STRIKE')], escorts: [f('e', 'FIGHTER')], aew: false }, { ...none, patrol: [f('i', 'FIGHTER')] }, 1);
  ok(bare.losses.get('s')! > escorted.losses.get('s')!, 'an escort saves the strike aircraft');
  ok(escorted.targetLoss > bare.targetLoss, 'and more of the strike gets through');
  const scrambled = resolveStrike({ strikers: [f('s', 'STRIKE')], escorts: [], aew: false }, { ...none, scramble: [f('i', 'FIGHTER')] }, 1);
  ok(scrambled.losses.get('s')! < bare.losses.get('s')!, 'fighters scrambled from the ground arrive late');
  const sam = resolveStrike({ strikers: [f('s', 'BOMBER')], escorts: [], aew: false }, { ...none, sams: [f('p', 'SAM_LONG')] }, 1);
  ok(sam.losses.get('s')! > 0 && (sam.downedBy.get('p') ?? 0) > 0, 'a SAM belt takes its toll, and the battery gets the credit');
  const blind = resolveStrike({ strikers: [f('s', 'STRIKE')], escorts: [], aew: false }, { ...none, patrol: [f('i', 'FIGHTER')] }, 1);
  const seen = resolveStrike({ strikers: [f('s', 'STRIKE')], escorts: [], aew: false }, { ...none, patrol: [f('i', 'FIGHTER')], aew: true }, 1);
  ok(seen.losses.get('s')! > blind.losses.get('s')!, 'an AEW aircraft makes the defending fighters deadlier');
  const fighterStrike = resolveStrike({ strikers: [f('x', 'FIGHTER')], escorts: [], aew: false }, none, 1);
  ok(fighterStrike.targetLoss < free.targetLoss, 'and a fighter is a poor bomber');
  return true;
}
