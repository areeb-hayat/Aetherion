/** Agents abroad: what a level shows, what it costs, how fast it is reached, what being caught costs (docs/SPEC_CLEAR_PLAY.md 9d). */
export type AgentLevel = 0 | 1 | 2 | 3 | 4 | 5;
export const LEVEL_SHOWS: readonly string[] = [
  'What everybody knows: treaties, wars, where its bases are', 'How rich it is and how large its army is', 'What it lacks and what it has too much of', 'Its purchases and deals, what its factories make and study',
  'What stands on its bases, its air defences, where its brigades are', 'Its plans: whom it means to attack, and how far a quarrel will go',
];
/** The same, said of us. */
export const LEVEL_OF_US: readonly string[] = ['nothing yet', 'how rich we are and how large our army is', 'what we lack', 'what we buy and what our factories make', 'what stands on our bases', 'our plans'];
export const AGENTS = {
  most: 5,
  /** Dollars a turn for each level paid for: a share of what THEY spend on their services in a turn, and the least of it. */
  cost: { share: 0.012, least: 2e5 },
  /** Turns to the next level, from each, if nothing helps or hinders. */
  turns: [3, 5, 8, 12, 18], /** Turns until a level is lost that is no longer paid for. */ slips: 8,
  /** Paying for more than the next level hurries it, and makes it more dangerous. */
  hurry: 0.35,
  pace: { closed: 0.55, hybrid: 0.8, noEmbassy: 0.5, border: 1.3, friends: 1.25, /** Taken off by a service that sees all. */ guard: 0.6 },
  /** Chance a turn of being caught, by the level they work at, against a service half as good as can be. */
  danger: [0, 0.003, 0.006, 0.01, 0.018, 0.033], guard: { from: 0.4, by: 1.2 },
  caught: { regard: -12, standing: 3, level: 2 },
  /** Levels a campaign begins with. */
  start: { rival: 2, near: 1, friend: 1, great: 1 },
  /** How the others set theirs: how many countries, how far for a rival, a neighbour it dislikes, and one it plans against or quarrels with; and the turns between two looks. */
  ai: { most: 4, rival: 3, dislikes: 2, plan: 4, looks: 8, purse: 0.004, under: -10 },
  /** What a country tells its own friends: the level somebody sworn to it, or in its bloc, knows without an agent, and somebody it has a trade agreement with. */
  open: { sworn: 2, trade: 1 },
  /** What agents make visible at level 4: the share of its brigades we can place. */
  see: { from: 4, share: 0.9 },
  /** One of theirs in our hands: what they lose in the world when we make it public, the worth of handing one back in parts of their services' yearly money, and what they think of us for it. */
  /** Caught agents a police station holds; with no cell for him, a man is gone again after so many turns. */
  cells: { code: 'GOV-03', each: 2, slips: 6 },
  held: { name: -4, world: -3, public: -6, worth: 0.006, least: 1e7, regard: 5, trust: 3 },
  /** How well a level hears what a government means to do, 0 to 1 (sim/intelligence, the part of it that is agents). */
  hears: [0.02, 0.15, 0.3, 0.45, 0.65, 0.85],
  /** A strike or shelling on what our agents have described lands harder. */
  aim: 1.15,
  /** The level each secret operation needs, and how much longer it stays hidden for each level above that. */
  needs: { DISINFORMATION: 1, ELECTION: 2, THEFT: 3, INSURGENCY: 3, SABOTAGE: 4, COUP: 5 } as Record<string, AgentLevel>, safer: 0.15,
} as const;
