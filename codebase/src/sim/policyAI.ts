/**
 * ============================================================================
 *  AETHERION — AI POLICY  (the same dials, set by the same rules)
 * ============================================================================
 *  An AI government moves a dial for the reasons a player would, and no AI
 *  power gets a lever the player has not. The review runs on the regime pass;
 *  it makes at most `maxMoves` single-step changes and each carries a plain
 *  reason, so the wire can say WHY a government rationed bread.
 *
 *  Deterministic — no rolls. The same country in the same state sets the same
 *  dials, and a replayed campaign reproduces every one of them.
 */
import { POPS } from '@/config/pops';
import { POLICY_IDS, type PolicyId, type PolicyLevels } from '@/config/policy';
import { REGIME } from '@/config/regime';
import type { PopState } from '@/sim/pops';
import { popOf } from '@/sim/pops';
import { clampLevel } from '@/sim/policy';

export interface PolicyContext {
  family: 'ELECTORAL' | 'HYBRID' | 'CLOSED';
  levels: Readonly<PolicyLevels>;
  pops: readonly PopState[];
  fiscalCrisis: boolean;
  /** What the state spends past its income in a year, as a share of the economy (less than nothing: a surplus). */
  gap?: number;
  atWar: boolean;
  /** Positive is winning. */
  front: number;
  foodShock: number;
  goodsShock: number;
  coupPressure: number;
  /** Years to the next vote, or null if there is none. */
  yearsToVote: number | null;
  /** Points above the line at the next vote (negative: losing). */
  margin: number;
}

export interface PolicyMove {
  dial: PolicyId;
  delta: 1 | -1;
  /** One plain sentence. */
  why: string;
}

const MAX_MOVES = 2;
/** Past `most` of the economy a government saves; it gives nothing new away with a gap over `room`. One step of welfare is about 5% of the economy, one of tax 3.5%. */
const GAP = { most: 0.06, room: 0.015 };

export function reviewPolicy(c: PolicyContext): PolicyMove[] {
  const moves: PolicyMove[] = [];
  const touched = new Set<PolicyId>();
  const can = (dial: PolicyId, delta: 1 | -1) =>
    !touched.has(dial) && clampLevel(dial, c.levels[dial] + delta) !== c.levels[dial];
  const push = (dial: PolicyId, delta: 1 | -1, why: string) => {
    if (moves.length >= MAX_MOVES || !can(dial, delta)) return false;
    touched.add(dial);
    moves.push({ dial, delta, why });
    return true;
  };
  const m = (cls: Parameters<typeof popOf>[1]) => popOf(c.pops as PopState[], cls).militancy;
  const L = POPS.ladder;

  // 1. The bills. A government that cannot pay taxes harder and spends less; one that lives far beyond its means takes back what it gave first.
  const gap = c.gap ?? 0, tight = gap > GAP.most, room = !c.fiscalCrisis && gap <= GAP.room;
  if (c.fiscalCrisis) {
    if (!push('TAX', 1, 'The treasury is empty.')) push('SUBSIDIES', -1, 'The treasury is empty.');
  } else if (tight) {
    const why = 'The state spends far more than it takes in.';
    if (!(c.levels.SUBSIDIES > 0 && push('SUBSIDIES', -1, why)) && !push('TAX', 1, why)) push('SUBSIDIES', -1, why);
  }

  // 2. Supply. Ration what is short, and stop when it is not.
  const shock = Math.max(c.foodShock, c.goodsShock);
  if (shock > 0.15) push('RATIONING', 1, 'Food and fuel are running short.');
  else if (shock < 0.03 && c.levels.RATIONING > 0) push('RATIONING', -1, 'Supplies have recovered.');

  // 3. The barracks. A government the army is turning on leans on the apparatus.
  if (c.coupPressure >= REGIME.coup.plotThreshold * 0.5 || m('OFFICERS') >= L.strike) {
    if (c.family !== 'ELECTORAL') push('LIBERTIES', -1, 'The officers are restless.');
    else push('CONSCRIPTION', -1, 'The officers are restless.');
  }

  // 4. War. Losing wars raise armies; peace sends them home.
  if (c.atWar && c.front < 0) push('CONSCRIPTION', 1, 'The war is going badly.');
  else if (!c.atWar && c.levels.CONSCRIPTION > 0) push('CONSCRIPTION', -1, 'The war is over.');

  // 5. The street. Hungry labourers and farmers get relief if it can be paid for.
  if (room && Math.max(m('LABOURERS'), m('FARMERS')) >= L.protest) {
    push('SUBSIDIES', 1, 'The workers are in the streets.');
  }
  if (c.family === 'ELECTORAL' && m('INTELLIGENTSIA') >= L.protest) push('LIBERTIES', 1, 'The universities are in revolt.');

  // 6. The ballot. A government about to lose buys the voters it can.
  if (c.yearsToVote != null && c.yearsToVote <= 1.5 && c.margin < 6 && room) {
    if (!push('SUBSIDIES', 1, 'An election is coming and it is not safe.')) push('TAX', -1, 'An election is coming and it is not safe.');
  }

  // 7. Nothing wrong: drift back toward the customary stance, one dial a review.
  const restless = c.pops.some((p) => p.militancy >= L.protest);
  if (moves.length === 0 && !c.fiscalCrisis && !tight && !restless) {
    for (const id of POLICY_IDS) {
      const v = c.levels[id];
      // Repression is a closed regime's structure, not its emergency.
      if (id === 'LIBERTIES' && c.family !== 'ELECTORAL') continue;
      // a tax cut, or welfare put back, waits for the money
      if (!room && ((id === 'TAX' && v > 0) || (id === 'SUBSIDIES' && v < 0))) continue;
      if (v !== 0 && push(id, v > 0 ? -1 : 1, 'The emergency has passed.')) break;
    }
  }
  return moves;
}

/* -- self-check --------------------------------------------------------------- */

export function policyAISelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`policy AI self-check failed: ${what}`);
  };
  const zero = { LABOURERS: 0, FARMERS: 0, CAPITALISTS: 0, BUREAUCRATS: 0, OFFICERS: 0, INTELLIGENTSIA: 0, OLIGARCHS: 0, CLERGY: 0 };
  const pops = (over: Partial<typeof zero> = {}): PopState[] =>
    (Object.keys(zero) as (keyof typeof zero)[]).map((cls) => ({
      cls,
      share: 0.125,
      esol: 50,
      asol: 50,
      militancy: over[cls] ?? zero[cls],
    }));
  const base = (): PolicyContext => ({
    family: 'ELECTORAL',
    levels: { TAX: 0, SUBSIDIES: 0, RATIONING: 0, CONSCRIPTION: 0, LIBERTIES: 0 },
    pops: pops(),
    fiscalCrisis: false,
    atWar: false,
    front: 0,
    foodShock: 0,
    goodsShock: 0,
    coupPressure: 0,
    yearsToVote: null,
    margin: 20,
  });

  ok(reviewPolicy(base()).length === 0, 'a calm country leaves its dials alone');
  ok(reviewPolicy({ ...base(), fiscalCrisis: true })[0]?.dial === 'TAX', 'an empty treasury raises taxes');
  ok(reviewPolicy({ ...base(), foodShock: 0.4 })[0]?.dial === 'RATIONING', 'a food shock brings rationing');
  const rationed = { ...base().levels, RATIONING: 2 };
  ok(reviewPolicy({ ...base(), levels: rationed })[0]?.delta === -1, 'and a recovered supply ends it');
  ok(
    reviewPolicy({ ...base(), atWar: true, front: -30 }).some((m) => m.dial === 'CONSCRIPTION' && m.delta === 1),
    'a lost war raises an army',
  );
  ok(
    reviewPolicy({ ...base(), pops: pops({ LABOURERS: 70 }) }).some((m) => m.dial === 'SUBSIDIES' && m.delta === 1),
    'angry labourers are bought off',
  );
  ok(
    reviewPolicy({ ...base(), family: 'CLOSED', coupPressure: 0.2 }).some((m) => m.dial === 'LIBERTIES' && m.delta === -1),
    'a junta under threat tightens',
  );
  ok(
    reviewPolicy({ ...base(), yearsToVote: 1, margin: 1 }).some((m) => m.dial === 'SUBSIDIES'),
    'a government about to lose its vote spends',
  );
  ok(reviewPolicy({ ...base(), fiscalCrisis: true, foodShock: 0.4, atWar: true, front: -5 }).length <= MAX_MOVES, 'it never lurches');
  let lv = { ...base().levels, TAX: -2 };
  ok(reviewPolicy({ ...base(), levels: lv }).length === 1, 'and a country at ease drifts back one dial at a time');
  lv = { ...base().levels, SUBSIDIES: 2 };
  ok(reviewPolicy({ ...base(), levels: lv, pops: pops({ LABOURERS: 90 }) }).length === 0, 'a dial at its limit is not pushed past it, nor eased while the street is angry');
  return true;
}
