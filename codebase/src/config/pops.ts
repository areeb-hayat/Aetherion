/**
 * ============================================================================
 *  AETHERION — THE POPULATION SYSTEM  (GDD Ch.13)
 * ============================================================================
 *  The chapter opens with a chain: **"ASoL vs ESoL gap drives militancy;
 *  militancy drives unrest; unrest drives insurgency or revolution."** The game
 *  had the last two links and neither of the first two. Unrest was a single
 *  number summed from national pressures, which answered *how angry* a province
 *  was and never *who*, and "who" is the whole of domestic politics: a food
 *  shock and a purge and an austerity programme all read as the same +8, and
 *  the answer to each of them is different.
 *
 *  So this file adds the missing half of the chain. Eight classes, each with
 *  what it EXPECTS and what it is GETTING, and the gap between the two is its
 *  militancy. What each class expects and what moves it are GDD 13.1's own
 *  columns — the table's "Key Sensitivity" is literally the weights below.
 *
 *  THREE THINGS IT PAYS FOR, none of which existed:
 *
 *    STRIKES        GDD 21's >60 stage and Phase 3's own validation case:
 *                   "drop food imports → militancy rises within 3 months →
 *                   strike fires above threshold". Now literally true, and
 *                   reachable through Ch.11's supply shortfall.
 *    THE BARRACKS   Ch.21's coup pressure ran on a scalar "loyalty". The
 *                   officers are a CLASS with their own grievances — military
 *                   pay, and a war going badly — and now it runs on those.
 *    THE BALLOT     GDD 13.1 gives each class a "Political Leverage" column and
 *                   Phase 3 names "Interest Group Clout vote allocation". An
 *                   election is now decided by whom the government has kept
 *                   happy, weighted by who actually votes under this
 *                   constitution.
 *
 *  ponytail: POPs are NATIONAL here, not per-province as GDD 13 describes them.
 *  A province-level class array needs province-level economics — employment and
 *  output by sector — and the ETL produces population, area and deposits. Every
 *  province of a nation would hold the same eight numbers, which is a data
 *  structure rather than a model. What IS local (development, infrastructure,
 *  occupation, hotspots, the war next door) already lives in `sim/unrest`, and
 *  the two compose: the classes say who is angry nationally, the province says
 *  where that lands.
 */

/** GDD 13.1's eight classes. */
export type PopClass =
  | 'LABOURERS'
  | 'FARMERS'
  | 'CAPITALISTS'
  | 'BUREAUCRATS'
  | 'OFFICERS'
  | 'INTELLIGENTSIA'
  | 'OLIGARCHS'
  | 'CLERGY';

export const POP_CLASSES: readonly PopClass[] = [
  'LABOURERS',
  'FARMERS',
  'CAPITALISTS',
  'BUREAUCRATS',
  'OFFICERS',
  'INTELLIGENTSIA',
  'OLIGARCHS',
  'CLERGY',
];

export const POP_LABEL: Record<PopClass, string> = {
  LABOURERS: 'Labourers',
  FARMERS: 'Farmers',
  CAPITALISTS: 'Capitalists',
  BUREAUCRATS: 'Bureaucrats',
  OFFICERS: 'Military officers',
  INTELLIGENTSIA: 'Intelligentsia',
  OLIGARCHS: 'Oligarchs',
  CLERGY: 'Clergy',
};

/** What each class is FOR, in the plainest words that are still accurate — the
 *  panel shows these, and a player should never have to guess why a class is
 *  angry. */
export const POP_ABOUT: Record<PopClass, string> = {
  LABOURERS: 'Wages, food prices and working conditions. They can stop the factories.',
  FARMERS: 'Food prices and the land. Conservative, rural, and the largest class in a poor country.',
  CAPITALISTS: 'Corporate taxes, regulation and stability. They fund the parties.',
  BUREAUCRATS: 'Salaries and institutional standing. The state runs through them.',
  OFFICERS: 'Military spending, promotions and how the war is going. They can take the capital.',
  INTELLIGENTSIA: 'Academic freedom, censorship and research money. Where dissent starts.',
  OLIGARCHS: 'Asset protection and political immunity. They leave when threatened.',
  CLERGY: 'Religious standing against secular law. They can move the countryside.',
};

export const POPS = {
  /* -- WHO LIVES HERE -----------------------------------------------------
   * Class shares are a function of DEVELOPMENT, which is the one structural
   * variable this game holds for every nation. It is also the right one: the
   * shift from farmers to labourers to an educated service class IS what
   * development means, and no other input is needed to get its shape right.
   *
   * Each entry is the class's share of the population at dev 0 and at dev 1,
   * interpolated between. They are normalised at use, so these are proportions
   * rather than a budget that must sum exactly. */
  share: {
    FARMERS: { poor: 0.5, rich: 0.03 },
    LABOURERS: { poor: 0.26, rich: 0.52 },
    CLERGY: { poor: 0.08, rich: 0.02 },
    BUREAUCRATS: { poor: 0.05, rich: 0.14 },
    INTELLIGENTSIA: { poor: 0.03, rich: 0.19 },
    CAPITALISTS: { poor: 0.02, rich: 0.07 },
    OFFICERS: { poor: 0.05, rich: 0.02 },
    OLIGARCHS: { poor: 0.01, rich: 0.01 },
  } as Record<PopClass, { poor: number; rich: number }>,

  /* -- WHAT THEY EXPECT (ESoL) --------------------------------------------
   * Expectations are relative, which is the entire point of modelling them
   * separately from conditions. A class in a developed country expects a
   * developed country's life; the same class in a poor one does not, and a
   * model without that says every poor country is in permanent revolt.
   *
   * `base` is subsistence — what anybody expects anywhere, and so nearly the
   * same for everyone. `devSlope` is how much of the country's development the
   * class expects to see in its OWN life, and that is where they differ.
   *
   * Measured: the first version gave the elites a high BASE instead, on the
   * reasoning that an oligarch expects a great deal. The result was that the
   * oligarchs were the angriest class in every poor country on the board — an
   * elite that expects a rich country's life and lives in a poor one is, by
   * that arithmetic, permanently in revolt. It is the wrong reading of how
   * expectations form: people take their station from what they have, and an
   * oligarch in a poor country is the richest person in it. What the elites
   * genuinely expect is ALL of any growth there is, which is a slope. */
  esol: {
    OLIGARCHS: { base: 20, devSlope: 78 },
    CAPITALISTS: { base: 20, devSlope: 72 },
    INTELLIGENTSIA: { base: 28, devSlope: 66 },
    BUREAUCRATS: { base: 26, devSlope: 62 },
    OFFICERS: { base: 26, devSlope: 58 },
    LABOURERS: { base: 28, devSlope: 55 },
    FARMERS: { base: 25, devSlope: 45 },
    CLERGY: { base: 26, devSlope: 40 },
  } as Record<PopClass, { base: number; devSlope: number }>,

  /** ...and what they actually GET before anything goes wrong: the country's
   *  development, distributed. `capture` is the class's share of it relative to
   *  an even split — the oligarchs take more than their number, the farmers
   *  less, and that gap is why the same country can be comfortable and furious
   *  at once. */
  capture: {
    OLIGARCHS: 1.9,
    CAPITALISTS: 1.55,
    BUREAUCRATS: 1.12,
    OFFICERS: 1.1,
    INTELLIGENTSIA: 1.05,
    CLERGY: 0.9,
    LABOURERS: 0.85,
    FARMERS: 0.7,
  } as Record<PopClass, number>,

  /** ENGEL'S LAW: the poorer a household, the more of its budget is food. A
   *  lost import of fuel or manufactures lowers a class's standard of living in
   *  proportion to the NON-food part of what it lives on — so it bites the
   *  comfortable classes' ASoL harder, while hunger (`foodShock`) bites the
   *  poor. That split is the whole reason there are two routes.
   *
   *  Anchored on measured national food shares of consumer spending (USDA ERS,
   *  2022): Nigeria 59%, the United States 6.7%. Each is placed at the
   *  population-weighted ASoL this model gives that country at campaign start
   *  — measured by `pnpm check`, not chosen — and interpolated between. */
  engel: {
    poor: { asol: 20.5, foodShare: 0.59 },
    rich: { asol: 86.7, foodShare: 0.067 },
  },

  /* -- WHAT MOVES THEM ----------------------------------------------------
   * GDD 13.1's "Key Sensitivity" column, as weights on the pressures this game
   * actually computes. A zero means the pressure genuinely does not reach that
   * class, and those zeros are the model: an oligarch does not feel a food
   * shock, and a farmer does not feel a purge of the officer corps. */
  sensitivity: {
    /** HUNGER: the share of the nation's food that did not arrive (Ch.11,
     *  `importShock` on AGRICULTURE). GDD 11.1: "POP food access drops → ASoL
     *  falls → militancy spikes within 2 months." Food is its own term rather
     *  than a slice of the standard of living because calories do not scale
     *  with income — losing a third of your bread is not a third poorer, it is
     *  hungry. The class that eats its own harvest is hurt least, and an
     *  oligarch buys at any price. Every OTHER import lost arrives through
     *  ASoL instead; see `engel`. */
    foodShock: {
      LABOURERS: 50,
      FARMERS: 21,
      CLERGY: 32,
      BUREAUCRATS: 24,
      INTELLIGENTSIA: 21,
      OFFICERS: 18,
      CAPITALISTS: 12,
      OLIGARCHS: 0,
    } as Record<PopClass, number>,

    /** Extraction without services. Falls hardest on those who cannot avoid it. */
    taxStrain: {
      LABOURERS: 16,
      FARMERS: 18,
      CAPITALISTS: 26,
      BUREAUCRATS: 4,
      INTELLIGENTSIA: 10,
      OFFICERS: 4,
      OLIGARCHS: 22,
      CLERGY: 8,
    } as Record<PopClass, number>,

    /** IMF conditionality and an empty treasury: salaries and welfare first. */
    austerity: {
      BUREAUCRATS: 30,
      LABOURERS: 24,
      OFFICERS: 20,
      FARMERS: 14,
      INTELLIGENTSIA: 18,
      CLERGY: 10,
      CAPITALISTS: 6,
      OLIGARCHS: 2,
    } as Record<PopClass, number>,

    /** The grind of a war, felt at home. */
    warWeariness: {
      LABOURERS: 22,
      FARMERS: 20,
      CLERGY: 18,
      INTELLIGENTSIA: 24,
      BUREAUCRATS: 12,
      CAPITALISTS: 10,
      OLIGARCHS: 4,
      // NOT the officers. A war is what they are for — what moves them is
      // whether it is being WON, which is `warPerformance` below and is the
      // asymmetry GDD 13.1 names in their row.
      OFFICERS: 0,
    } as Record<PopClass, number>,

    /** How the war is GOING, per unit of front against them (0..1). The one
     *  pressure that is almost entirely the officers'. */
    warPerformance: {
      OFFICERS: 46,
      BUREAUCRATS: 8,
      INTELLIGENTSIA: 6,
      LABOURERS: 4,
      FARMERS: 4,
      CLERGY: 4,
      CAPITALISTS: 4,
      OLIGARCHS: 0,
    } as Record<PopClass, number>,

    /** A purge of the officer corps (Ch.21's second emergency lever). It buys
     *  loyalty by terrifying the people it does not remove, and everyone who
     *  works for the state watches. */
    /** FOREIGN DISINFORMATION (GDD 19.1: "boosts opposition POP radicalism"),
     *  as a share of the campaign's agitation reaching each class. Falls on
     *  the classes that read, argue and organise — the intelligentsia first —
     *  and hardly on those who own the media it runs through. */
    agitation: {
      INTELLIGENTSIA: 1,
      LABOURERS: 0.7,
      CLERGY: 0.6,
      FARMERS: 0.5,
      BUREAUCRATS: 0.3,
      CAPITALISTS: 0.3,
      OFFICERS: 0.3,
      OLIGARCHS: 0.1,
    } as Record<PopClass, number>,

    purge: {
      OFFICERS: 40,
      BUREAUCRATS: 30,
      INTELLIGENTSIA: 26,
      OLIGARCHS: 20,
      CAPITALISTS: 12,
      CLERGY: 8,
      LABOURERS: 4,
      FARMERS: 2,
    } as Record<PopClass, number>,

    /** Governance grievance from the archetype in power — `POLITICS.unrest.
     *  govUnrest`, felt where it lands. Censorship is the intelligentsia's
     *  quarrel and secular law is the clergy's. */
    governance: {
      INTELLIGENTSIA: 1.5,
      CLERGY: 1.3,
      LABOURERS: 1.0,
      FARMERS: 0.8,
      BUREAUCRATS: 0.5,
      CAPITALISTS: 0.5,
      OFFICERS: 0.3,
      OLIGARCHS: 0.2,
    } as Record<PopClass, number>,
  },

  /* -- WHAT THEY CAN DO ABOUT IT ------------------------------------------ */

  /** GDD 13.1's "Political Leverage", by what kind of government has to listen.
   *  A democracy answers to whoever votes; a junta answers to whoever is armed;
   *  a hybrid regime answers to both and satisfies neither. These are the
   *  Interest Group Clout weights GDD Phase 3 names. */
  clout: {
    ELECTORAL: {
      LABOURERS: 0.33,
      FARMERS: 0.18,
      INTELLIGENTSIA: 0.13,
      BUREAUCRATS: 0.1,
      CAPITALISTS: 0.11,
      CLERGY: 0.08,
      OFFICERS: 0.04,
      OLIGARCHS: 0.03,
    },
    HYBRID: {
      LABOURERS: 0.2,
      FARMERS: 0.12,
      INTELLIGENTSIA: 0.07,
      BUREAUCRATS: 0.16,
      CAPITALISTS: 0.12,
      CLERGY: 0.08,
      OFFICERS: 0.14,
      OLIGARCHS: 0.11,
    },
    CLOSED: {
      LABOURERS: 0.08,
      FARMERS: 0.05,
      INTELLIGENTSIA: 0.04,
      BUREAUCRATS: 0.2,
      CAPITALISTS: 0.09,
      CLERGY: 0.09,
      OFFICERS: 0.29,
      OLIGARCHS: 0.16,
    },
  } as Record<'ELECTORAL' | 'HYBRID' | 'CLOSED', Record<PopClass, number>>,

  /* -- GDD 21's ESCALATION LADDER, by militancy --------------------------- */
  ladder: {
    /** "Peaceful Protests > 40 — minor efficiency loss (−5% tax generation)." */
    protest: 40,
    /** "General Strikes > 60 — factories halt; trade routes severed." */
    strike: 60,
    /** "Armed Insurgency > 75." Kept as the chapter's number; what actually
     *  tips a province is still `POLITICS.unrest.insurgencyThreshold`, which is
     *  where the LOCAL conditions are — see the ceiling in this file's header. */
    insurgency: 75,
  },

  /** What a strike costs, at the top of the band. GDD 21 says factories halt
   *  and trade routes through the province are severed; here that is a cut to
   *  the revenue the state can actually collect, scaled by how much of the
   *  workforce is out. */
  strikeRevenueLoss: 0.22,
  /** ...and protests, at their milder stage — the chapter's own −5%. */
  protestRevenueLoss: 0.05,

  /** How much a class's grievance shows up as province unrest. The province
   *  model already carries the STRUCTURAL pressures; what the classes add is
   *  the part it cannot see — a specific group being squeezed in a specific
   *  way. So only the excess above `unrestFloor` reaches it, which is zero for
   *  an ordinary country and is the whole point: this term exists to make a
   *  food shock or a purge visible where a flat sum would average it away. */
  unrestFloor: 48,
  unrestWeight: 0.3,
  unrestMax: 12,
  /** Grievances add up ever more slowly: past `knee` points each further one counts for `share` of one. */
  soften: { knee: 18, share: 0.5 },
  /** How much of a stopped food import is felt while the stores still feed everybody: dearer bread, not hunger. */
  dearBread: 0.7,

  /** How far a gap in standards of living turns into anger. One point of
   *  militancy per point of unmet expectation is the natural scale, and the
   *  pressures above are already in militancy points. */
  gapToMilitancy: 1,
} as const;
