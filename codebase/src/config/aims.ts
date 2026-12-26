/**
 * WHAT A START SETS OUT TO DO (docs/SPEC_REALISM.md 18.2 and 18.3): three to five aims that fit the country we picked, and how the end counts what we made of it. The countries people know have
 * theirs written here; every other gets its own from its situation (store/aims). An aim is a kind and what it asks for: how far it has come is always read from the real state.
 */
import type { PaintedName } from '@/ui/icons/Painted';
import type { StockId } from '@/config/stockpiles';

export type AimSpec =
  | { k: 'income'; by: number } | { k: 'climb'; by: number } | { k: 'first' } | { k: 'sea' } | { k: 'peace'; who: readonly string[] } | { k: 'allies'; n: number } | { k: 'markets'; n: number }
  | { k: 'grow'; stock: StockId } | { k: 'store'; stock: StockId; turns: number } | { k: 'safe'; years: number } | { k: 'works'; n: number } | { k: 'great'; n: number } | { k: 'name'; at: number }
  | { k: 'schools'; n: number } | { k: 'land'; who: readonly string[]; says: string } | { k: 'fleet'; n: number } | { k: 'living'; by: number } | { k: 'calm'; at: number };
export type AimKind = AimSpec['k'];
export const AIM_ICON: Record<AimKind, PaintedName> = {
  income: 'money', climb: 'goal', first: 'money', sea: 'ship', peace: 'talk', allies: 'council', markets: 'money', grow: 'build', store: 'OIL', safe: 'soldiers', works: 'build', great: 'research',
  name: 'prestige', schools: 'research', land: 'map', fleet: 'ship', living: 'people', calm: 'support',
};

const income = (by: number): AimSpec => ({ k: 'income', by }), climb = (by: number): AimSpec => ({ k: 'climb', by }), peace = (...who: string[]): AimSpec => ({ k: 'peace', who }), allies = (n: number): AimSpec => ({ k: 'allies', n });
const markets = (n: number): AimSpec => ({ k: 'markets', n }), grow = (stock: StockId): AimSpec => ({ k: 'grow', stock }), store = (stock: StockId, turns = 20): AimSpec => ({ k: 'store', stock, turns }), safe = (years: number): AimSpec => ({ k: 'safe', years });
const works = (n: number): AimSpec => ({ k: 'works', n }), great = (n: number): AimSpec => ({ k: 'great', n }), name = (at: number): AimSpec => ({ k: 'name', at }), schools = (n: number): AimSpec => ({ k: 'schools', n });
const land = (says: string, ...who: string[]): AimSpec => ({ k: 'land', who, says }), fleet = (n: number): AimSpec => ({ k: 'fleet', n }), living = (by: number): AimSpec => ({ k: 'living', by }), calm = (at: number): AimSpec => ({ k: 'calm', at });
const SEA: AimSpec = { k: 'sea' }, FIRST: AimSpec = { k: 'first' };

export const AIMS: Record<string, readonly AimSpec[]> = {
  USA: [great(3), FIRST, name(90), peace('RUS', 'CHN')], CHN: [FIRST, land('Taiwan and the mainland are one', 'TWN'), store('OIL'), great(2)], IND: [climb(2), peace('PAK', 'CHN'), store('OIL'), schools(6)],
  RUS: [income(1.6), markets(8), name(60), safe(10)], JPN: [store('OIL'), store('FOOD'), income(1.4), peace('CHN', 'RUS')], DEU: [store('OIL'), income(1.4), works(5), name(80)],
  GBR: [markets(10), fleet(30), income(1.4), name(80)], FRA: [great(1), allies(12), income(1.4), name(80)], ITA: [climb(2), income(1.4), store('OIL')], ESP: [climb(2), income(1.5), schools(5)],
  BRA: [climb(3), schools(6), living(10), name(70)], CAN: [climb(2), markets(8), works(4)], AUS: [allies(8), income(1.4), fleet(20)], KOR: [land('One Korea', 'PRK'), store('OIL'), income(1.5), peace('PRK')],
  PRK: [land('One Korea', 'KOR'), grow('FOOD'), income(2), peace('KOR', 'USA')], TWN: [safe(12), allies(3), income(1.5), store('OIL')], PAK: [peace('IND'), income(1.7), store('OIL'), calm(60), schools(5)],
  BGD: [income(1.8), grow('FOOD'), climb(6), living(10)], IDN: [climb(4), income(1.7), fleet(20), schools(6)], VNM: [climb(6), income(1.8), peace('CHN')], PHL: [climb(5), income(1.8), fleet(12)], THA: [climb(3), income(1.6), calm(65)],
  MYS: [climb(4), income(1.6), markets(6)], SGP: [safe(12), store('FOOD'), store('OIL'), markets(10)], TUR: [climb(3), allies(6), calm(65), peace('SYR', 'ARM')], GRC: [climb(5), income(1.5), schools(4), store('OIL')],
  IRN: [peace('ISR', 'SAU', 'USA'), income(1.7), calm(60), climb(5)], IRQ: [calm(60), income(1.8), grow('FOOD'), safe(8)], SAU: [climb(3), peace('IRN'), grow('FOOD'), works(5)], ARE: [works(5), store('FOOD'), markets(8)],
  ISR: [peace('IRN', 'SYR', 'LBN'), safe(10), income(1.4), allies(4)], SYR: [calm(55), income(2), peace('ISR'), grow('FOOD')], YEM: [calm(50), grow('FOOD'), income(2), safe(6)], AFG: [grow('FOOD'), SEA, income(2), calm(50)],
  EGY: [store('FOOD'), income(1.7), climb(5), peace('ISR', 'ETH')], ETH: [SEA, income(2), climb(8), peace('ERI', 'EGY')], NGA: [income(1.8), climb(5), calm(60), schools(6)], ZAF: [income(1.6), calm(65), climb(4)], KEN: [income(1.9), climb(6), schools(4)],
  RWA: [income(2), SEA, peace('COD'), climb(10)], COD: [calm(50), income(2), peace('RWA'), climb(10)], SDN: [calm(50), income(2), land('One Sudan again', 'SDS'), grow('FOOD')], SDS: [SEA, income(2), grow('FOOD')], MAR: [land('The Sahara is ours', 'SAH'), climb(5), peace('DZA')],
  DZA: [grow('FOOD'), climb(5), peace('MAR')], LBY: [calm(55), income(1.7), safe(8)], UKR: [safe(10), income(2), allies(6), climb(8)], POL: [climb(3), income(1.6), allies(8), safe(10)], EST: [safe(12), income(1.6), climb(10), name(60)],
  LVA: [safe(12), income(1.6), climb(10)], LTU: [safe(12), income(1.6), climb(8)], FIN: [safe(12), income(1.4), store('OIL')], SWE: [income(1.4), works(4), fleet(14)], NOR: [climb(4), works(4), name(75)], CHE: [climb(3), SEA, store('FOOD'), safe(12)],
  NLD: [climb(2), markets(10), store('OIL')], GEO: [safe(10), income(1.8), allies(3), climb(8)], ARM: [SEA, peace('AZE', 'TUR'), income(1.8)], AZE: [peace('ARM'), climb(6), income(1.7)], KAZ: [climb(5), income(1.7), markets(6)], MNG: [SEA, income(1.8), climb(10), markets(4)],
  SRB: [SEA, land('Kosovo is ours again', 'XKX'), income(1.7)], CYP: [land('One Cyprus', 'CYN'), store('OIL'), peace('TUR')], CUB: [peace('USA'), income(1.8), store('OIL')], MEX: [climb(3), calm(65), income(1.6), markets(8)], ARG: [climb(4), income(1.6), calm(65), name(65)],
  CHL: [climb(4), store('OIL'), works(4)], COL: [calm(65), climb(5), income(1.7)], VEN: [income(2), calm(60), climb(10), peace('USA')], PER: [climb(5), income(1.7), schools(4)], BOL: [SEA, income(1.8), climb(8)], PRY: [SEA, income(1.8), climb(8)], HTI: [calm(55), income(2), grow('FOOD')], NPL: [SEA, income(2), climb(8)],
};

export const AIM = {
  /** Aims a country gets from its situation, at least and at most. */
  least: 3, most: 5,
  /** What a reached aim brings: our name, and support at home. */
  fame: 6, support: 4,
  /** Income a person: how much a poor, a middling and a rich country sets out to add, and where the lines lie ($ a year). */
  poor: 3_000, rich: 25_000, by: { poor: 2, middle: 1.7, rich: 1.4 },
  /** Peace with an old enemy: this well liked, and no war. */
  liked: 15,
} as const;

/** The end counts what we made of the country, not how big it is. Each part is worth so many points; together a hundred. */
export const GLORY = {
  parts: { aims: 35, richer: 20, climbed: 15, people: 15, name: 15 },
  /** Income a person against what the whole world gained meanwhile: this many times as much is full marks. Places climbed among the economies: a third of the way to the top is full marks. */
  richer: 1.6, climbed: 1.1,
  /** Half marks for keeping what we had; this much better living and calmer streets is all of them. */
  people: 25,
} as const;
