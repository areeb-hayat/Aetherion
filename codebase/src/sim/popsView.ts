/**
 * ============================================================================
 *  AETHERION — POP FACTS  (what `sim/pops` is told about a nation)
 * ============================================================================
 *  `sim/pops` is pure and takes a struct. This builds it, memoised per nation
 *  per game-DAY, because three separate systems ask for the same eight classes
 *  on the same day: province unrest, the coup model, and the revenue a strike
 *  is costing.
 *
 *  Everything here is already computed somewhere else. The classes are a new
 *  READING of the world, not new bookkeeping about it.
 */
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { POLITICS } from '@/config/autonomy';
import { nationLedger } from '@/sim/nationLedger';
import { governmentFor } from '@/sim/economy';
import { familyOf, officerPurgeOf, isAustere } from '@/sim/regime';
import { popsOf, type PopFacts, type PopState } from '@/sim/pops';
import { liveFoodShock, liveGoodsShock } from '@/sim/trade';
import { covertEffectsOf } from '@/sim/covert';
import { policyEffects } from '@/sim/policy';
import { homePolitics } from '@/sim/homeChannel';
import { unmetOf } from '@/sim/stockChannel';
import { POPS } from '@/config/pops';
import { felt, prideOf } from '@/sim/moods';

/** The pressures a nation's classes are living under. */
export function popFactsFor(id: string, gameHours: number): PopFacts {
  const d = useDiplomacyStore.getState();
  const { atWar, weariness } = d.warStanding(id);

  // The front oriented toward THIS nation, as `sim/peace` and `sim/regime`
  // both read it: positive is winning.
  let front = 0;
  for (const war of Object.values(d.wars)) {
    if (war.attacker === id || war.attackerAllies.includes(id)) front = war.front;
    else if (war.defender === id || war.defenderAllies.includes(id)) front = -war.front;
    else continue;
    break;
  }

  const ledger = nationLedger(id);
  const government = governmentFor(id);
  void gameHours;

  return {
    dev: ledger?.development ?? 0.3,
    taxShare: ledger && ledger.gdp > 0 ? ledger.revenue.total / ledger.gdp : 0.16,
    government,
    family: familyOf(government),
    governanceGrievance: POLITICS.unrest.govUnrest[government] ?? 0,
    // GDD 11.1's import shock, as Ch.11 measures it: what somebody stopped.
    // hunger is what the stores could not give; an import that stops while they last only makes bread dearer
    foodShock: Math.max(unmetOf(id, 'FOOD'), POPS.dearBread * liveFoodShock(id)),
    goodsShock: liveGoodsShock(id),
    austerity: isAustere(id),
    atWar,
    warWeariness: weariness,
    front,
    purge: officerPurgeOf(id),
    agitation: covertEffectsOf(id).agitation,
    pride: prideOf(id),
    policy: policyEffects(id, familyOf(government)),
    mood: (cls) => homePolitics().mood(id, cls),
  };
}

/** The eight classes of `id` today.
 *
 *  Memoised per game-DAY, not per revision: this is asked once per province by
 *  the unrest scan — over a thousand times on a busy day — and the classes of a
 *  nation do not turn between two provinces of the same pass. The same reason
 *  `politicsStore` memoises its ledger and war lookups, and the same cadence. */
let day = -1;
const cache = new Map<string, PopState[]>();

/** What the classes should feel by the state of things, before they get used to it. */
export const rawPopsFor = (id: string, gameHours: number): PopState[] => popsOf(popFactsFor(id, gameHours));
export function popsFor(id: string, gameHours: number): PopState[] {
  const today = Math.floor(gameHours / 24);
  if (today !== day) {
    day = today;
    cache.clear();
  }
  let pops = cache.get(id);
  if (!pops) {
    pops = rawPopsFor(id, gameHours).map((p) => ({ ...p, militancy: felt('anger', `${id}:${p.cls}`, p.militancy) }));
    cache.set(id, pops);
  }
  return pops;
}

/** Drop the memo — a fresh campaign, or a check that moves the world under a
 *  day that would not otherwise turn. */
export function resetPops() {
  day = -1;
  cache.clear();
}
