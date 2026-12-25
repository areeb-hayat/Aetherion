/**
 * ============================================================================
 *  AETHERION — DIPLOMATIC DIALOGUE  (GDD Ch.06)
 * ============================================================================
 *  The answering half of diplomacy. Everything here takes an offer and the
 *  world, and says what the answer is — deterministically, because a replayed
 *  campaign has to reproduce exactly and because a player has to be able to
 *  learn what will work. There are no dice in this file.
 *
 *  Two questions, and they are genuinely different:
 *
 *    WOULD THEY SIGN?      `treatyVerdict` — an offer of an alliance, a trade
 *                          agreement or a non-aggression pact. Scored on
 *                          opinion, shared blocs, shared enemies and whether
 *                          the offerer is dragging a war behind it.
 *
 *    WOULD THEY COMPLY?    `compliance` — GDD 6.2's ultimatum engine, with its
 *                          published weights: power, dependency, coalition,
 *                          cost, pride. Above 0.55 they comply (the GDD's 0.70 was unreachable; config/dialogue), below 0.40
 *                          they defy, and in between they ask to talk.
 *
 *  State — which offers are outstanding — lives in `dialogueStore`; everything
 *  that touches the world lives in `sim/dialogueEngine`.
 *
 *  ponytail: GDD 6.1 lists eight dialogue types and this ships three. The five
 *  missing ones are not oversights, they are BLOCKED, and on different things:
 *  warning communications need border-incident detection (Ch.19 intelligence);
 *  emergency summits need the World War Proximity Index that fires them;
 *  trade demands need bilateral trade to demand anything about (Ch.11). The
 *  fourth is different and is the one worth taking first — the NEGOTIATE branch
 *  of an ultimatum, which the compliance engine already computes and which is
 *  currently collapsed into a refusal, because a counter-offer needs a
 *  multi-round exchange rather than a two-button card. The `Proposal` shape and
 *  the answering path are built to take it.
 */
import { brakeRelief } from '@/sim/wwpiChannel';
import { DIALOGUE } from '@/config/dialogue';
import { MEMORY } from '@/config/memory';
import { COALITION } from '@/config/coalition';
import type { TreatyType } from '@/config/diplomacy';
import { PACTS } from '@/config/diplomacyDictionary';
import { getNationStat } from '@/features/menu/nationStats';
import {
  sharedBlocs,
  inDefencePact,
  pactPartnersOf,
  sharesBlocKind,
  opposedBlocMembers,
} from '@/sim/diplomacy';
import { forcesOf } from '@/sim/military';
import { reachBetween, sideOf, type War } from '@/sim/war';
import type { Annexation } from '@/sim/territory';

/** The slice of the diplomatic state these questions need, handed IN rather
 *  than read from the store.
 *
 *  That is not ceremony. `diplomacyStore.act` has to ask `treatyVerdict`
 *  whether the other side would sign before it signs anything on their behalf —
 *  and a module the store imports cannot import the store back. Injecting the
 *  four readers keeps the scoring pure, keeps it testable against a world that
 *  does not exist, and lets the store use it. `sim/dialogueEngine` builds one
 *  of these from the live store for everybody else. */
export interface DiplomacyView {
  opinionOf: (a: string, b: string) => number;
  treatiesOf: (a: string, b: string) => readonly TreatyType[];
  wars: War[];
  annexations: Record<number, Annexation>;
  hasCasusBelli: (a: string, b: string) => boolean;
  /** The share of `a`'s imports that come from `b` — what `b` could cut off
   *  (GDD Ch.11, sim/trade.dependencyOn). */
  dependencyOf: (a: string, b: string) => number;
  /** The share of `a`'s would-be trade that `b`'s camp withholds by sanction —
   *  what complying would buy back (sim/tradeView.withheldBy). Absent in a
   *  world with no trade model, where it is nothing. */
  withheldBy?: (a: string, b: string) => number;
  /** The share of `a`'s armed forces that runs on parts from `b`'s camp
   *  (GDD Ch.09, armsStore.armsHeldBy) — what defying would ground. Absent in
   *  a world with no arms market. */
  armsHeldBy?: (a: string, b: string) => number;
  /** Does `a` hold a live epochal grievance against `b` (GDD Ch.22,
   *  sim/memoryChannel)? Absent: land lost to `b` in this campaign stands in. */
  epochal?: (a: string, b: string) => boolean;
  /** 0 to 100: does `a` believe `b` keeps its word; and how afraid `a` is of `b` (S7). Absent: nothing known either way. */
  trustOf?: (a: string, b: string) => number;
  fearOf?: (a: string, b: string) => number;
}

/** What an ultimatum can demand. Each one is something the model can actually
 *  carry out if it is complied with — a demand the simulation cannot execute
 *  is theatre, and there is enough of that in diplomacy already. */
export type DemandId = 'LIFT_SANCTIONS' | 'RETURN_LAND' | 'TRIBUTE' | 'HALT_PROGRAMME' | 'HALT_ADVANCE' | 'CEDE_LAND' | 'DEMILITARISE' | 'REGIME' | 'VASSAL';

/** What giving in costs, 0 to 1 and beyond: money is cheap, land dear, a government or a country's freedom dearest. */
export const DEMAND_COST: Record<DemandId, number> = { LIFT_SANCTIONS: 0.25, HALT_ADVANCE: 0.25, DEMILITARISE: 0.4, TRIBUTE: 0.45, RETURN_LAND: 1, HALT_PROGRAMME: 1, CEDE_LAND: 1, REGIME: 1.6, VASSAL: 2 };

/** One thing demanded; land is named province by province. */
export interface Demand { id: DemandId; pids?: number[] }

export const DEMAND_LABEL: Record<DemandId, string> = {
  LIFT_SANCTIONS: 'lift its sanctions',
  RETURN_LAND: 'return the provinces it annexed',
  TRIBUTE: 'pay an indemnity',
  // GDD 17 stage 3's "superpower ultimata" (config/nuclear).
  HALT_PROGRAMME: 'dismantle its nuclear weapons programme',
  // A nuclear state facing defeat: stop, or it fires (config/nuclear DOCTRINE).
  HALT_ADVANCE: 'halt its advance and agree a ceasefire',
  CEDE_LAND: 'hand over provinces',
  DEMILITARISE: 'take its troops out of the border provinces',
  REGIME: 'change its government',
  VASSAL: 'become our vassal',
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/* ---- would they sign? ------------------------------------------------------ */

export interface TreatyVerdict {
  accept: boolean;
  /** The score, for the panel to explain a refusal with. */
  score: number;
  threshold: number;
  reason: string;
}

/** Would `them` accept `treaty` from `offerer`?
 *
 *  Starts from what they think of the offerer and adjusts by what the treaty is
 *  worth to them. A non-aggression pact runs on the opposite logic to the other
 *  two and that is deliberate: an alliance needs warmth, a NAP needs WARINESS —
 *  it is the thing two states sign precisely because they do not trust each
 *  other. */
export function treatyVerdict(
  offerer: string,
  them: string,
  treaty: TreatyType,
  view: DiplomacyView,
  /** Points easier: a pact already kept once is signed again more readily. */
  ease = 0,
): TreatyVerdict {
  const T = DIALOGUE.treaty;
  const opinion = view.opinionOf(them, offerer);
  const no = (reason: string): TreatyVerdict => ({
    accept: false,
    score: opinion,
    threshold: T.threshold[treaty],
    reason,
  });

  // PAPERWORK. A treaty that only restates a bloc the pair already shares is
  // not diplomacy — NATO members do not need to ally each other, and EU members
  // already have a trade agreement. The rule existed, but only inside the AI's
  // own appetite, so it gated what the AI PROPOSED and nothing else; the
  // dialogue engine walked straight past it and had Bulgaria offering Poland an
  // alliance the two already had. Here, every path gets it.
  if (treaty === 'VASSAL') return no('no country signs away its own freedom at a table like this');
  const held = view.treatiesOf(them, offerer);
  if ((treaty === 'DEFENCE' || treaty === 'NAP' || treaty === 'TRANSIT') && held.includes('ALLIANCE')) return no('the alliance already covers it');
  if ((treaty === 'ALLIANCE' || treaty === 'DEFENCE') && sharesBlocKind(offerer, them, 'military')) {
    return no('they are already bound to each other by their bloc');
  }
  if (treaty === 'TRADE' && sharesBlocKind(offerer, them, 'economic')) {
    return no('they already trade freely inside the same bloc');
  }
  // A non-aggression pact between two states already sworn to DEFEND each other
  // is the most absurd of the three: they are bound to fight for one another,
  // and would be signing a promise not to fight each other.
  if (treaty === 'NAP' && sharesBlocKind(offerer, them, 'military')) {
    return no('they are sworn to defend each other already');
  }
  // And a non-aggression pact between states that could not reach each other is
  // an agreement about nothing. Measured: Australia and Bhutan were offering
  // Poland one.
  if (treaty === 'NAP' && reachBetween(offerer, them) > T.napReachLimit) {
    return no('neither could threaten the other if it wanted to');
  }

  // Regard is not enough: a country whose word is not believed gets no signature, however warm the talk.
  const trust = view.trustOf?.(them, offerer);
  if (trust !== undefined && trust < PACTS[treaty].needs.trust - ease) return no('they do not trust us to keep it');

  let score = opinion + ease;
  const notes: string[] = [];

  const blocs = sharedBlocs(offerer, them);
  if (blocs.length > 0) {
    score += T.sharedBlocBonus;
    notes.push('they already stand in the same camp');
  }
  if (treaty === 'ALLIANCE' && inDefencePact(offerer, them)) {
    score += T.sharedBlocBonus;
    notes.push('their defence pact makes it a formality');
  }

  // Facing the same enemy is the oldest reason there is to sign something.
  if (sharedEnemy(offerer, them, view)) {
    score += T.sharedThreatBonus;
    notes.push('they fear the same power');
  }

  // A NAP is what wary neighbours sign. The colder the pair, the more they want
  // one — up to the point where they are simply enemies.
  if (treaty === 'NAP') {
    const wariness = clamp01((30 - opinion) / 90);
    score += wariness * T.napTensionBonus;
    if (wariness > 0.4) notes.push('an uneasy border is worth quieting');
  }

  // Nobody binds themselves to a state that is already fighting: the pact
  // would drag them straight into it.
  const fighting = view.wars.some((w) => !!sideOf(w, offerer));
  if (fighting) {
    score -= T.atWarPenalty;
    notes.push('it is already at war, and a pact would be an invitation');
  }

  const threshold = T.threshold[treaty];
  const accept = score >= threshold;
  return {
    accept,
    score,
    threshold,
    // a refusal says what stands in the way, never what speaks for signing
    reason: accept ? (notes.length ? notes.join('; ') : 'the terms suit them') : fighting ? 'it is already at war, and a pact would be an invitation' : `they would have to like us ${Math.max(1, Math.ceil(threshold - score))} ${threshold - score > 1 ? 'points' : 'point'} more`,
  };
}

/** Do `a` and `b` both regard some third power as an enemy?
 *
 *  Sourced from the two SMALL lists where a shared enemy actually lives: the
 *  blocs that stand against either side, and the belligerents of any live war.
 *
 *  The first version walked both sides' pact partners — 124 opinion lookups per
 *  treaty scored — and since `aiForeignPolicy` asks this of every treaty every
 *  power considers, it put the 95th-percentile game-day at 25ms against a
 *  16.7ms frame. It was the first thing in this simulation ever to blow the
 *  budget, and the fix was not to cache it but to notice that scanning
 *  thirty-one allies to find out who Poland fears is the wrong question:
 *  `blocs.json` already says who opposes whom. */
function sharedEnemy(a: string, b: string, view: DiplomacyView): boolean {
  const HOSTILE = COALITION.interest.hostileEnough;
  const both = (third: string) =>
    third !== a && third !== b &&
    view.opinionOf(a, third) <= HOSTILE &&
    view.opinionOf(b, third) <= HOSTILE;
  for (const third of opposedBlocMembers(a)) if (both(third)) return true;
  for (const third of opposedBlocMembers(b)) if (both(third)) return true;
  // And the belligerents of any live war, which is where enmity is loudest.
  for (const w of view.wars) if (both(w.attacker) || both(w.defender)) return true;
  return false;
}

/* ---- would they comply? (GDD 6.2) ------------------------------------------ */

export type ComplianceVerdict = 'comply' | 'negotiate' | 'defy';

export interface Compliance {
  probability: number;
  verdict: ComplianceVerdict;
  /** Each weighted term, so the panel can say WHY without re-deriving it. */
  terms: { power: number; dependency: number; coalition: number; cost: number; pride: number };
}

/** GDD 6.2's compliance calculation, with its published weights.
 *
 *  FOUR of the five inputs are now exactly what the chapter names. DEPENDENCY
 *  was an approximation and is not any more — Ch.11 shipped, so this reads the
 *  real thing: the share of the target's imports that come from the issuer,
 *  which is precisely what the issuer could cut off. The old version read a
 *  standing trade agreement and relative economic size, which said a small
 *  state was dependent on any large neighbour whether or not a single container
 *  moved between them.
 *
 *  The one that remains:
 *
 *    PRIDE       the chapter's "Historical Humiliation Score" needs Ch.22's
 *                memory tiers. What exists is sharper and narrower: land this
 *                state has actually lost, and a standing casus belli. Both are
 *                humiliations the campaign really inflicted. */
export function compliance(
  issuer: string,
  target: string,
  demand: DemandId,
  view: DiplomacyView,
  /** Land asked for, against a usual border claim (1): a sliver is cheaper to give, a third of the country far dearer. */
  landShare = 1,
): Compliance {
  const W = DIALOGUE.ultimatum.weights;

  // POWER — what the issuer could actually bring to bear, distance included.
  const mine = forcesOf(issuer).total / (1 + reachBetween(issuer, target));
  const theirs = forcesOf(target).total;
  const power = clamp01(mine / Math.max(1e-9, mine + theirs));

  // DEPENDENCY — what the issuer supplies that the target cannot do without
  // (GDD Ch.11). A share of imports is already 0..1, and it is DIRECTED: the
  // United States leaning on Canada and Canada leaning on the United States are
  // not the same conversation, which is the entire reason this term exists.
  const gdpI = getNationStat(issuer)?.gdp ?? 0;
  const gdpT = getNationStat(target)?.gdp ?? 0;
  // ...and what the issuer's camp is ALREADY withholding, which compliance
  // would buy back. One economic lever, so one term: a sanction moves trade
  // from the first measure to the second rather than out of the formula, which
  // is where it used to go (the harder a state was sanctioned, the less
  // leverage the formula said its sanctioner held).
  // And the arms its army runs on (GDD 9.3): Pakistan's force is Chinese,
  // and an issuer that keeps it flying holds the lever Washington held over
  // Islamabad's F-16s.
  const dependency = clamp01(
    view.dependencyOf(target, issuer) + (view.withheldBy?.(target, issuer) ?? 0) + (view.armsHeldBy?.(target, issuer) ?? 0),
  );

  // COALITION — who stands with the issuer, and can reach; against who stands
  // with the target. A treaty protector is the difference between Libya in
  // 2003 and North Korea: both overmatched, both sanctioned, one with Beijing
  // bound to it. Measured before this: the two scored 0.479 and 0.469.
  const gdpOf = (ids: string[]) => ids.reduce((n, p) => n + (getNationStat(p)?.gdp ?? 0), 0);
  const reach = COALITION.interest.reachLimit;
  const partners = pactPartnersOf(issuer).filter((p) => p !== target && reachBetween(p, target) <= reach);
  const protectors = pactPartnersOf(target).filter((p) => p !== issuer && !partners.includes(p) && reachBetween(p, target) <= reach);
  const backing = gdpOf(partners);
  const shield = gdpOf(protectors);
  const coalitionSupport = clamp01((gdpI + backing) / Math.max(1e-9, gdpI + backing + gdpT + shield));

  // COST — what is being asked. Returning land is the dearest thing a state can
  // be asked for and tribute the cheapest, which is why ultimata mostly ask for
  // money.
  // Giving up a weapons programme on the edge of success is as dear as land:
  // it is the one thing that would have made the next ultimatum impossible.
  const cost = DEMAND_COST[demand] * (demand === 'CEDE_LAND' || demand === 'DEMILITARISE' ? landShare : 1);

  // PRIDE — see the header.
  // GDD Ch.22's epochal memory: a live grievance the target holds against the
  // issuer's framework — an invasion, an atrocity, a betrayal, whether in
  // this campaign (an annexation is one) or in history.
  const remembers = view.epochal?.(target, issuer) ?? Object.values(view.annexations).some((a) => a.from === target && a.to === issuer);
  const grievance = view.hasCasusBelli(target, issuer);
  const pride = clamp01((remembers ? MEMORY.pride : 0) + (grievance ? 0.4 : 0));

  const terms = {
    power: power * W.power,
    dependency: dependency * W.dependency,
    coalition: coalitionSupport * W.coalition,
    cost: cost * W.cost,
    pride: pride * W.pride,
  };
  const probability = clamp01(terms.power + terms.dependency + terms.coalition + terms.cost + terms.pride);
  const { comply, negotiate } = DIALOGUE.ultimatum;
  const verdict: ComplianceVerdict =
    probability > comply ? 'comply' : probability > negotiate ? 'negotiate' : 'defy';
  return { probability, verdict, terms };
}

/* ---- would they stop fighting? --------------------------------------------- */

/** Would `them` accept a ceasefire in `pairKey`'s war?
 *
 *  A side that is winning comfortably has no reason to stop, and a side that is
 *  spent will take almost anything. The test is their own exhaustion against
 *  how well the front is going FOR THEM — which is the same pair of numbers the
 *  war model already decides everything else with. */
export function ceasefireAccepted(war: War | undefined, them: string): boolean {
  if (!war) return false;
  const side = sideOf(war, them);
  if (!side) return false;
  const C = DIALOGUE.ceasefire;
  // GDD 4.2: as the world nears a general war every government looks harder for
  // the exit. The band widens both tests (config/wwpi BRAKES).
  const relief = brakeRelief();
  const exhaustion = side === 'attacker' ? war.attackerExhaustion : war.defenderExhaustion;
  if (exhaustion < C.minExhaustion - relief.exhaustion) return false;
  // The front from their point of view: positive means they are winning.
  const theirFront = side === 'attacker' ? war.front : -war.front;
  return exhaustion * 100 - theirFront >= C.acceptWhenLosingBy - relief.losing;
}

/* ---- Self-check ------------------------------------------------------------
 * The claims: an alliance is harder to get than a trade deal, a non-aggression
 * pact runs on the opposite logic to both, a war makes you untouchable, the
 * compliance engine is the chapter's formula and lands in all three bands, and
 * a side that is winning does not stop fighting. */
export function dialogueSelfCheck(live?: DiplomacyView): boolean {
  // It also runs when a campaign is resumed. Whether a country believes another there is that campaign's business: here only the scoring is judged.
  const view = live && { ...live, trustOf: undefined };
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`dialogue self-check failed: ${what}`);
  };
  const T = DIALOGUE.treaty;
  const U = DIALOGUE.ultimatum;

  /* -- the ruleset holds together --------------------------------------- */
  ok(T.threshold.ALLIANCE > T.threshold.TRADE, 'an alliance asks more than a trade deal');
  ok(T.threshold.TRADE > T.threshold.NAP, 'and a trade deal more than a non-aggression pact');
  ok(T.refusalOpinion < 0, 'being told no costs something');
  ok(U.comply > U.negotiate, 'the compliance bands are ordered');
  ok(U.credibilityLoss < 0, 'a bluff called costs the bluffer');
  // The published weights of GDD 6.2, unchanged. Two are negative by design.
  ok(U.weights.cost < 0 && U.weights.pride < 0, 'cost and pride push AGAINST compliance');
  const positive = U.weights.power + U.weights.dependency + U.weights.coalition;
  ok(Math.abs(positive - 0.75) < 1e-9, `the positive weights are the chapter's (${positive})`);

  // The rest needs a world and a live diplomatic state. Both are absent when
  // this runs on boot before the map has loaded, and that is fine: the ruleset
  // above is checkable on its own and the rest is checked again in `pnpm check`.
  if (!view || !getNationStat('USA')) return true;

  /* -- who signs what ---------------------------------------------------- */
  // PAPERWORK is refused, and this is the rule with the widest reach: two NATO
  // members are already bound to defend each other and have nothing to gain by
  // signing that they are.
  const natoPair = treatyVerdict('USA', 'GBR', 'ALLIANCE', view);
  ok(!natoPair.accept, `two NATO members do not re-sign their alliance (${natoPair.reason})`);
  ok(!treatyVerdict('DEU', 'FRA', 'TRADE', view).accept, 'nor do two EU members sign a trade deal');
  ok(!treatyVerdict('POL', 'DEU', 'NAP', view).accept, 'nor do two allies promise not to attack each other');

  // Rivals: not a chance, at any price.
  const rivals = treatyVerdict('USA', 'RUS', 'ALLIANCE', view);
  ok(!rivals.accept, `rivals would not ally (${rivals.score.toFixed(0)}/${rivals.threshold})`);
  // ...but a non-aggression pact runs on the opposite logic, and that asymmetry
  // is the claim this model is making: wariness sinks an alliance and HELPS a
  // pact about not fighting.
  // India and Pakistan: rivals, and near enough to each other to matter (reach
  // 0.20). USA/RUS cannot be used here — they are too far apart for a pact to
  // mean anything, so the reach gate answers before wariness is ever weighed.
  ok(
    treatyVerdict('IND', 'PAK', 'NAP', view).score > treatyVerdict('IND', 'PAK', 'ALLIANCE', view).score,
    'wariness helps a non-aggression pact where it sinks an alliance',
  );
  // A pact about a border neither side has: an agreement about nothing.
  ok(
    !treatyVerdict('POL', 'AUS', 'NAP', view).accept,
    'and states that could never reach each other have nothing to agree not to do',
  );
  // Something must still be signable, or the rules above have eaten the model.
  ok(
    treatyVerdict('POL', 'NOR', 'TRADE', view).accept,
    'partners outside a shared economic bloc still trade',
  );

  /* -- the ultimatum engine ---------------------------------------------- */
  const strong = compliance('USA', 'CUB', 'LIFT_SANCTIONS', view);
  const weak = compliance('CUB', 'USA', 'LIFT_SANCTIONS', view);
  ok(strong.probability > weak.probability, 'a great power is obeyed more readily than a small one');
  ok(
    strong.probability >= 0 && strong.probability <= 1 && weak.probability >= 0 && weak.probability <= 1,
    'compliance is a probability',
  );
  ok(weak.verdict === 'defy', `and the small one is simply defied (${weak.probability.toFixed(2)})`);
  // The cost term has to BITE, or every demand is the same demand.
  ok(
    compliance('USA', 'CUB', 'RETURN_LAND', view).probability < compliance('USA', 'CUB', 'TRIBUTE', view).probability,
    'the dearer the demand, the less likely it is met',
  );
  return true;
}
