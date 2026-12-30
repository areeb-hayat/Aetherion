/**
 * D2: every diplomacy number (spec 24.1, 24.4, section 20). Time is turns (a week). The generated page is
 * docs/DIPLOMACY_DICTIONARY.md; the checks `diplomacy:` hold this table to CALIBRATION at the bottom.
 * Four numbers describe a pair: regard -100..100 (do they like us), trust 0..100 (will we keep our word),
 * fear 0..100 (do they dread us), and our prestige 0..100.
 */
import type { TreatyType } from './diplomacy';

export const RELATION = {
  trust: [0, 100],
  /** Trust between two countries that have no history, and what a point of old friendship or enmity adds. */
  trustStart: 50, historyInTrust: 0.2,
  /** Share of a change still felt a year later. A gift's warmth goes first, trust lasts, fear goes last. */
  yearly: { gift: 0.5, trust: 0.85, fear: 0.92 },
  /** The most regard friendly acts can buy from one country, however many there are. */
  goodwillMost: 30,
  /** The same act again counts for this share of the last one, until it has rested this many turns. */
  repeat: 0.5, restTurns: 12,
  /** How much a country's word is worth to everyone (its name) in the trust of each. */
  nameInTrust: 0.25,
  /** The most fear that deeds alone can leave behind. */
  dreadMost: 40,
  /** What years of students and visits can take off a country's fear of a stronger one, at the most. */
  easeMost: 10,
} as const;

/** What each act does to the other side: their regard, trust and fear of us, our regard for them, and our standing. Money is a share of a year's state income: SMALL is half of one per cent of a turn's. What an act costs in Influence stands in config/influence. */
export interface VerbRow { regard?: number; ours?: number; trust?: number; fear?: number; prestige?: number; money?: number; turns: number }
/** What an act costs follows the square root of their size to ours, from this part of the full price up to all of it. */
export const VERB_PRICE = { least: 0.03 } as const;
const SMALL = 0.005 / 52;
export const VERBS: Record<string, VerbRow> = {
  // building the relationship
  improve: { regard: 6, ours: 2, trust: 1, turns: 8 },
  envoy: { regard: 12, trust: 2, money: SMALL, turns: 21 },
  gift: { regard: 10, trust: 3, prestige: 0.5, money: 0.01, turns: 4 },
  crisis_aid: { regard: 18, trust: 8, prestige: 2, money: 0.015, turns: 12 },
  exchange: { regard: 3, fear: -5, trust: 2, money: SMALL, turns: 26 },
  summit: { regard: 14, ours: 8, trust: 8, prestige: 1, money: SMALL, turns: 26 },
  joint_exercise: { regard: 8, ours: 4, trust: 5, prestige: 1, turns: 12 },
  seen_exercising: { regard: -2, fear: 4, turns: 12 },
  asylum: { regard: -10, trust: -3, prestige: 1.5, money: SMALL, turns: 13 },
  extradite: { regard: 12, trust: 5, turns: 13 },
  share_intel: { regard: 5, trust: 12, turns: 16 },
  release_prisoners: { regard: 8, trust: 5, turns: 0 },
  request_help: { regard: -3, turns: 26 },
  // treaties
  trade_agreement: { regard: 8, ours: 4, trust: 3, turns: 4 },
  non_aggression: { regard: 6, ours: 4, trust: 4, turns: 4 },
  defence_pact: { regard: 8, ours: 6, trust: 6, turns: 4 },
  alliance: { regard: 12, ours: 8, trust: 8, turns: 4 },
  transit: { regard: 4, ours: 2, trust: 2, turns: 4 },
  // pressure
  denounce: { regard: -12, ours: -4, turns: 6 },
  sanctions: { regard: -15, ours: -8, trust: -4, turns: 8 },
  lift_sanctions: { regard: 8, trust: 2, turns: 4 },
  embargo: { regard: -20, ours: -10, trust: -6, turns: 13 },
  lift_embargo: { regard: 10, trust: 2, turns: 4 },
  export_controls: { regard: -8, ours: -3, trust: -2, turns: 8 },
  lift_controls: { regard: 4, trust: 1, turns: 4 },
  close_border: { regard: -14, ours: -6, trust: -4, turns: 8 },
  open_border: { regard: 6, trust: 2, turns: 4 },
  close_sky: { regard: -6, ours: -2, trust: -2, turns: 4 },
  open_sky: { regard: 3, trust: 1, turns: 4 },
  press_smugglers: { regard: -4, trust: -1, turns: 8 },
  expel_diplomats: { regard: -10, ours: -4, trust: -3, turns: 13 },
  recognise: { regard: -22, ours: -4, trust: -12, turns: 26 },
  unrecognise: { regard: 14, trust: 4, turns: 26 },
  sever_ties: { regard: -18, ours: -10, trust: -6, turns: 8 },
  rebuild_ties: { regard: 12, ours: 6, trust: 3, money: SMALL, turns: 8 },
  show_of_force: { regard: -8, trust: -3, fear: 12, money: SMALL, turns: 10 },
  // war
  declare_war: { regard: -25, ours: -20, fear: 8, turns: 0 },
  attack: { regard: -25, ours: -20, trust: -25, fear: 12, turns: 0 },
};

/** Treaties: turns they run (0: until somebody ends it), notice to leave, and what tearing one up at once costs. */
export interface PactRow { turns: number; notice: number; trust: number; name: number; regard: number; prestige: number; needs: { regard: number; trust: number }; oblige: string }
export const PACTS: Record<TreatyType, PactRow> = {
  NAP: { turns: 100, notice: 10, trust: 35, name: 16, regard: 15, prestige: 6, needs: { regard: -8, trust: 25 }, oblige: 'Neither side attacks the other while it runs.' },
  TRADE: { turns: 200, notice: 8, trust: 12, name: 4, regard: 8, prestige: 2, needs: { regard: 18, trust: 30 }, oblige: 'No duties either way, and steady supply.' },
  DEFENCE: { turns: 150, notice: 12, trust: 35, name: 16, regard: 18, prestige: 6, needs: { regard: 52, trust: 50 }, oblige: 'If either is attacked, the other joins the war on its side. It does not cover wars either one starts.' },
  ALLIANCE: { turns: 0, notice: 20, trust: 40, name: 20, regard: 22, prestige: 8, needs: { regard: 62, trust: 55 }, oblige: 'If either is attacked, the other joins the war. Armies may cross and supply through each other’s land.' },
  TRANSIT: { turns: 100, notice: 4, trust: 8, name: 2, regard: 6, prestige: 1, needs: { regard: 20, trust: 40 }, oblige: 'Armies and aircraft of each may cross the other’s land and sky.' },
  VASSAL: { turns: 0, notice: 0, trust: 30, name: 8, regard: 20, prestige: 5, needs: { regard: 101, trust: 101 }, oblige: 'The weaker pays tribute, starts no wars, and joins the stronger’s side when it is attacked.' },
};
export const PACT = {
  /** Notice given in good time costs this much regard and no trust. */
  noticeRegard: 4,
  /** Turns before the end when the other side is asked about another term, and how much easier a renewal is than a first signing (points). */
  askBefore: 8, renewEase: 15,
  /** Tribute a vassal pays a year, as a share of its output; the regard it holds back for being one; the fear below which it breaks loose. */
  tribute: 0.01, resent: 10, breakFear: 25,
  /** A vassal's fear of its lord falls by so much when the lord's capital has fallen, and when a stronger friend, no friend of the lord, stands behind it (its regard for that friend at least `friend`). One that thinks so
   *  well of its lord stays, however weak he is. `backed`: what the lord thinks of the friend afterwards. */
  lordFell: 15, helped: 20, friend: 30, content: 50, backed: 25,
} as const;

/** Reasons for war (spec 24.4), best first: how good the world finds each, 0 to 1. */
export type GroundId = 'arming' | 'cutOff' | 'closedBorder' | 'defiedLease' | 'struckBase' | 'attacked' | 'authorised' | 'defendAlly' | 'refusedUltimatum' | 'brokenPact' | 'annexed' | 'blockade' | 'shipSunk' | 'theirTroops' | 'nuclear' | 'covert' | 'coalition' | 'unpaidDebt' | 'persecution' | 'heavySanctions' | 'incident' | 'secession' | 'harbouring' | 'border' | 'claim' | 'hostility' | 'none';
export type GroundFamily = 'border and sovereignty' | 'hostile acts' | 'treaties and ultimatums' | 'protection' | 'no reason';
export const GROUNDS: Record<GroundId, { good: number; family: GroundFamily; words: string }> = {
  attacked: { good: 1, family: 'hostile acts', words: 'they attacked us' },
  authorised: { good: 1, family: 'protection', words: 'the Security Council authorised it' },
  defendAlly: { good: 0.9, family: 'protection', words: 'they are attacking a country we are sworn to' },
  refusedUltimatum: { good: 0.8, family: 'treaties and ultimatums', words: 'they refused our ultimatum' },
  brokenPact: { good: 0.8, family: 'treaties and ultimatums', words: 'they broke a treaty with us' },
  annexed: { good: 0.75, family: 'border and sovereignty', words: 'they hold land they took from us' },
  blockade: { good: 0.8, family: 'hostile acts', words: 'they blockade our ports' },
  shipSunk: { good: 0.7, family: 'hostile acts', words: 'they sank our ships' },
  defiedLease: { good: 0.75, family: 'border and sovereignty', words: 'they will not leave a base on our land' },
  struckBase: { good: 0.8, family: 'hostile acts', words: 'they struck a base on our land' },
  theirTroops: { good: 0.7, family: 'border and sovereignty', words: 'their troops stand on our land' },
  nuclear: { good: 0.55, family: 'hostile acts', words: 'they are building nuclear weapons within reach of us' },
  covert: { good: 0.55, family: 'hostile acts', words: 'their agents were caught at work here' },
  arming: { good: 0.55, family: 'hostile acts', words: 'they arm our enemy' },
  coalition: { good: 0.7, family: 'protection', words: 'a coalition formed to stop them' },
  unpaidDebt: { good: 0.4, family: 'treaties and ultimatums', words: 'they do not pay what they owe' },
  persecution: { good: 0.5, family: 'protection', words: 'they put down people of ours by force' },
  heavySanctions: { good: 0.45, family: 'hostile acts', words: 'they cut off our trade and our money' },
  cutOff: { good: 0.4, family: 'hostile acts', words: 'they cut off what we cannot do without' },
  closedBorder: { good: 0.2, family: 'border and sovereignty', words: 'they closed the border to us' },
  incident: { good: 0.35, family: 'border and sovereignty', words: 'an incident they caused' },
  secession: { good: 0.5, family: 'border and sovereignty', words: 'they tore themselves away from us' },
  harbouring: { good: 0.4, family: 'treaties and ultimatums', words: 'they shelter our enemy' },
  border: { good: 0.3, family: 'border and sovereignty', words: 'a border dispute' },
  claim: { good: 0.3, family: 'border and sovereignty', words: 'an old claim to their land' },
  hostility: { good: 0.25, family: 'hostile acts', words: 'years of open hatred' },
  none: { good: 0, family: 'no reason', words: 'no reason at all' },
};

/** What a war costs its starter, before the first shot. Everything is multiplied by the war's size. */
export const WAR_COST = {
  /** Size: the square root of their side's output over ours, between these; a small war never costs what a great one does. */
  size: [0.15, 1.5],
  /** Prestige for the best reason, and how much more with none; times the size, from prestigeFloor up to 1 (attacking a bigger country is no more shameful). */
  prestige: 10, noReason: 25, prestigeFloor: 0.5,
  /** Points of stability lost at home for a war with no reason, and the turns it lasts. */
  stability: 9, stabilityTurns: 26,
  /** World anger is as large as the war plus this much where there is no reason. */
  angerNoReason: 0.35,
  /** Going back to war after a settlement that bound nobody, within so many turns. */
  resume: { turns: 104, prestige: 8, trust: 20, world: -4 },
} as const;

/** Ultimatums and private demands. */
export const ULTIMATUM = {
  /** Turns the other side may be given, and the turns we have to act once refused. */
  deadline: [2, 12], act: 8,
  /** They answer after this many turns at the earliest. */
  answers: 1,
  /** We gain and they lose standing when they give in. */
  yield: { prestige: 4, regard: -10, fear: 8, theirName: -6, worldOfThem: -6 },
  /** Refused, and we do nothing. */
  bluff: { prestige: 10, name: 14, trust: 15, fear: -10, world: -5 },
  /** Turns before the same country may be sent another. */
  rest: 26,
  /** A private demand carries no threat: it works this much less often, and a refusal costs only this. */
  demand: { less: 0.12, regard: -6, rest: 12 },
  /** What fear, trust that we mean it, and a hard leader add to or take from the chance they give in. */
  fear: 0.18, name: 0.08, ruthless: 0.1,
  /** Nuclear weapons make what is asked this many times dearer to give: nobody hands land to a threat it can answer. An old rival would sooner fight than be seen to bend. */
  bomb: 4, rival: 0.1,
} as const;

/** War score: what counts for how much at the table. The combat numbers are WAR_SCORE in config/combatDictionary; this weighs the aims and value of ground. */
export const SCORE = {
  /** Holding everything the war was declared for; each part counts by its share. */
  aims: 20,
  /** Ground weighs its city and the seat of government (the combat rules), and more with a coast and what it earns (times its share of the country, up to the most). */
  port: 0.25, output: 10, outputMost: 1,
  /** Points of exhaustion for losing as many brigades as you own; each lost province share; and how much faster unrest wears a country out. */
  losses: 0.25, unrest: 0.5,
} as const;

/** The peace table. A term has a price in points; a side signs when what it gives, less what it gets, is no more than it has lost by. */
export const TABLE = {
  /** A province we already hold, one we do not; times its weight; and more for a country it is a large part of. */
  held: 4, unheld: 9, /** Between two others: within so many points nobody has won; from so many on the beaten one also promises years of peace; and the chance that a treaty binds nobody. */ level: 10, beaten: 50, breaks: 0.18,
   shareOfCountry: 1.5,
  /** Reparations at the full rate (3% of a year's output, over ten years); a zone kept free of troops; a limit on arms; a vassal; a new government; prisoners; recognition of the new border. */
  reparations: 12, demilitarise: 6, armsLimit: 10, vassal: 60, regime: 40, prisoners: 3, recognise: 5, bases: 8, truce: 6, rights: 5,
  /** Land that is to be a country of its own instead of ours is easier to let go. The longest time without war that can be asked for, in years. */
  freed: 0.75, truceYears: 20,
  /** What a side counts a term worth when it is the one receiving it. */
  received: 0.8,
  /** A country worn out completely gives this many points away, and counts the other side's exhaustion against them at a share. */
  exhaustion: 45, theirs: 0.5,
  /** A mediator, and a chance to get what the war was limited to and stop, are each worth this. */
  mediator: 5, limited: 8,
  /** Within this many points of a deal they answer with one of their own; . */
  counter: 18,
  /** Nobody listens in the first turns; a refused table stays closed for so many. */
  firstTurns: 2, restTurns: 4,
  /** The other side makes an offer of its own when it is behind by this. */
  offersAt: 12,
  /** Turns a zone stays free of troops, a limit on arms lasts, and the share of its units a limited country may keep. */
  demilTurns: 200, armsTurns: 200, armsKeep: 0.6,
  /** A settlement of limited aims binds nobody; every other one keeps the peace for the years the war rules say. */
} as const;

/** Mediation: the turns before anyone offers, how often, and what it is worth. */
export const MEDIATE = {
  after: 4, every: 6, regard: 5,
  /** Hosting: what we gain if they sign, lose if they do not; and the regard of both. */
  gain: 6, loss: 3, both: 10, rest: 8,
  /** A mediated side needs this much less exhaustion to come to the table. */
  ease: 0.12,
} as const;

/** Calling on a friend. */
export const CALL = {
  /** What an ally asked to join answers on: regard, trust, fear of the enemy, and the reach and odds the war rules already weigh. */
  joinAt: 55, supplyAt: 25, bound: 30, fear: 0.5,
  /** A friend that sends supplies gives this share of a year's output. */
  supplies: 0.0008,
  /** Refusing when bound; and refusing a friend who was not bound. */
  refuse: { trust: 25, name: 10, regard: 20 }, decline: { trust: 5 },
  rest: 10,
} as const;

/** World opinion, 0 to 100 (50: nobody minds you), and the coalitions that form against an aggressor. */
export const WORLD = {
  /** Points of infamy, and the share still remembered a year later. */
  infamy: { groundless: 14, war: 6, province: 1.5, provinceMost: 14, brokenPact: 8, nuclear: 40, bluff: 3 }, yearly: 0.7,
  /** Each point of infamy past the coalition mark makes a country this much readier to sanction. */
  sanctionPerInfamy: 0.6,
  /** How far the attacker's reason moves the world when it picks a side: the best one by half of this toward it, none by half against. A reason
   *  at least this good is no aggression, so nobody asks the Security Council to punish it. */
  reason: 40, justAt: 0.6,
  coalition: { infamy: 25, opinion: 47, fear: 25, regard: -5, least: 3, most: 8, turns: 78 },
  bands: [[30, 'an outcast'], [42, 'distrusted'], [55, 'unremarkable'], [65, 'respected'], [101, 'admired']] as [number, string][],
} as const;

/** Leaders (spec 20.8): how a person at the top bends what reaches them, and what a new one forgets. */
export const LEADER = {
  /** Most a trait moves an act: a corrupt leader takes a gift better, an ambitious one an insult worse, a charming one makes a summit. */
  bend: 0.3,
  /** A new leader keeps this share of what was felt about others. */
  keeps: 0.7,
} as const;

/** Land that breaks away: at most this many provinces of a country in a turn. */
/** How fast a country comes apart: config/autonomy boilTurns and revoltEvery. */
export const SECESSION = { perTurn: 1 } as const;

/** The rules this table has to pass (spec 24.1 D2). */
export const DIPLO_CALIBRATION = {
  /** No single act moves regard more than this. */
  biggestMove: 25,
  /** Trust after a broken pact, years later, is still at least this far below where it was. */
  betrayal: { years: 3, still: 20 },
  /** Five years of every friendly act, as often as allowed, on a country that feels nothing for us, never buys an alliance. */
  spamYears: 5,
  /** The best reason costs at most this share of what no reason costs. */
  goodReason: 0.4,
} as const;
