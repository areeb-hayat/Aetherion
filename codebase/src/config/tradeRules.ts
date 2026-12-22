/**
 * Trade as a weapon (slice S8; war spec 7, 20.3): what can be sanctioned, how ships find their way, what smugglers carry, what a closed border or a ban
 * on arms sales does. Every number of it. Time is turns (a week). What an act costs in regard and trust is config/diplomacyDictionary VERBS; what goods
 * fetch is config/stockMarket; duties are config/trade. The checks `trade web:` hold this table to TRADE_CALIBRATION at the bottom.
 */
import type { StockId } from './stockpiles';
import type { TradeCategory } from '@/sim/trade';

/** What sanctions can be aimed at. `weight`: its share of what sanctions on everything do (to growth, and to how badly they are taken); they add up to 1. */
export type Sector = 'ENERGY' | 'FOOD' | 'METALS' | 'RARE' | 'GOODS' | 'MONEY';
export const SECTORS: Record<Sector, { label: string; category?: TradeCategory; stocks: readonly StockId[]; weight: number }> = {
  ENERGY: { label: 'Oil, gas and power', category: 'FUEL', stocks: ['OIL', 'POWER'], weight: 0.25 },
  FOOD: { label: 'Food', category: 'AGRICULTURE', stocks: ['FOOD'], weight: 0.1 },
  METALS: { label: 'Metals and ammunition', category: 'INDUSTRIAL', stocks: ['METAL', 'AMMO', 'STEEL', 'ALLOY', 'BLAST'], weight: 0.15 },
  RARE: { label: 'Rare materials, electronics and uranium', category: 'STRATEGIC', stocks: ['RARE', 'URANIUM', 'CHIPS'], weight: 0.1 },
  GOODS: { label: 'Machines and factory goods', category: 'MANUFACTURES', stocks: [], weight: 0.2 },
  MONEY: { label: 'Banks and loans', stocks: [], weight: 0.2 },
};
export const SECTOR_ORDER = Object.keys(SECTORS) as Sector[];

/** How cargo finds its way. */
export const LANES = {
  /** A strait held at least this much is avoided where there is another way round; below it, ships take the risk and lose that share. */
  avoid: 0.25,
  /** A way round costs trade as distance does (config/trade `distanceDecay`). It never costs more than this share of it. */
  detourMost: 0.6,
  /** A country with no coast ships through a neighbour's ports, over at most this many borders. */
  overland: 3,
  /** What still crosses between two neighbours when one closes the border: by sea if both have a coast, hardly anything if not. */
  closed: { bySea: 0.7, none: 0.1 },
} as const;

/** Merchant ships hunted on the open sea in a war (24.3): warships at sea that hold no port shut still sink cargo, and ours at sea protect it. */
export const RAIDS = {
  worth: { SUBMARINE: 1.5, CARRIER: 1.5, DESTROYER: 0.7, FRIGATE: 0.5 } as Record<string, number>,
  escort: { DESTROYER: 1.2, FRIGATE: 1, CARRIER: 1.5, SUBMARINE: 0.3 } as Record<string, number>,
  /** Raiders beyond the escorts that sink half of the most they ever could, and that most: share of all sea trade. */
  half: 6, most: 0.3,
  /** Losses under this are not worth a word. */
  noticed: 0.03,
} as const;

/** Goods that get through all the same (spec 7: at a cost and a risk, by the strength of the blockade and how willing the neighbours are). */
export const SMUGGLE = {
  /** The most of what is stopped that ever gets through, with every neighbour helping and nobody on guard; a complete blockade halves it. */
  most: 0.4, guard: 0.5,
  /** Each neighbour that helps: this much of the way there, times how willing it is. With no land neighbour, small boats from the nearest shores do less. */
  door: 0.55, boats: 0.4, shores: 2,
  /** Willing by how much better it likes the country in need than the one that stops the trade, and less by how much it fears that one. */
  willing: { base: 0.5, regard: 0.005, fear: 0.005 },
  /** What smuggled goods cost over the price. */
  price: 0.5,
  /** Chance a turn that a route is found, times the share of trade that is stopped; then it is shut for this long, and three countries are angrier. */
  caught: 0.12, shut: 8, regard: { door: -3, runner: -2, hunter: -4 },
  /** A country asked to shut its door does it when it likes or fears us this much more than the one it helps; for so long. */
  press: { need: 15, turns: 26 },
} as const;

export const PRESSURE = {
  /** A country whose arms and technology we stop selling answers with a duty of this much on our goods. */
  controlsAnswer: 0.1,
  /** Losing a supplier of at least this share of all we buy is grounds for war when it embargoes us. */
  embargoGround: 0.25,
  /** Somebody supplies this share of what we use of a thing: we depend on them, and the screens say so. */
  depends: 0.2,
  /** Points of goodwill that ending each is worth at the table (config/dealsDictionary NEED.point), and turns a duty that was dropped in a deal stays down. */
  relief: { sanctions: 22, controls: 10, border: 10 }, dutyTurns: 52,
  /** What a dollar of duty no longer paid is worth to the seller. */
  dutyWorth: 0.5,
} as const;

/** What the checks hold the table to. */
export const TRADE_CALIBRATION = {
  /** Smugglers never carry more than this share of what a complete blockade stops, whatever the neighbours. */
  leakMost: 0.25,
  /** Sanctions by one country cost it less than the country they are aimed at, where the second is the smaller (share of output). */
  pays: 1,
} as const;
