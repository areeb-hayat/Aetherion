/**
 * ============================================================================
 *  AETHERION — THE PEACE PROCESS  (pure math; state lives in diplomacyStore)
 * ============================================================================
 *  A war that has stopped being fought is not a war that has ended. This module
 *  is the difference: the stages between the last shot and the signature, each
 *  of which can fail, and the four ways the process falls over.
 *
 *  Everything here is a pure function of a `Peace` record, the `War` it belongs
 *  to, and facts the caller injects (`PeaceView`) — the same arrangement
 *  `sim/dialogue` uses, and for the same reason: `diplomacyStore` has to ask
 *  these questions while holding the state they are about, and a module the
 *  store imports cannot import the store back.
 */
import { PEACE, TRACKS, type PeaceStage, type Track, type Channel } from '@/config/peace';
import { WAR_RULES } from '@/config/war';
import type { War } from '@/sim/war';
import { sideOf, type Side } from '@/sim/war';
import type { Agreed } from '@/sim/peaceTerms';

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** A peace process in flight. Sparse — one per war-pair, and only once someone
 *  has actually opened contact. */
export interface Peace {
  /** The war this is ending, by its pair key. */
  war: string;
  stage: PeaceStage;
  /** gameHours the current stage began — every stage has a clock. */
  since: number;
  /** Who opened contact, and how (GDD 28.2). */
  opener: string;
  channel: Channel;
  /** The mediator, when there is one. Its presence is what "monitored" means. */
  mediator?: string;
  /** GDD 6.3's stability score, 1 → 0. Only meaningful from CEASEFIRE on. */
  stability: number;
  /** Each track's remaining gap, 1 = irreconcilable, 0 = agreed (GDD 28.5). */
  gaps: Record<Track, number>;
  /** Tracks conceded, and by whom — a track settled on the other side's terms. */
  conceded: Partial<Record<Track, string>>;
  /** How many times ratification has failed. */
  rejections: number;
  /** Sides whose ratification failed and who will therefore concede nothing
   *  further — see `ratification.hardensOnRejection`. */
  hardline: string[];
  /** THE LEVERAGE AT THE TABLE, captured when the ceasefire was signed.
   *
   *  Not read live off the war, and this is the correction that made treaties
   *  possible at all: a ceasefire heals both parties, so a table running on
   *  live exhaustion watched its own pressure drain below the floor while the
   *  stability clock ran out, and the world signed nothing in forty years. What
   *  the parties are actually negotiating against is what the war has already
   *  cost them and what resuming it would cost again — and a quiet month undoes
   *  neither. It erodes (`pressureDecay`); it does not evaporate. */
  pressure: number;
  /** Terms the two sides wrote at the table themselves, waiting to be ratified (S7); without them the tracks decide. */
  agreed?: Agreed;
  /** Once ratified: the schedule that is still being paid (GDD 28.7). */
  schedule?: {
    payer: string;
    payee: string;
    /** Per instalment, in the same units as the war indemnity. */
    each: number;
    paid: number;
    of: number;
    /** gameHours the next instalment falls due. */
    nextAt: number;
  };
}

/** What the model needs to know about the world, injected by the caller. */
export interface PeaceView {
  opinionOf: (a: string, b: string) => number;
  /** Everyone with a foreign policy who is NOT in this war. */
  neutrals: readonly string[];
  /** The states that have declared neutrality (config/neutrality) — asked
   *  first to host. Absent: none have. */
  declaredNeutrals?: readonly string[];
  /** Is `id` in a defence pact or alliance with `other`? */
  alliedTo: (a: string, b: string) => boolean;
  /** Legitimacy of `id`'s government, 0..100 (sim/regime). */
  legitimacyOf: (id: string) => number;
  /** Which of Ch.21's families `id`'s government belongs to. */
  familyOf: (id: string) => 'ELECTORAL' | 'HYBRID' | 'CLOSED';
  /** Does `a` have agents deep enough inside `b`'s government to reach its
   *  leadership directly? GDD 28.2, `sim/intelligence.hasBackchannel`. */
  backchannel: (a: string, b: string) => boolean;
}

/* -- stage 1: contact (GDD 28.2) --------------------------------------------- */

/** The front as `side` reads it: positive is winning. */
export function frontFor(war: War, side: Side): number {
  return side === 'attacker' ? war.front : -war.front;
}

export function exhaustionOf(war: War, side: Side): number {
  return side === 'attacker' ? war.attackerExhaustion : war.defenderExhaustion;
}

/** Would `id` signal that it is open to talks?
 *
 *  Two routes in, and the second is the one that matters: a state that has
 *  spent enough will talk, and a state being OVERRUN will talk whatever it has
 *  spent. Without the second, the side that is losing badly and quickly — which
 *  is exactly the side that most wants out — is the one the model would keep
 *  fighting, because it has not yet had time to get tired. */
export function willTalk(war: War, id: string): boolean {
  const side = sideOf(war, id);
  if (!side) return false;
  const C = PEACE.contact;
  if (frontFor(war, side) <= C.desperateFront) return true;
  return exhaustionOf(war, side) >= C.minExhaustion;
}

/** Who could carry a message between these two, and by what channel.
 *
 *  Preference order is the order of DENIABILITY, which is the whole subject of
 *  GDD 28.2: a mediator lets both sides accept "in principle" without admitting
 *  anything, an ally relay is private, and a public statement is the one that
 *  says out loud in front of everyone that you want to stop. */
export function findChannel(
  war: War,
  opener: string,
  view: PeaceView,
): { channel: Channel; mediator?: string } {
  const side = sideOf(war, opener);
  if (!side) return { channel: 'PUBLIC' };
  const foe = side === 'attacker' ? war.defender : war.attacker;
  const C = PEACE.contact;

  // A NEUTRAL MEDIATOR: not in this war, and on speaking terms with both. Ties
  // broken by the id so a replayed campaign picks the same capital. A state
  // that has DECLARED its neutrality is asked first (GDD Ch.07) — Geneva and
  // Vienna are where talks happen — and anyone else only if none will do.
  const pick = (pool: readonly string[]) => {
    let best: string | null = null;
    let bestScore = -Infinity;
    for (const id of pool) {
      if (sideOf(war, id)) continue;
      const a = view.opinionOf(id, opener);
      const b = view.opinionOf(id, foe);
      if (a < C.mediatorOpinion || b < C.mediatorOpinion) continue;
      const score = Math.min(a, b);
      if (score > bestScore || (score === bestScore && best !== null && id < best)) {
        best = id;
        bestScore = score;
      }
    }
    return best;
  };
  const best = pick(view.declaredNeutrals ?? []) ?? pick(view.neutrals);
  if (best) return { channel: 'MEDIATOR', mediator: best };

  // AN ALLY RELAY: someone bound to us who can still speak to them.
  for (const id of [...view.neutrals].sort()) {
    if (sideOf(war, id)) continue;
    if (view.alliedTo(id, opener) && view.opinionOf(id, foe) >= C.mediatorOpinion) {
      return { channel: 'ALLY_RELAY' };
    }
  }

  // A BACKCHANNEL (GDD 28.2): our own agents inside their government carry the
  // message straight to the leadership. Completely deniable, so it ranks with
  // the other private routes and ahead of saying it out loud.
  // ponytail: the chapter's "high intercept risk" is not modelled — an
  // intercepted message needs covert-operation EXPOSURE, which is Ch.19's
  // second slice. Until then a backchannel is never caught.
  if (view.backchannel(opener, foe)) return { channel: 'BACKCHANNEL' };

  // A PUBLIC STATEMENT. Always available, and it costs.
  return { channel: 'PUBLIC' };
}

/* -- stage 3: the ceasefire (GDD 28.4, 6.3) ---------------------------------- */

/** What the stability score loses in one pass.
 *
 *  GDD 6.3, read literally: it decays while the underlying grievances remain
 *  UNRESOLVED, so the rate is scaled by how much of the disagreement is still
 *  standing. A negotiation that is settling its tracks slows its own clock; a
 *  deadlocked one runs at full rate and dies. And a monitored ceasefire decays
 *  slower throughout, which is what a mediator is for. */
export function stabilityDecay(peace: Peace): number {
  const C = PEACE.ceasefire;
  const unresolved = TRACKS.reduce((n, t) => n + Math.min(1, peace.gaps[t]), 0) / TRACKS.length;
  const rate = peace.mediator ? C.stabilityPerDay * C.monitoredDecay : C.stabilityPerDay;
  return rate * PEACE.everyDays * unresolved;
}

/* -- stage 4: the tracks (GDD 28.5) ------------------------------------------ */

/** The opening positions, from the war's own shape.
 *
 *  All three run off the FRONT, because the front is this simulation's whole
 *  record of what the war achieved — but they run off it differently, which is
 *  the point of having three of them. Territory is an argument about ground
 *  someone is standing on, so it is hardest when the line has moved furthest;
 *  recognition is an argument about admitting that out loud; reparations is an
 *  argument about a bill, and there is always a bill. */
export function openingGaps(war: War): Record<Track, number> {
  const F = PEACE.framework;
  const moved = Math.abs(war.front) / 100;
  return {
    TERRITORY: clamp(F.territoryFromFront * moved, 0, 1),
    REPARATIONS: clamp(F.reparationsBase + F.reparationsFromFront * moved, 0, 1),
    RECOGNITION: clamp(F.recognitionBase + F.recognitionFromFront * moved, 0, 1),
  };
}

/** How badly ONE side needs this to end. What a war has already cost it, or how
 *  far it is being pushed back — whichever is worse.
 *
 *  Both, rather than exhaustion alone, because `willTalk` already recognises
 *  that a state being overrun wants out however fresh it is. A table that
 *  measured only exhaustion would let that state open talks it then had no
 *  reason to move at. */
export function sidePressure(war: War, side: Side): number {
  return Math.max(exhaustionOf(war, side), clamp(-frontFor(war, side) / 100, 0, 1));
}

/** How hard both sides are being pushed toward agreement. The mean of the two:
 *  one desperate party and one comfortable one is not a negotiation, it is a
 *  siege. */
export function tablePressure(war: War): number {
  return (sidePressure(war, 'attacker') + sidePressure(war, 'defender')) / 2;
}

/** How far every open gap closes in one pass, at the leverage the table holds. */
export function closure(pressure: number): number {
  const F = PEACE.framework;
  if (pressure < F.pressureFloor) return 0;
  return F.closePerDay * PEACE.everyDays * pressure;
}

/** Leverage erodes while the guns are quiet, but it does not run out — and the
 *  floor it stops at is exactly the floor at which a table can still move.
 *
 *  It was set BELOW that, and the result was the same class of bug as the
 *  contact/pressure mismatch: after nine passes every negotiation in the world
 *  quietly stopped closing anything and then reported itself deadlocked at
 *  eight months. Two thresholds that must agree, again. What is left when the
 *  urgency is gone is the memory of the war and the prospect of resuming it,
 *  and neither of those ever reaches zero. */
export const erodePressure = (p: number) =>
  Math.max(PEACE.framework.pressureFloor, p - PEACE.framework.pressureDecay);

export const trackAgreed = (gap: number) => gap <= PEACE.framework.agreedAt;
export const allAgreed = (peace: Peace) => TRACKS.every((t) => trackAgreed(peace.gaps[t]));

/* -- the settlement the process produces ------------------------------------- */

/** The terms a completed negotiation actually hands to `makePeace`.
 *
 *  This is the payoff of the whole file: before it, a war's outcome was decided
 *  by a formula over the front and nobody could change it. Now what the treaty
 *  says depends on who conceded what — and a track conceded is a track settled
 *  on the other side's terms. */
export interface Terms {
  /** Whose terms these are, or null for a settlement neither side won. */
  winner: string | null;
  loser: string | null;
  /** The front the TERRITORY clause is written against, oriented to the winner.
   *  A conceded territory track hands over what the front says; a negotiated
   *  one splits the difference. */
  territoryFront: number;
  /** Share of the ordinary indemnity actually payable. */
  indemnityShare: number;
  /** Did the loser formally recognise the outcome? Recognition is what stops a
   *  peace leaving a live claim behind it. */
  recognised: boolean;
  /** How much of the argument the LOSER gave away at the table, 0..1, weighted
   *  by what each track is worth. This is what `humiliation` reads. */
  concessionWeight: number;
}

export function termsOf(peace: Peace, war: War): Terms {
  const F = PEACE.framework;
  // Who the terms run against: whoever the front favours. A front at the border
  // is a settlement between equals and has no loser to write terms about.
  const decisive = Math.abs(war.front) >= WAR_RULES.milestones.breakthrough;
  const winner = decisive ? (war.front > 0 ? war.attacker : war.defender) : null;
  const loser = winner ? (winner === war.attacker ? war.defender : war.attacker) : null;

  const winnerFront = winner ? (winner === war.attacker ? war.front : -war.front) : 0;

  // A track CONCEDED by the loser is settled on the winner's terms and the
  // other way about. A track merely negotiated closed splits it.
  const concededBy = (t: Track) => peace.conceded[t];
  const territoryFront =
    concededBy('TERRITORY') === loser
      ? winnerFront
      : concededBy('TERRITORY') === winner
        ? 0
        : winnerFront * (1 - F.concessionCost.TERRITORY);

  const indemnityShare =
    concededBy('REPARATIONS') === loser
      ? 1
      : concededBy('REPARATIONS') === winner
        ? 0
        : 1 - F.concessionCost.REPARATIONS;

  // What the LOSER signed away beyond an ordinary negotiated settlement — the
  // weighted share of the tracks it conceded rather than argued to a close.
  const total = TRACKS.reduce((n, t) => n + F.concessionCost[t], 0);
  const given = loser
    ? TRACKS.reduce((n, t) => n + (concededBy(t) === loser ? F.concessionCost[t] : 0), 0)
    : 0;

  return {
    winner,
    loser,
    territoryFront,
    indemnityShare: winner ? indemnityShare : 0,
    recognised: concededBy('RECOGNITION') !== winner,
    concessionWeight: total > 0 ? given / total : 0,
  };
}

/** How humiliating this settlement is for `id`, 0..1 — what GDD 28.6 puts a
 *  parliament's vote and an autocrat's prestige against.
 *
 *  Measured against what the war ITSELF had already decided, not against
 *  peacetime. That distinction was the whole correction here: the first version
 *  read the terms in absolute terms, so a treaty ending a war the country had
 *  lost 80–0 at the front scored 0.68 and no parliament on earth could ratify
 *  it — which is to say the model refused to let a country that had lost a war
 *  sign a peace, and made the war the only thing that could end the war.
 *
 *  A country that lost expects to lose the peace. What it will not swallow is a
 *  settlement WORSE than the fighting justified, and that is exactly what a
 *  conceded track is: an argument given away rather than argued to a close. */
export function humiliation(terms: Terms, id: string): number {
  if (id !== terms.loser) return 0;
  return clamp(terms.concessionWeight, 0, 1);
}

/* -- stage 5: ratification (GDD 28.6) ---------------------------------------- */

export interface Ratification {
  passed: boolean;
  /** Plain words for the dispatch — never the mechanism, always the reason. */
  reason: string;
}

/** Does `id` ratify? By governance type, exactly as the chapter divides it. */
export function ratifies(id: string, terms: Terms, view: PeaceView): Ratification {
  const R = PEACE.ratification;
  const family = view.familyOf(id);
  const legitimacy = view.legitimacyOf(id);
  const shame = humiliation(terms, id);

  // Nobody votes down a peace that costs them nothing, however little they think of the government that brings it home.
  if (shame === 0) return { passed: true, reason: 'The treaty costs us nothing, and it carried the vote.' };

  if (family === 'CLOSED') {
    // "Ratification is by executive decree — fast." The cost lands elsewhere:
    // the leader's prestige is now tied to it (see `decreeHumiliation`).
    return {
      passed: true,
      reason:
        shame > 0.4
          ? 'Signed by decree. Nobody was asked, and everybody noticed what was signed.'
          : 'Signed by decree.',
    };
  }

  if (family === 'HYBRID') {
    const passed = legitimacy >= R.hybridFloor;
    return {
      passed,
      reason: passed
        ? 'The people who had to be brought along were brought along.'
        : 'The generals and the security chiefs will not put their names to it.',
    };
  }

  // ELECTORAL: a parliamentary vote, and a humiliating treaty needs a stronger
  // government to carry it.
  const needed = R.electoralFloor + R.humiliationWeight * shame;
  const passed = legitimacy >= needed;
  return {
    passed,
    reason: passed
      ? 'The treaty carried the vote.'
      : shame > 0.35
        ? 'Parliament voted it down as a surrender the country had not agreed to.'
        : 'Parliament voted it down. The government could not carry its own benches.',
  };
}

/* -- self-check --------------------------------------------------------------- */

export function peaceSelfCheck(view?: PeaceView): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`peace self-check failed: ${what}`);
  };

  const war = (front: number, ea: number, ed: number): War => ({
    attacker: 'RUS',
    defender: 'UKR',
    attackerAllies: [],
    defenderAllies: [],
    since: 0,
    front,
    attackerExhaustion: ea,
    defenderExhaustion: ed,
  });

  /* -- contact ----------------------------------------------------------- */
  // Nobody talks in the first weeks of a war they are still fresh for.
  ok(!willTalk(war(5, 0.05, 0.05), 'RUS'), 'nobody sues for peace in the first month');
  // A spent army talks...
  ok(willTalk(war(5, 0.6, 0.1), 'RUS'), 'a spent army talks');
  // ...and so does one being overrun, whatever it has spent. This is the case
  // the exhaustion test alone gets exactly backwards.
  ok(willTalk(war(70, 0.05, 0.05), 'UKR'), 'and so does one being overrun, however fresh');
  ok(!willTalk(war(70, 0.05, 0.05), 'RUS'), 'while the side winning it does not');

  /* -- the tracks -------------------------------------------------------- */
  const atBorder = openingGaps(war(0, 0.6, 0.6));
  const overrun = openingGaps(war(90, 0.6, 0.6));
  ok(
    overrun.TERRITORY > atBorder.TERRITORY,
    'a war that moved the line is harder to settle than one that did not',
  );
  ok(atBorder.TERRITORY < PEACE.framework.agreedAt, 'a war still at the border has no territory to argue about');
  ok(overrun.REPARATIONS > atBorder.REPARATIONS, 'and a one-sided war produces a bigger bill to argue about');
  ok(atBorder.REPARATIONS > PEACE.framework.agreedAt, 'though there is always a bill');

  // Pressure is what closes a gap, and two sides that can still afford the war
  // close nothing.
  ok(closure(tablePressure(war(5, 0.1, 0.1))) === 0, 'sides that can still afford the war concede nothing');
  // ...but a side being pushed back has a reason to move whatever it has spent,
  // and the table has to know that or it lets a state open talks it will not
  // then negotiate at.
  ok(
    sidePressure(war(80, 0.1, 0.1), 'defender') > sidePressure(war(80, 0.1, 0.1), 'attacker'),
    'the side being overrun is the one under pressure',
  );
  ok(closure(tablePressure(war(80, 0.1, 0.1))) > 0, 'and a collapsing front is leverage on its own');
  // The two thresholds have to agree, or the stage can never complete: talks
  // open at `minExhaustion` and must be able to move from there.
  ok(
    PEACE.framework.pressureFloor < PEACE.contact.minExhaustion,
    'a table can always move from the leverage that opened it',
  );
  ok(closure(tablePressure(war(30, 0.8, 0.8))) > 0, 'exhausted ones do');
  ok(
    closure(tablePressure(war(30, 0.9, 0.9))) > closure(tablePressure(war(30, 0.5, 0.5))),
    'and the more exhausted, the faster',
  );
  // ...and leverage erodes across a long ceasefire without ever reaching zero.
  // A table whose pressure can hit the floor is a table that never signs, which
  // is what the first version of this model did for forty years.
  let p = tablePressure(war(30, 0.9, 0.9));
  for (let i = 0; i < 500; i++) p = erodePressure(p);
  ok(closure(p) > 0, 'and a long negotiation never erodes past the point of moving at all');

  /* -- the settlement ---------------------------------------------------- */
  const base: Peace = {
    war: 'RUS|UKR',
    stage: 'FRAMEWORK',
    since: 0,
    opener: 'RUS',
    channel: 'PUBLIC',
    stability: 1,
    gaps: { TERRITORY: 0, REPARATIONS: 0, RECOGNITION: 0 },
    conceded: {},
    rejections: 0,
    hardline: [],
    pressure: 0.65,
  };
  const won = war(80, 0.6, 0.7);
  const negotiated = termsOf(base, won);
  ok(negotiated.winner === 'RUS' && negotiated.loser === 'UKR', 'a decisive front names a winner');
  // A negotiated territory clause takes LESS than the front would have.
  ok(
    Math.abs(negotiated.territoryFront) < 80,
    `negotiating costs the winner ground the front had already taken (${negotiated.territoryFront.toFixed(0)} of 80)`,
  );
  // ...and conceding the track hands over the lot. This is the whole reason the
  // tracks exist: what the treaty says is not a function of the front alone.
  const surrendered = termsOf({ ...base, conceded: { TERRITORY: 'UKR' } }, won);
  ok(surrendered.territoryFront === 80, 'and conceding it hands over everything the front took');
  const heldOut = termsOf({ ...base, conceded: { TERRITORY: 'RUS' } }, won);
  ok(heldOut.territoryFront === 0, 'while a winner who concedes it takes nothing');

  // A stalemate has no loser to write terms against.
  const stalemate = termsOf(base, war(4, 0.9, 0.9));
  ok(stalemate.winner === null && stalemate.indemnityShare === 0, 'a stalemate has no terms to impose');

  /* -- ratification (GDD 28.6) -------------------------------------------- */
  if (view) {
    const fought = termsOf(base, won);
    const harsh = termsOf({ ...base, conceded: { TERRITORY: 'UKR' } }, won);
    const mild = termsOf({ ...base, conceded: { TERRITORY: 'RUS', REPARATIONS: 'RUS' } }, won);
    const total = termsOf({ ...base, conceded: { TERRITORY: 'UKR', REPARATIONS: 'UKR' } }, won);
    // A settlement argued to a close is not a humiliation, however badly the
    // war went. This is the claim the whole scale rests on.
    ok(humiliation(fought, 'UKR') === 0, 'losing a war is not the same as signing a surrender');
    ok(humiliation(harsh, 'UKR') > humiliation(mild, 'UKR'), 'giving more away is more humiliating');
    ok(humiliation(total, 'UKR') > humiliation(harsh, 'UKR'), 'and giving everything away most of all');
    ok(humiliation(harsh, 'RUS') === 0, 'while the winner is never humiliated by its own terms');

    // The claim the chapter makes, and the reason this stage is worth having:
    // the SAME treaty is ratified or not depending on who has to ratify it.
    const strong: PeaceView = { ...view, legitimacyOf: () => 70, familyOf: () => 'ELECTORAL' };
    const weak: PeaceView = { ...view, legitimacyOf: () => 30, familyOf: () => 'ELECTORAL' };
    const decree: PeaceView = { ...view, legitimacyOf: () => 30, familyOf: () => 'CLOSED' };
    ok(ratifies('UKR', harsh, strong).passed, 'a strong government carries a hard treaty');
    ok(!ratifies('UKR', harsh, weak).passed, 'a weak one cannot');
    ok(ratifies(harsh.winner!, harsh, weak).passed, 'but a weak one may always take what it is given');
    ok(ratifies('UKR', harsh, decree).passed, 'and an autocracy does not have to ask');

    // ...and there is a treaty NO parliament will carry. A settlement that
    // hands over the ground, the money and the argument is a surrender, and a
    // government that has to face voters cannot sign one at any level of
    // support. Which is exactly why the autocracies are the ones that do.
    ok(!ratifies('UKR', total, strong).passed, 'no parliament ratifies an unconditional surrender');
    ok(ratifies('UKR', total, decree).passed, 'and a decree signs it anyway');

    // The bar MOVES with the terms, which is what makes conceding at the table
    // a decision rather than a formality.
    const middling: PeaceView = { ...view, legitimacyOf: () => 50, familyOf: () => 'ELECTORAL' };
    ok(
      ratifies('UKR', mild, middling).passed && !ratifies('UKR', total, middling).passed,
      'the same parliament passes the treaty it can live with and rejects the one it cannot',
    );
    // ...and a government that gave nothing away can always sign, whatever
    // shape it is in. A country cannot be too weakened by a war to end it.
    ok(ratifies('UKR', fought, weak).passed, 'and a beaten government can always sign what it fought to');
  }
  return true;
}
