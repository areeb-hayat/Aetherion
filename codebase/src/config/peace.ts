/**
 * ============================================================================
 *  AETHERION — THE PEACE PROCESS  (GDD Ch.28)
 * ============================================================================
 *  "Wars do not end with a single handshake." They did here. `makePeace` was
 *  one function that decided the border, the bill, the grudge and the truce in
 *  a single instant, and `agreeCeasefire` — the only way a player could end a
 *  war at all — went straight through it. A ceasefire WAS the peace.
 *
 *  This file makes peace a PROCESS with state, which changes one thing above
 *  all others: **doing nothing no longer produces a settlement.** Two exhausted
 *  armies that never opened talks now get a FROZEN CONFLICT (GDD 28.8) — the
 *  guns stop, nothing is agreed, both sides keep their claim and their casus
 *  belli, and it can reignite. A real peace has to be negotiated, and it can
 *  fail at four separate points on the way.
 *
 *  THE STAGES SHIPPED, and the one that is not:
 *
 *    1 CONTACT        who opens talks, and how, without looking beaten
 *    – (humanitarian pause — see the ceiling below)
 *    3 CEASEFIRE      the front FREEZES; stability decays; it can collapse
 *    4 FRAMEWORK      the tracks are negotiated, or they deadlock
 *    5 RATIFICATION   by government type — GDD 28.6, on Ch.21's legitimacy
 *    6 NORMALIZATION  reparations in instalments; relations recovering
 *
 *  ponytail: GDD 28.3's HUMANITARIAN PAUSE is skipped, not forgotten. Every
 *  one of its four mechanisms — prisoner exchange, humanitarian corridors,
 *  medical resupply, body repatriation — acts on captured UNITS or on civilian
 *  POPs in a named province. This simulation has neither: `sim/military` holds
 *  aggregate strength, not units on a map, and Ch.13's POP system is unbuilt.
 *  Shipping the stage would mean shipping a delay with a label on it. The same
 *  goes for GDD 28.5's SECURITY GUARANTEES track (demilitarized zones and force
 *  caps need deployable forces to exclude) and its PRISONERS track. The
 *  pipeline is shaped to take all of them.
 */

/** The stages a war passes through on its way to a treaty. Numbered as the
 *  chapter numbers them, with 2 absent — see the ceiling above. */
export type PeaceStage = 'CONTACT' | 'CEASEFIRE' | 'FRAMEWORK' | 'RATIFICATION' | 'NORMALIZATION';

/** The parallel tracks of GDD 28.5, reduced to the three this simulation can
 *  actually settle. Each must close before a treaty can be drafted. */
export type Track = 'TERRITORY' | 'REPARATIONS' | 'RECOGNITION';

export const TRACKS: readonly Track[] = ['TERRITORY', 'REPARATIONS', 'RECOGNITION'];

/** How contact was made (GDD 28.2). Not decoration: the channel decides how
 *  stable the ceasefire that follows is, and what asking cost. */
export type Channel = 'MEDIATOR' | 'ALLY_RELAY' | 'BACKCHANNEL' | 'PUBLIC';

export const PEACE = {
  /* -- STAGE 1: CONTACT (GDD 28.2) ---------------------------------------
   * "Neither side wants to appear weak by asking for talks first." */
  contact: {
    /** Neither side will even signal before the war has cost them this much.
     *  Below it there is nothing to talk about: the side that is winning wants
     *  to go on winning and the side that is losing has not yet lost. */
    minExhaustion: 0.25,
    /** ...unless the front has gone badly enough that it is obvious. A state
     *  being overrun talks early, whatever it has spent. */
    desperateFront: -45,

    /** How long a signal stands before it is a refusal. */
    windowDays: 45,

    /** What asking COSTS, by channel. A mediator or an ally relay is deniable;
     *  a public statement is the one that admits in front of everybody that you
     *  want to stop, and the world prices it. */
    standing: { MEDIATOR: 0, ALLY_RELAY: 0, BACKCHANNEL: 0, PUBLIC: -6 } as Record<Channel, number>,

    /** A mediator must be neutral in THIS war and on speaking terms with both
     *  sides. Below this opinion of either belligerent, nobody would take its
     *  call. */
    mediatorOpinion: 5,
  },

  /* -- STAGE 3: PRELIMINARY CEASEFIRE (GDD 28.4, 6.3) --------------------
   * The front freezes. This is mechanically enforced: `tickWars` does not
   * advance a war whose pipeline has reached this stage. */
  ceasefire: {
    /** Terms a ceasefire is signed for, in days — GDD 28.4's "7, 14, 30, 90".
     *  The shortest are below this model's daily resolution, so it signs the
     *  two that are not. */
    termDays: 90,

    /** GDD 6.3's STABILITY SCORE, 0..1 — the clock the whole process runs
     *  against: talk fast or go back to fighting.
     *
     *  The chapter's sentence is precise and it is the model: stability "decays
     *  each day THE UNDERLYING GRIEVANCES REMAIN UNRESOLVED". So the rate is
     *  scaled by how much is still unresolved, and a negotiation that is
     *  settling its tracks slows its own clock down.
     *
     *  This replaced a flat rate plus a lump credit for each track closed, and
     *  measurement is why. At a flat rate the stability clock and the
     *  negotiation clock were the same length — sixteen passes each — so
     *  whether a war ended in a treaty or in a collapse came down to rounding.
     *  Twelve ceasefires produced one treaty and fourteen collapses. Under the
     *  chapter's own rule a process that is working does not fall over and a
     *  deadlocked one does, which is the distinction that was missing. */
    stabilityPerDay: 0.011,
    /** A monitored ceasefire decays slower — GDD 28.4's monitoring mechanism,
     *  which is what a mediator is FOR. */
    monitoredDecay: 0.55,

    /** Below this the ceasefire collapses and the war resumes. */
    collapseAt: 0,
    /** What a collapse costs the side that let it lapse, with every capital. */
    collapseStanding: -14,

    /** Exhaustion recovers while the guns are quiet — faster than the peacetime
     *  rate, because a ceasefire is what a country uses to catch its breath.
     *  This is what makes a collapsed ceasefire dangerous: both sides come back
     *  to it with something left.
     *
     *  Measured down from 2.5. At 2.5 the ceasefire healed both parties out of
     *  wanting peace faster than the table could close a single track, and over
     *  forty years the world signed no treaties at all — every ceasefire ran its
     *  stability out and collapsed back into the war it had paused. The
     *  half-life of leverage cannot be shorter than the negotiation. (The other
     *  half of that fix is `Peace.pressure`, which is what the table actually
     *  runs on — see sim/peace.) */
    recoveryMult: 1.4,
  },

  /* -- STAGE 4: FRAMEWORK NEGOTIATION (GDD 28.5) -------------------------
   * Each track carries a GAP, 1 = the two positions are irreconcilable, 0 =
   * agreed. Gaps close under the pressure both sides are under. */
  framework: {
    /** A track at or below this is settled. Not zero: a negotiation that
     *  required both sides to want exactly the same thing would never close. */
    agreedAt: 0.12,

    /** How fast a gap closes per day at full pressure (mean exhaustion 1.0).
     *  At the ordinary exhaustion a war reaches — around 0.6 — that is roughly
     *  a season to settle three tracks, which is GDD 28.1's "weeks to months". */
    closePerDay: 0.014,
    /** Pressure below this closes nothing. Two sides that can still afford the
     *  war do not concede at the table; they go on fighting at the front, which
     *  is why deadlock exists.
     *
     *  It MUST sit below `contact.minExhaustion`, and measurement is what made
     *  that obvious: at 0.30 against a contact threshold of 0.25, every table
     *  the world ever set opened with less leverage than it needed to move, so
     *  the gaps sat exactly where they started until the stability ran out.
     *  Forty years, eight ceasefires, no treaties. A stage that cannot complete
     *  is not a stage. */
    pressureFloor: 0.22,
    /** What a negotiator's leverage loses per pass while the guns are quiet.
     *  A ceasefire does erode the urgency that produced it — but slowly, and
     *  not to nothing: the parties are negotiating against what the war has
     *  ALREADY cost and what resuming it would cost again, neither of which a
     *  quiet month undoes. */
    pressureDecay: 0.012,

    /** Talks that reach this without closing every track have DEADLOCKED, and
     *  GDD 28.1 is specific about what that does: it "returns to preliminary
     *  ceasefire stage, NOT war". The war does not resume — the process does. */
    deadlockDays: 240,
    /** ...and a deadlock costs stability, because a ceasefire that is visibly
     *  going nowhere is what people start shooting through. */
    deadlockStability: -0.25,

    /** THE OPENING POSITIONS. Each track's gap starts as a function of the war
     *  and closes from there.
     *
     *  TERRITORY is the hardest, and it is hardest when the front has MOVED:
     *  the two sides are arguing about ground one of them is standing on.
     *  A war still at the border has little to argue about. */
    territoryFromFront: 0.9,
    /** REPARATIONS scale with how one-sided the war was — a clear winner asks
     *  for more, and a loser with nothing to pay it with argues longer. */
    reparationsBase: 0.55,
    reparationsFromFront: 0.35,
    /** RECOGNITION — "winner demands recognition of gains; loser refuses" — is
     *  the cheapest of the three to settle when nothing changed hands, and near
     *  impossible when everything did. */
    recognitionBase: 0.4,
    recognitionFromFront: 0.5,

    /** CONCEDING a track: the player (or the AI) simply accepts the other
     *  side's position and the gap closes. It is not free — it settles that
     *  track ON THEIR TERMS, which the settlement then reflects. */
    concessionCost: { TERRITORY: 0.25, REPARATIONS: 0.35, RECOGNITION: 0.15 } as Record<Track, number>,
  },

  /* -- STAGE 5: RATIFICATION (GDD 28.6) ----------------------------------
   * "Ratification requirements depend on the governance type of each
   * signatory" — which is only a mechanic at all because Ch.21 shipped. */
  ratification: {
    /** How long the vote, the gatekeepers or the decree take. */
    days: 14,

    /** ELECTORAL: the treaty must pass a parliamentary vote, and the bar is one
     *  sentence — **a treaty needs as much legitimacy as it is humiliating,
     *  plus ten.** A failed vote sends the process back to Stage 4.
     *
     *  Which puts three outcomes exactly where they belong. An ordinary
     *  settlement needs almost nothing and any government can sign it. A
     *  punitive one needs a strong government, and a war-weary one will not
     *  have it. And an unconditional surrender — ground, money and the argument
     *  all handed over, scoring near 1 — needs a legitimacy near 100, which no
     *  government in this world has ever held. It cannot be ratified by anyone
     *  who has to face voters, which is precisely why the autocracies are the
     *  ones that sign them.
     *
     *  Measured: the first parametrisation (40 + 34·shame) was judging wartime
     *  governments at the lowest ebb the war itself had driven them to, and
     *  rejected half the treaties on the table for it — a government cannot be
     *  too weakened by a war to end it. */
    electoralFloor: 10,
    humiliationWeight: 100,

    /** HYBRID: "approval from key institutional gatekeepers". They are bought
     *  or they are not; below this the treaty stalls. */
    hybridFloor: 26,

    /** CLOSED: by decree, always — and fast. But "the leader's personal
     *  prestige is now tied to the treaty", so a humiliating one is carried as
     *  a standing legitimacy cost for a few years, which is the road to the
     *  coup GDD 28.6 says it accelerates. */
    decreeHumiliation: 26,
    decreeHumiliationYears: 4,

    /** A rejected treaty falls back to FRAMEWORK with the tracks reopened this
     *  far — a parliament that voted a settlement down has not voted the whole
     *  war back on. */
    rejectionReopen: 0.3,

    /** ...and the delegation comes back with a mandate: the side whose vote
     *  failed will not concede anything again. A parliament saying no is
     *  INFORMATION, and a model that ignored it produced exactly what ignoring
     *  it produces — the same treaty offered and voted down sixty-one times in
     *  forty years, because the negotiators kept conceding the track that had
     *  just sunk them. */
    hardensOnRejection: true,

    /** How many times a treaty can be sent back before the process itself is
     *  the thing that has failed. Two chances, then the talks are over and the
     *  war is still there. */
    maxRejections: 2,
  },

  /* -- STAGE 6: POST-WAR NORMALIZATION (GDD 28.7) ------------------------ */
  normalization: {
    /** Reparations are a SCHEDULE, not a cheque. GDD 28.7 runs its long-term
     *  schedule over "years 1–20"; this pays quarterly over a decade, which is
     *  long enough that an economic collapse in the paying nation can happen
     *  inside it and short enough to see the end of it in a campaign. */
    years: 10,
    everyDays: 90,

    /** A payment missed because the treasury is empty is a TREATY BREACH: the
     *  creditor may invoke the enforcement clause, and the relationship pays. */
    breachStanding: -20,
    /** ...and a breach hands the creditor back the grievance the treaty settled. */
    breachRestoresClaim: true,

    /** Relations recover across the whole schedule — "bilateral alignment
     *  begins recovering" — but only while it is being honoured. Per quarter. */
    thawPerPayment: 3,
  },

  /* -- 28.8: WARS THAT END WITHOUT A TREATY ------------------------------ */
  frozen: {
    /** "Both sides run out of economic runway simultaneously. Combat stops not
     *  by agreement but by mutual exhaustion. No ceasefire signed. No treaty."
     *
     *  This is now what happens when nobody opens talks, and it is the single
     *  change that gives the rest of this file teeth: before it, an exhausted
     *  war produced a clean settled peace for free.
     *
     *  "The most diplomatically unstable outcome — it creates a perpetual
     *  low-level tension modifier." Both sides keep their claim. */
    tension: -12,
    /** A frozen conflict can reignite, so the truce is a fraction of a real
     *  treaty's (`WAR_RULES.truceYears`). */
    truceShare: 0.25,
  },

  /** The pipeline's tick, in game-days. Slower than the war it is ending —
   *  negotiations move in weeks, and a daily pass would cost thirty times as
   *  much to say the same thing. */
  everyDays: 10,
} as const;
