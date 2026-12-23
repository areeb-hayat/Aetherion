/**
 * ============================================================================
 *  AETHERION — INTERNATIONAL ORGANISATIONS  (the UN, blocs, and clubs you found)
 * ============================================================================
 *  Everything tunable about collective decision-making, in one place. The
 *  numbers that are the real world's (five permanent members, nine votes of
 *  fifteen, two-thirds) are marked; the rest are modelling choices.
 */

/** UN Security Council: five permanent members with a veto (UN Charter art.27). */
export const UNSC = {
  permanent: ['USA', 'GBR', 'FRA', 'RUS', 'CHN'] as readonly string[],
  elected: 10,
  /** Elected seats turn over by this many each year: two-year terms. */
  turnoverPerYear: 5,
  /** Votes needed of the whole council (9 of 15). */
  votesNeeded: 9,
} as const;

/** How a body counts its votes. */
export type Rule =
  | 'MAJORITY' //       more yes than no
  | 'SUPERMAJORITY' //  two thirds of everyone voting, abstentions counted
  | 'CONSENSUS' //      no member votes no
  | 'COUNCIL' //        nine yes, no permanent member votes no
  | 'FOUNDER_VETO'; //  majority, and the founder does not vote no
export const RULE_LABEL: Record<Rule, string> = {
  MAJORITY: 'simple majority',
  SUPERMAJORITY: 'two-thirds majority',
  CONSENSUS: 'any member can block it',
  COUNCIL: 'nine votes and no veto',
  FOUNDER_VETO: 'majority, and the founder can block it',
};

export type Programme = 'MUTUAL_DEFENCE' | 'FREE_TRADE' | 'COORDINATED_SANCTIONS';
export const PROGRAMME_LABEL: Record<Programme, string> = {
  MUTUAL_DEFENCE: 'Mutual defence: an attack on one is an attack on all',
  FREE_TRADE: 'Free-trade area: members trade more with each other',
  COORDINATED_SANCTIONS: 'Coordinated sanctions: what the members vote, they impose',
};
export type OrgKind = 'DEFENCE' | 'ECONOMIC' | 'POLITICAL';

export type ResolutionKind =
  | 'SANCTION' //        impose sanctions on a target
  | 'CONDEMN' //         censure a target
  | 'CEASEFIRE' //       demand two belligerents stop
  | 'AUTHORISE_FORCE' // lawful grounds to fight a target
  | 'ADMIT' //           bring a country into the club
  | 'EXPEL' //           put a member out
  | 'PROGRAMME'; //      adopt one of the club's programmes
export const KIND_LABEL: Record<ResolutionKind, string> = {
  SANCTION: 'impose sanctions on',
  CONDEMN: 'condemn',
  CEASEFIRE: 'demand a ceasefire in the war of',
  AUTHORISE_FORCE: 'authorise the use of force against',
  ADMIT: 'admit',
  EXPEL: 'expel',
  PROGRAMME: 'adopt the programme',
};

/** Which bodies may take which resolutions, and whether the result binds. */
export const BODY_RULES = {
  UNSC: { rule: 'COUNCIL' as Rule, kinds: ['SANCTION', 'CEASEFIRE', 'AUTHORISE_FORCE', 'CONDEMN'] as ResolutionKind[], binding: true },
  UNGA: { rule: 'MAJORITY' as Rule, kinds: ['CONDEMN', 'SANCTION', 'CEASEFIRE'] as ResolutionKind[], binding: false },
} as const;

export const VOTING = {
  /** Days a resolution is open — the lobbying window. */
  openDays: 7,
  /** A score past ±this is a yes / a no; between is an abstention. */
  decisive: 14,
  /** Weights of the AI's reasons. */
  w: {
    proposer: 0.45, //   how it feels about whoever brought it
    target: 0.55, //     how it feels about whoever it is aimed at
    bloc: 14, //         each bloc shared with the proposer (+) or the target (−)
    pact: 40, //         the target is bound to it by a defence pact or alliance
    aggressor: 22, //    the target is the aggressor in an unprovoked war
    atWarWith: 25, //    it is itself at war with the target
    self: 80, //         it IS the target, or the war's losing party for a ceasefire
    peace: 18, //        a ceasefire when the war has worn both sides down
    noise: 6, //         a deterministic nudge so identical states do not vote in lockstep
    credibility: 12, //  at low council credibility, members decline to follow it
  },
  /** Lobbying: what it costs, and what it moves a vote by. */
  lobbyCost: 8e6,
  lobbyShift: 22,
} as const;

/** What an adopted resolution does to the world. */
export const EFFECTS = {
  /** Members that voted yes (or abstained and dislike the target) comply. */
  complyMinOpinion: -5,
  /** Months a ceasefire demand stands; a belligerent that defies it bleeds standing. */
  demandMonths: 12,
  defianceOpinion: -2, // per month, from every state that voted yes
  /** A veto costs the vetoer with everyone who voted yes, and the proposer resents it. */
  vetoYesOpinion: -4,
  vetoProposerOpinion: -10,
  /** Condemnation: what every yes voter now thinks of the target. */
  condemnOpinion: -8,
  /** Council credibility 0..1: falls with each veto of a majority, recovers monthly. */
  credibilityPerVeto: 0.06,
  credibilityRecovery: 0.01,
  /** Joining a club warms the members to each other, once. */
  joinWarmth: 6,
  /** Quitting costs with the ones left. */
  leavePenalty: -12,
  /** A free-trade area multiplies the gravity pull inside it. */
  freeTradePull: 1.35,
  /** Founding costs, and a member must hold at least this opinion of the founder to accept. */
  foundingCost: 5e7,
  inviteMinOpinion: 10,
  /** At most this many open resolutions per body; one new AI proposal per body per month. */
  maxOpenPerBody: 3,
  historyCap: 60,
  /** A bound sanction is entered in the ledger for this many of the largest economies. */
  maxImposers: 25,
} as const;
