/**
 * ============================================================================
 *  AETHERION — BILATERAL TRADE AND TARIFFS  (GDD Ch.11)
 * ============================================================================
 *  The world had a MARKET but no TRADE. `sim/market` priced what every nation
 *  digs up and what it burns, and swung its terms of trade accordingly — but
 *  against an anonymous world. Nobody traded with anybody in particular.
 *
 *  Which left a hole exactly where the chapter says the game is: civilian trade
 *  "creates the dependency webs that define **who can sanction whom, who needs
 *  whom, and where the real leverage lies**." Without those webs, three
 *  separate systems were guessing:
 *
 *    economyStore.tradeMultFor   priced a sanction by the partner's GDP — so
 *                                sanctioning a country you have never traded
 *                                with cost you exactly as much as losing your
 *                                largest supplier
 *    sim/dialogue.compliance     said so in a comment: its DEPENDENCY term
 *                                "stands in for bilateral trade (Ch.11 does not
 *                                exist yet)"
 *    the Trade Network panel     listed treaties, not trade
 *
 *  This file replaces the guess with a GRAVITY MODEL, which is the standard
 *  empirical model of bilateral trade and needs no data this game does not
 *  already hold: what each nation sells (`resourceTotals` at today's prices),
 *  what it needs (`market.intensity` against its GDP), and how far apart they
 *  are (`war.reachBetween`, off population-weighted centroids).
 *
 *  Supply is ALLOCATED, never invented: each seller's output is divided among
 *  buyers in proportion to their pull, so the world's sales equal the world's
 *  purchases exactly — the same identity `marketScale` already leans on.
 *
 *  ponytail: this is trade in AGGREGATE VALUE by the four resource categories,
 *  not GDD 11.1–11.3's commodity list. Wheat, fertiliser, LNG and lithography
 *  machines are one number here. The chapter's per-commodity effects are what
 *  need the missing systems, not the trade: "import shock → POP food access →
 *  ASoL → militancy" is Ch.13, fertiliser's yield multiplier is Ch.14's
 *  industry chain, and pipeline-locked gas contracts are Ch.18's supply lines.
 *  What ships here is the layer all three of those would sit on.
 */

/** GDD 11.3's civilian technology, and everything else a factory makes.
 *
 *  Commodity trade alone made a manufacturing economy look like a pure
 *  importer: measured, Germany sold $16B and bought $268B, because the model
 *  only traded what a country DIGS UP. That is a true statement about
 *  commodities and a false one about trade, and it is false in exactly the
 *  place the chapter cares about — 11.3 puts telecoms equipment, satellites,
 *  reactors, pharmaceuticals and machine tools at the centre of the dependency
 *  web, and none of them come out of the ground.
 *
 *  So there is a fifth flow with no deposits behind it: a nation SUPPLIES
 *  manufactures in proportion to its output and its development, and DEMANDS
 *  them in proportion to its output alone. Rich countries are net exporters of
 *  them and poor countries net importers, which is the actual shape of world
 *  trade and needs no data this game does not already hold. */
export const MANUFACTURES = {
  /** Share of GDP a nation buys in manufactured goods and civilian technology. */
  demandShare: 0.09,
  /** ...and the share it can SELL, which is the same figure scaled by how
   *  developed it is. At dev 0 a country makes nothing anybody else wants; at
   *  dev 1 it makes about twice what it consumes. */
  supplyShare: 0.19,
  /** Development below this sells nothing: there is a threshold under which an
   *  economy is an assembler of imports rather than an exporter of them. */
  supplyFloor: 0.25,
} as const;

export const TRADE_MODEL = {
  /* -- THE GRAVITY MODEL --------------------------------------------------
   * flow(a→b, category) ∝ supply_a(cat) × demand_b(cat) × friction(a,b),
   * normalised across buyers so a seller's output is exactly allocated. */
  gravity: {
    /** How fast trade falls off with distance. Reach is in
     *  `WAR_RULES.projectionRange` units, where neighbours sit at 0.1–0.3 and
     *  opposite sides of the world at 2+. The exponent is what makes Canada's
     *  largest partner the United States rather than China. */
    distanceDecay: 1.35,
    /** Distance never divides by zero, and a shared border is not a shared
     *  warehouse. */
    minReach: 0.12,

    /** Institutions move trade, which is most of why they exist. A shared
     *  economic bloc is worth more than a bilateral agreement because it is
     *  a bilateral agreement with everybody at once. */
    treatyPull: 1.6,
    blocPull: 2.2,

    /** ...and hostility stops it. A war ends trade outright; the residue is
     *  smuggling and third parties, not commerce.
     *
     *  These are BARRIERS, not pulls, and the difference is the same one
     *  tariffs needed: an institution REDIRECTS trade — a seller shut out of one
     *  market sends its goods to another and the total still moves — while a
     *  sanction DESTROYS it. Applied to the allocation rather than to the
     *  weights, so an embargoed state actually goes short instead of being
     *  quietly topped up by whoever is left. */
    sanctionBarrier: 0.45,
    embargoBarrier: 0.12,
    severedBarrier: 0.5,
    warBarrier: 0.03,

    /** Rounds of two-sided balancing (iterative proportional fitting).
     *
     *  A gravity model that allocates each seller's output and stops has only
     *  matched ONE margin, and measured, that is badly wrong: sellers ship to
     *  whoever is nearest, so a large economy far from the world's suppliers
     *  simply starves. The United States came out with a 59% supply shortfall
     *  and Australia 55% — both of them major exporters — which would have put
     *  the two of them in permanent food riots.
     *
     *  Scaling rows and columns alternately converges on flows that satisfy
     *  both margins. Three rounds gets the residual under a percent, and the
     *  cost is three extra passes over a matrix that rebuilds once a month. */
    balanceRounds: 3,

    /** Partners kept per nation. The tail of a gravity model is a very long
     *  list of very small numbers, and nothing in this game asks about a
     *  partner that carries 0.4% of your imports. */
    partnersKept: 10,
  },

  /* -- TARIFFS (GDD Ch.11, and the Phase-1 milestone that names them) ------ */
  tariff: {
    /** The band a player can set on one partner. Above the ceiling it is not a
     *  tariff, it is an embargo, and there is already an action for that. */
    max: 0.35,
    step: 0.05,

    /** How much trade a tariff destroys, per point of tariff. Above 1 the
     *  tariff is self-defeating at the margin — which is the honest shape:
     *  import-demand elasticities are empirically well above 1, so the flow
     *  falls faster than the rate rises and revenue peaks short of the ceiling.
     *
     *  Revenue is r·(1 − e·r), which peaks at r = 1/(2e). At the first value
     *  tried, 1.4, that put the peak at 35.7% — a hair OUTSIDE a band capped at
     *  35%, so "set it as high as it goes" was always right and the lever had
     *  one useful setting. The self-check caught it before the slice shipped,
     *  which is the whole reason a lever sold as a revenue lever has to prove
     *  its maximum is reachable. At 2.0 the peak sits at 25%, with real ground
     *  on both sides of it. */
    elasticity: 2.0,

    /** Tariff revenue is levied on what still crosses the border, and only the
     *  state's share of it reaches the treasury — the rest is absorbed in
     *  margins and evasion. */
    collection: 0.72,

    /** What raising one costs with the partner, per point of tariff. */
    opinionPerPoint: -30,

    /** RETALIATION. The partner answers in kind, up to a share of what was
     *  levied on it — not the whole, because matching exactly is an escalation
     *  and most states stop short of one. Checked on the trade pass. */
    retaliationShare: 0.8,
    /** ...but only if it is worth answering. A tariff on a partner that buys
     *  nothing from you is a gesture nobody responds to. */
    retaliationFloor: 0.03,
  },

  /** How often the trade pass runs, in game-days. Trade patterns move with
   *  prices, tariffs and wars, and none of those turn on a Tuesday. */
  everyDays: 30,
} as const;
