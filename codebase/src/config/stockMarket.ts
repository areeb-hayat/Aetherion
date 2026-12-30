/** The open market, contracts and AI offers (docs/SPEC_MARKET.md). Every number here is "our pick" unless said otherwise. */
export type Markup = -0.3 | -0.15 | 0 | 0.15 | 0.3 | 0.5;
export const MARKUPS: readonly Markup[] = [-0.3, -0.15, 0, 0.15, 0.3, 0.5];
export const CONTRACT_TURNS: readonly number[] = [1, 4, 13, 26, 52];

export const MARKET_RULES = {
  /** So much of the way to the price that supply and need ask for is gone in a turn: buyers and sellers look before they leap. */
  sticks: 0.5,
  /** Turns of its own use a nation keeps back before anything is spare (= STOCK_RULES.startTurns). */
  reserveTurns: 8,
  /** What the way adds to the price of a normal import, on average (measured over the first turn): the opening budgets pay it already. */
  freightUsual: 1.1,
  /** Of what an AI country's firms sell abroad, the part that reaches its treasury; the rest is theirs who dig, grow and ship it. */
  stateShare: 0.5,
  /** The books of the AI countries follow their trade over about this many turns. */
  netTurns: 8,
  /** A buyer rebuilds its reserve over this many turns. */
  rebuildTurns: 8,
  /** Our buying is by deals alone (SPEC_CLEAR_PLAY 5). A new campaign opens with what the country lacks already bought: from this many sellers for a good at most, none for more than `share` of it
   *  while there are others, for terms spread between these two, so that they do not all end at once. */
  opening: { sellers: 3, share: 0.5, terms: [18, 52] },
  /** A seller we cannot pay waits this many turns, then the deal is over. */
  waitTurns: 3,
  /** Our people hear that a deal ends this many turns before. */
  endWarn: 3,
  /** Standard price: factor = basket index x (wanted/offered)^demand x (sellers at start/sellers now)^sellers, held in the band. */
  demandExp: 0.5,
  sellerExp: 0.5,
  lo: 0.45,
  hi: 3.2,
  /** Below this share of the opening price the other countries' wells and pits rest, `rate` for every whole step under it, `most` at the most, `pace` of the way there a turn, for a well is not a tap: nobody pumps on into a glut. Food grows whatever it costs. */
  ebb: { below: 0.85, rate: 0.25, most: 0.08, pace: 0.12, of: ['OIL', 'POWER', 'METAL', 'RARE', 'URANIUM'] },
  /** A seller counts towards the price only if it lists this share of the world's making. */
  countedSeller: 0.01,
  /** Delivered price: freight per unit of war.reachBetween (0 over a land border or inside a trade bloc); sanctions add. */
  freight: 0.04,
  sanction: 0.25,
  /** What an AI will pay above standard, by turns of cover (first row whose `under` the cover is below). */
  aiCeiling: [{ under: 1, step: 0.5 }, { under: 4, step: 0.3 }, { under: 8, step: 0.15 }, { under: Infinity, step: 0 }],
  /** Money an AI can pay the player in a turn: its gap at the opening price plus this share of its weekly revenue. */
  aiMoneyShare: 0.05,
  /** Contract premium by the partner's opinion of us; below the last row it refuses. */
  premium: [{ from: 60, add: -0.05 }, { from: 30, add: 0 }, { from: -10, add: 0.1 }, { from: -30, add: 0.25 }],
  /** What goods the partner is not short of are worth to it. */
  unwantedValue: 0.75,
  /** Ending a deal early costs this with the partner, scaled by the share of the term still to run (never under cancelFloor of it). Not delivering costs the whole of it. */
  cancelOpinion: -6,
  cancelFloor: 0.25,
  /** A deal kept: this much better regard every keepEvery turns served, and finishOpinion when the term runs out whole. Never past keepCap in total with that country (a hoard of deals is no way to buy friends). */
  keepOpinion: 1,
  keepEvery: 4,
  finishOpinion: 3,
  keepCap: 25,
  offerTurns: 13,
  offerMinOpinion: -10,
  /** What we put up for sale (owner, December 2026): it is posted, the world answers at the end of the turn, and we choose who gets it. At most `bids` countries come
   *  forward for one offer. Each wants `turns` turns of what it lacks, and as much again for every step the price lies under the most it would pay (never past `most`),
   *  and offers a price half way between ours and that. A sale worth a turn of their need or more earns `regard`.
   *  `feeling`: a country that cannot stand us pays this much more (few others would sell to it), one that likes us that much less. */
  post: { bids: 4, turns: 2, most: 8, regard: 1, atMost: 6, feeling: 0.2 },
};
