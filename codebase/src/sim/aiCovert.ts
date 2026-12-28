/**
 * ============================================================================
 *  AETHERION — THE AI's COVERT HAND  (GDD 19.1)
 * ============================================================================
 *  Who subverts whom. The player was the only spy on the map; every power with
 *  a foreign policy now runs operations too, decided the way it decides
 *  everything else — `sim/aiForeignPolicy`'s watchlist, once per think:
 *
 *    MOTIVE        only against a country in the HOSTILE band, and never a
 *                  bloc-mate. Covert action is what a state does to an enemy
 *                  it is not (yet) at war with, or is.
 *    OPPORTUNITY   each operation only where it can work: interference only
 *                  if the vote falls inside its run and the money would swing
 *                  it; arms only to rebels already in the field (it makes a
 *                  revolt stronger, it does not start one); a coup only if the
 *                  money would actually move the barracks. Disinformation is
 *                  the cheap default, worth half.
 *    RISK          a service will not launch what it expects to be caught
 *                  doing — but it can only judge the other side's counter-
 *                  intelligence as well as it can SEE them. A blind service
 *                  underestimates the risk and is caught; a good one is not.
 *                  Nothing is random: misjudgement is a function of coverage.
 *    TALKS         none against a government it is negotiating peace with.
 *    BUDGET        live operations may tie up at most
 *                  `COVERT_RULES.covertBudgetShare` of the service's budget.
 *
 *  Deterministic: the same world on the same day yields the same operation.
 */
import { AGENTS } from '@/config/agents';
import { agentNet } from '@/sim/agentChannel';
import { COVERT, COVERT_OPS, COVERT_RULES as R, type CovertOp } from '@/config/covert';
import { REGIME } from '@/config/regime';
import { blownWithinRun, isLive, reachFor, sightFor } from '@/sim/covert';
import { coverage, tiesFrom, type Ties } from '@/sim/intelligence';
import { stance, sharesAnyBloc, pairKey } from '@/sim/diplomacy';
import { coupPressure, electionResult, familyOf, holdsElections, type RegimeFacts } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { isSovereign, controls } from '@/sim/sovereignty';
import { cloutMilitancy } from '@/sim/pops';
import { popsFor } from '@/sim/popsView';
import { yearsElapsed } from '@/sim/growth';
import { watchlist } from '@/sim/aiForeignPolicy';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useCovertStore, rebelsIn } from '@/store/covertStore';
import { useSimStore } from '@/store/simStore';

export interface AiOperation {
  actor: string;
  target: string;
  kind: CovertOp;
  reach: number;
}

/** How much this operation would ACHIEVE against `them` right now, 0..1,
 *  before reach. Zero where it cannot work — see the header. `facts` is lazy:
 *  building a government's facts walks the wars and sanctions, and most
 *  candidates are rejected before anyone needs them. */
function fit(kind: CovertOp, them: string, reach: number, now: number, facts: () => RegimeFacts, atWar: () => boolean): number {
  switch (kind) {
    case 'DISINFORMATION':
      return 0.5;
    case 'THEFT':
      return 0;
    case 'SABOTAGE':
      // Blowing things up is for wars.
      return atWar() ? 1 : 0;
    case 'INSURGENCY':
      // Only rebels already in the field can be armed.
      return rebelsIn(them) > 0 ? 1 : 0;
    case 'ELECTION': {
      if (!holdsElections(governmentFor(them))) return 0;
      const next = useRegimeStore.getState().nextElection(them);
      if (next == null || next < now || next > now + COVERT.ELECTION.days * 24) return 0;
      const f = facts();
      const m = electionResult(f, cloutMilitancy(popsFor(them, now), familyOf(f.government))).margin;
      // Only a vote the money would actually turn.
      return m >= 0 && m < R.electionSwing * reach ? 1 : 0;
    }
    case 'COUP': {
      const f = facts();
      const funded = { ...f, subversion: (f.subversion ?? 0) + R.coupLoyalty * reach };
      return coupPressure(funded) >= REGIME.coup.plotThreshold ? 1 : 0;
    }
  }
}

/** What `actor` believes `them` would see of this operation: the truth, as
 *  well as `actor` can see `them`. A service that is blind to its target is
 *  blind to how well it is watched. */
export function estimatedSight(actor: string, them: string, kind: CovertOp, years: number, ties: Ties): number {
  const truth = sightFor(actor, them, kind, years, ties);
  return truth * coverage(actor, them, COVERT[kind].caughtBy, years, ties);
}

/** The one operation `actor` would start today, or null. */
export function chooseOperation(actor: string, day: number, player: string | null): AiOperation | null {
  if (!isSovereign(actor) || controls(actor).diplomacy !== 'full') return null;
  const now = useSimStore.getState().gameHours;
  const years = yearsElapsed(now);
  const d = useDiplomacyStore.getState();
  const ties = tiesFrom(d);
  const ops = useCovertStore.getState().ops;

  // What the service already has in the field.
  const mine = ops.filter((o) => o.actor === actor && isLive(o, now));
  const committed = mine.reduce((n, o) => n + COVERT[o.kind].costShare, 0);

  let best: AiOperation | null = null;
  let bestScore = 0;
  for (const them of watchlist(actor, day, player)) {
    // Cheapest tests first: the motive gate rejects almost every pair.
    if (them === actor || !isSovereign(them)) continue;
    if (stance(d.opinionOf(actor, them)).id !== 'HOSTILE') continue;
    if (sharesAnyBloc(actor, them)) continue;
    // Not while talking peace with them: a service that opens operations
    // against the government across the table is sabotaging its own talks.
    // Found by the peace check — Pakistan kept subverting India through years
    // of negotiation, and a settled peace ended colder than a frozen one.
    if (d.peace[pairKey(actor, them)]) continue;
    let facts: RegimeFacts | null = null;
    const deep = agentNet.level(actor, them);
    const lazyFacts = () => (facts ??= useRegimeStore.getState().factsFor(them, now));
    for (const kind of COVERT_OPS) {
      if (kind === 'THEFT') continue; // what an AI service steals, and from whom, is S11's
      if (deep !== null && deep < AGENTS.needs[kind]) continue; // it needs agents there, as ours do
      if (committed + COVERT[kind].costShare > R.covertBudgetShare) continue;
      if (mine.some((o) => o.target === them && o.kind === kind)) continue;
      const reach = reachFor(actor, them, kind, years, ties);
      // Fit is at most 1, so reach bounds the score before anything costly.
      if (reach <= bestScore) continue;
      const score = fit(kind, them, reach, now, lazyFacts, () => !!d.wars[pairKey(actor, them)]) * reach;
      if (score <= bestScore) continue;
      if (blownWithinRun(kind, estimatedSight(actor, them, kind, years, ties))) continue;
      best = { actor, target: them, kind, reach };
      bestScore = score;
    }
  }
  return best;
}
