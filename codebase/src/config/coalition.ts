/**
 * ============================================================================
 *  AETHERION — COALITION WARFARE  (GDD Ch.05, who else fights)
 * ============================================================================
 *  Wars in this simulation have been strictly bilateral: two countries, one
 *  front, and a world that watched. Estonia could be invaded and the thirty-one
 *  other members of NATO would file a dispatch about it.
 *
 *  Three beliefs are built into these numbers:
 *
 *    ALLIANCES ARE DEFENSIVE. Nobody is BOUND to an aggressor. A mutual
 *    defence pact obliges you when your partner is attacked and obliges you to
 *    nothing when your partner attacks — which is why the entry passes below
 *    only ever produce an obligation on the defender's side. Fighting
 *    ALONGSIDE an aggressor is a choice, and it is scored as one.
 *
 *    BREAKING A PACT COSTS MORE THAN LOSING A WAR. A state that stands aside
 *    when it was bound to fight is not trusted again for a generation, by
 *    anyone — not only by the partner it failed. That is the whole value of a
 *    treaty and the model has to price it, or every AI abandons every ally the
 *    moment the arithmetic turns.
 *
 *    NOBODY JOINS A LOST WAR. The third pass exists because the first two
 *    would march every ally into a hopeless one. A state facing overwhelming
 *    odds invokes the clause its treaty gave it for exactly this, and pays the
 *    small price rather than the large one.
 */
export const COALITION = {
  /** The GDD spreads entry over three daily ticks to avoid a frame spike, and
   *  the staging is also the MODEL: obligation is instant, interest takes a
   *  day to argue, and nerve is decided last, once everyone can see the shape
   *  of the coalition. Day 0 is the declaration itself. */
  passes: {
    /** Treaty obligation: who is BOUND. */
    obligation: 0,
    /** Strategic interest: who WANTS in. */
    interest: 1,
    /** Coalition balance: who DARES, now that the sides are visible. */
    nerve: 2,
  },

  /** How many powers may be evaluated for one war. The world has ~103 that
   *  conduct a foreign policy at all; this bounds the worst case and is well
   *  clear of any real coalition. */
  maxCandidates: 120,

  /* ---- pass 1: obligation ---------------------------------------------- */
  /** A shared MILITARY bloc is a mutual defence pact — NATO Article 5, the
   *  CSTO's Article 4. An economic or political bloc is not, whatever its
   *  members say at the time.
   *
   *  BILATERAL defence treaties bind too — `blocs.json` `defencePacts`, the
   *  US guarantees to Japan, Korea, the Philippines and Australia. Measured
   *  without them, a 40-year probe rated a Chinese invasion of the Philippines
   *  at 44:1 with nobody bound to intervene, and North Korea's nuclear
   *  doctrine (config/nuclear) saw no umbrella over Seoul or Tokyo. */
  bindingBlocKinds: ['military'] as readonly string[],

  /* ---- pass 2: interest ------------------------------------------------- */
  interest: {
    /** Opinion of the belligerent below which a state is willing to fight it,
     *  given a reason. Deliberately at the hostile end: a state that merely
     *  dislikes you does not send an army. */
    hostileEnough: -45,
    /** Opinion of the belligerent above which a state will fight FOR it. */
    friendlyEnough: 55,
    /** Kin or brothers in faith of the one attacked, against strangers: from this difference in kinship (0 to 1). */
    kinFrom: 0.35,
    /** A war beyond this reach (in `WAR_RULES.projectionRange` units) is
     *  somebody else's problem, for an ally as much as for an aggressor. */
    reachLimit: 1.5,
    /** Countries no treaty calls that join one side of one war: the nearest few. The rest of the world takes a stand with words, trade and sanctions. */
    volunteers: 4,
    /** A non-aggression pact with a belligerent bars joining against them.
     *  It is a smaller promise than an alliance and it still means something. */
    napBinds: true,
  },

  /* ---- pass 3: nerve ---------------------------------------------------- */
  /** Coalition power ratio against you, above which even a bound ally invokes
   *  its defensive clause and stays home. The GDD's 3:1. */
  hopelessRatio: 3,
  /** Below this ratio in your favour, an UNBOUND state that merely wanted to
   *  join thinks better of it. Volunteering is a luxury; a fair fight is not
   *  enough to buy in. */
  volunteerRatio: 1.25,

  /* ---- the Ally Honor System (5.3) -------------------------------------- */
  honor: {
    /** What the world thinks of a state that was bound and stayed home. Paid
     *  to EVERY treaty partner and every partner in a binding bloc, not only
     *  to the one it failed — that is what makes it a reputation and not a
     *  quarrel. */
    betrayal: -15,
    /** And to the partner it actually abandoned, on top. */
    abandoned: -25,
    /** Invoking a VALID defensive clause — the war was hopeless, or plainly
     *  offensive — preserves the relationship at this cost instead. */
    clauseInvoked: -10,
    /** A bound state whose opinion of the partner it must defend is below
     *  this — AND which has no quarrel of its own with the aggressor — stays
     *  home. Having had a valid obligation and no clause to invoke, that is a
     *  betrayal, and it is the ONLY route to one.
     *
     *  Set at neutral on purpose. Bloc partners start well above it, so this
     *  fires on the pact that is a pact in name only: an alliance the years
     *  have hollowed out, tested at the one moment it was supposed to matter.
     *  A model where allies desert on a coin-flip would make the honour
     *  penalty meaningless by making it ordinary.
     *
     *  An earlier version paired this with "and the war looks losable", which
     *  read well and was unreachable: the hopeless test judges the ALLIANCE,
     *  and a strong alliance never looks losable, so no NATO member could ever
     *  desert. Desertion is not arithmetic — it is being asked to fight for
     *  someone you do not care about, against someone you have nothing
     *  against. */
    reluctanceOpinion: 0,
    /** What joining earns you with the side you joined. */
    gratitude: 25,
    /** And what it costs you with the side you joined against. */
    enmity: -25,
  },

  /** An ally's war is not an existential one. Its people feel the war at this
   *  share of what the principal's people feel — the same weariness model
   *  (sim/war.wearinessOf), scaled, because an expeditionary war and a war of
   *  survival are not the same thing to live through. */
  allyWearinessShare: 0.45,

  /* ---- sanctions are coalition actions (5.2) ---------------------------- */
  /** The critical realism fix of GDD v3.0: an asset freeze is not an automatic
   *  global response, it is something a COALITION does. `globalSupport` is the
   *  aggressor's share of world output once every belligerent and bloc partner
   *  is counted; the bands below say how much of the world moves against it. */
  sanctions: {
    /** Aggressor support below this: the world isolates it. */
    isolated: 0.3,
    /** Below this: a smaller opposing bloc sanctions; institutions are split. */
    split: 0.5,
    /** Below this: only core enemies sanction. */
    core: 0.7,
    /** Above `core`, the aggressor holds the mandate and effectively nobody
     *  sanctions it — the band the old model could not represent at all. */

    /** How much a war of aggression adds to the appetite for sanctioning the
     *  aggressor, at full pressure. Large enough to move a merely COOL state to
     *  act — which is the point: before this, sanctions needed a bilateral
     *  grudge, so a war of aggression against a third party produced no
     *  economic response from anyone at all. */
    warBoost: 90,
  },
} as const;
