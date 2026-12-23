/**
 * ============================================================================
 *  AETHERION — ELECTIONS AND REGIME CHANGE  (GDD Ch.13 + Ch.21, pure)
 * ============================================================================
 *  `sim/regime` decides WHETHER a government survives its vote. This file says
 *  what the vote LOOKED like and what the winners do next:
 *
 *    voteAllocation   Phase 3's "Interest Group Clout vote allocation": every
 *                     class casts support in proportion to how content it is,
 *                     weighted by how much this constitution counts it.
 *    forecast         the same arithmetic the real election runs, shown ahead
 *                     of time so a player can govern against a defeat.
 *    platformShift    GDD 13.2: "election loss shifts all policy sliders". The
 *                     new government runs on the grievances that put it in
 *                     office; a junta writes its own.
 */
import { POPS, POP_CLASSES, type PopClass } from '@/config/pops';
import { POLICY, REMEDY, NEUTRAL_POLICY, DIALS, POLICY_IDS, type PolicyId, type PolicyLevels } from '@/config/policy';
import type { PopState } from '@/sim/pops';
import { cloutMilitancy } from '@/sim/pops';
import { clampLevel } from '@/sim/policy';
import { electionResult, legitimacyOf, structuralLegitimacy, type RegimeFacts } from '@/sim/regime';
import { REGIME } from '@/config/regime';

export type Family = 'ELECTORAL' | 'HYBRID' | 'CLOSED';

export interface BlocVote {
  cls: PopClass;
  /** Share of the political weight this constitution gives the class, 0..1. */
  weight: number;
  /** How much of the class backs the government, 0..100. */
  support: number;
}

/** Who carries the vote, and how they lean. Sorted heaviest first. */
export function voteAllocation(pops: readonly PopState[], family: Family): BlocVote[] {
  const w = POPS.clout[family];
  let total = 0;
  for (const p of pops) total += w[p.cls] * p.share;
  if (total <= 0) return [];
  return pops
    .map((p) => ({ cls: p.cls, weight: (w[p.cls] * p.share) / total, support: 100 - p.militancy }))
    .sort((a, b) => b.weight - a.weight);
}

/** The incumbent's share of the weighted vote, 0..100. */
export const voteShare = (rows: readonly BlocVote[]) => rows.reduce((n, r) => n + r.weight * r.support, 0);

export interface ElectionForecast {
  /** Does this government face voters at all? */
  votes: boolean;
  held: boolean;
  /** Points above (below) the line. */
  margin: number;
  rigged: boolean;
  /** Incumbent's weighted vote share, 0..100. */
  share: number;
  blocs: BlocVote[];
  /** The class most set against the government among those who count. */
  hardest: PopClass | null;
}

export function forecast(f: RegimeFacts, pops: readonly PopState[], family: Family): ElectionForecast {
  const blocs = voteAllocation(pops, family);
  const res = electionResult(f, cloutMilitancy(pops, family));
  let hardest: PopClass | null = null;
  let worst = -1;
  for (const b of blocs) {
    const bite = b.weight * (100 - b.support);
    if (bite > worst) {
      worst = bite;
      hardest = b.cls;
    }
  }
  return {
    votes: family !== 'CLOSED',
    held: res.held,
    margin: res.margin,
    rigged: res.rigged,
    share: voteShare(blocs),
    blocs,
    hardest,
  };
}

/** The bar a government is judged against, for the panel. */
export const electionBar = (government: string, dev: number) =>
  structuralLegitimacy(government, dev) - REGIME.election.slack;

/* -- the winners' platform --------------------------------------------------- */

export interface PlatformStep {
  dial: PolicyId;
  from: number;
  to: number;
  /** The class whose grievance it answers; null for a junta's own stance. */
  because: PopClass | null;
}

/** What a new government does to the dials on taking office.
 *
 *  By ELECTION the opposition wins on the classes' anger: every class that is
 *  furious beyond the mean (weighted by clout) gets its remedy a step. By COUP
 *  the officers install their own stance. Deterministic, and bounded by each
 *  dial's range. */
export function platformShift(
  came: 'election' | 'struggle' | 'coup' | 'consolidation',
  pops: readonly PopState[],
  family: Family,
  current: Readonly<PolicyLevels>,
): { levels: PolicyLevels; steps: PlatformStep[] } {
  const next: PolicyLevels = { ...NEUTRAL_POLICY, ...current };
  const steps: PlatformStep[] = [];
  const set = (dial: PolicyId, to: number, because: PopClass | null) => {
    const v = clampLevel(dial, to);
    if (v === next[dial]) return;
    steps.push({ dial, from: next[dial], to: v, because });
    next[dial] = v;
  };

  if (came === 'coup') {
    for (const id of POLICY_IDS) {
      const stance = POLICY.juntaStance[id];
      if (stance != null) set(id, stance, null);
    }
    return { levels: next, steps };
  }
  if (came === 'consolidation') return { levels: next, steps };

  const w = POPS.clout[family];
  const mean = pops.reduce((n, p) => n + p.militancy, 0) / Math.max(1, pops.length);
  // The loudest first, so a tie on a shared dial goes to the heavier class.
  const angry = [...pops]
    .filter((p) => p.militancy - mean >= POLICY.platformAnger)
    .sort((a, b) => w[b.cls] * b.militancy - w[a.cls] * a.militancy);
  const touched = new Set<PolicyId>();
  for (const p of angry) {
    const r = REMEDY[p.cls];
    if (!r) continue;
    const [dial, dir] = r;
    if (touched.has(dial)) continue;
    touched.add(dial);
    set(dial, next[dial] + dir * POLICY.maxStep, p.cls);
  }
  // A government that wins on nobody's anger moves its dials back toward the
  // customary stance instead: a fresh start, not a free pass.
  if (angry.length === 0) {
    for (const id of POLICY_IDS) if (next[id] !== 0) set(id, next[id] + (next[id] > 0 ? -1 : 1), null);
  }
  return { levels: next, steps };
}

/* -- self-check --------------------------------------------------------------- */

export function electionSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`election self-check failed: ${what}`);
  };

  const mk = (militancy: Partial<Record<PopClass, number>>): PopState[] =>
    POP_CLASSES.map((cls) => ({ cls, share: 1 / POP_CLASSES.length, esol: 50, asol: 50, militancy: militancy[cls] ?? 10 }));

  // Vote allocation.
  const calm = voteAllocation(mk({}), 'ELECTORAL');
  ok(Math.abs(calm.reduce((n, r) => n + r.weight, 0) - 1) < 1e-9, 'the weights add up to the whole electorate');
  ok(voteShare(calm) > 85, 'a contented country votes for its government');
  const angry = voteAllocation(mk({ LABOURERS: 90, FARMERS: 90 }), 'ELECTORAL');
  ok(voteShare(angry) < voteShare(calm) - 5, 'angry labourers and farmers cost it the vote');
  ok(
    voteShare(voteAllocation(mk({ OFFICERS: 95 }), 'CLOSED')) < voteShare(voteAllocation(mk({ OFFICERS: 95 }), 'ELECTORAL')),
    'furious officers matter more under a junta than at the ballot box',
  );

  // Platform: an election swings the dials toward the class that was angriest.
  const hungry = platformShift('election', mk({ LABOURERS: 95 }), 'ELECTORAL', NEUTRAL_POLICY);
  ok(hungry.levels.SUBSIDIES === 1, 'angry labourers win a more generous government');
  ok(hungry.steps[0]?.because === 'LABOURERS', 'and the step says whose it was');
  const taxed = platformShift('election', mk({ CAPITALISTS: 95 }), 'ELECTORAL', { ...NEUTRAL_POLICY, TAX: 2 });
  ok(taxed.levels.TAX === 1, 'angry capitalists win a lighter hand');
  const coup = platformShift('coup', mk({}), 'CLOSED', NEUTRAL_POLICY);
  ok(coup.levels.LIBERTIES === -2 && coup.levels.CONSCRIPTION === 1, 'a junta writes its own, harder stance');
  const fresh = platformShift('election', mk({}), 'ELECTORAL', { ...NEUTRAL_POLICY, TAX: 2, LIBERTIES: -2 });
  ok(fresh.levels.TAX === 1 && fresh.levels.LIBERTIES === -1, 'with no mandate a government eases back to the customary stance');
  const same = platformShift('election', mk({ LABOURERS: 95 }), 'ELECTORAL', { ...NEUTRAL_POLICY, SUBSIDIES: 2 });
  ok(same.levels.SUBSIDIES === 2, 'a dial already at its limit stays there');
  ok(
    platformShift('consolidation', mk({}), 'CLOSED', { ...NEUTRAL_POLICY, TAX: 1 }).levels.TAX === 1,
    'a junta turning civilian keeps its dials',
  );
  void DIALS;

  // Forecast agrees with the real election.
  const facts: RegimeFacts = {
    government: 'Federal Republic',
    dev: 0.8,
    growth: 0.02,
    atWar: false,
    warWeariness: 0,
    front: 0,
    provincesLost: 0,
    insurgencies: 0,
    sanctioners: 0,
    fiscalCrisis: false,
    yearsInPower: 2,
    boughtLoyalty: 0,
  };
  const fc = forecast(facts, mk({}), 'ELECTORAL');
  ok(fc.votes && fc.held && fc.margin > 0, 'a prosperous republic is forecast to be returned');
  ok(fc.hardest != null, 'and the forecast names its hardest class');
  const lost = forecast({ ...facts, growth: -0.06, insurgencies: 4, yearsInPower: 9 }, mk({ LABOURERS: 80 }), 'ELECTORAL');
  ok(!lost.held && lost.margin < fc.margin, 'a failing one is forecast to lose');
  ok(!forecast(facts, mk({}), 'CLOSED').votes, 'a closed regime does not face a vote');
  ok(legitimacyOf(facts) > 0, 'legitimacy is readable');
  return true;
}
