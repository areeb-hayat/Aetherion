/**
 * ============================================================================
 *  AETHERION — DEVELOPMENT SPECS  (the dictionary: what every development DOES, in numbers)
 * ============================================================================
 *  One row for every development: every building of config/buildings, the six slot developments of config/infrastructure (per tier),
 *  the three military bases of config/installations (per level), the three overseas bases of config/overseas (per tier), and a place
 *  for a reserved row (`pending`) for whatever another session is still building; the air-defence shield sites (MIL-04, MIL-07, MIL-08) have their rows. What a row does NOT repeat is held where it already lived and is
 *  joined to it by `code` (`sim/developments` `rowOf`, the generated `docs/DEVELOPMENT_SPECS.md`): price, build days, upkeep share, ground,
 *  water, population and research gates, `max` per province (config/buildings, config/infrastructure, config/overseas), and the national
 *  effects (living standard, legitimacy, security, pollution, power, research, defence, output and trade).
 *
 *  WHAT THIS FILE ADDS (the columns every row must answer, zero where it does nothing):
 *
 *  JOBS (`jobs`)         people it employs once it runs. While it is being built a crew of about 2,000 job-years per $1bn of its table
 *                        price (before price level) works on it, spread over the build. Pillaged or closed, the staff go home: jobs
 *                        follow output.
 *  GROWTH (`growth`)     points a year it adds to its province's own growth (negative: it drains it), for `growthYears` after it opens,
 *                        so a development is a step now (`gdp`, `trade`) and a lasting lift later. Scaled by the people it serves.
 *  UNREST (`unrest`)     points on the province's unrest (0..100) at full effect: negative calms, positive adds. `fade` = [years, keeps]:
 *                        the share it keeps once the years have passed (a stadium's novelty wears off; a school never does). `anger`:
 *                        the share of a calm that turns into anger while the building is out of service (bombed, looted, under repair).
 *                        `scope: 'nation'` spreads its effect over every province of the nation instead of its own.
 *  STOCK (`stock`, `run`) `stock`: what it takes to build, on top of materials at METAL_PER_BN a $1bn of table price (config below).
 *                        `run`: what it burns a turn while it works (oil, gas and coal as POWER, materials, food, rare parts).
 *  PAYS (`pays`)         the believable payback class the check holds it to: `years` (a road, a factory, a market), `decades` (a
 *                        hospital, a school, a dam), `service` (a park, a police station, a missile silo: paid in unrest, legitimacy,
 *                        security or guns, never in money; the check demands it does not pay back faster than `service` allows).
 *
 *  WHAT A BUILDING RETURNS follows what it cost, not how rich the people around it are: the shares of output and trade in config/buildings are read at the
 *  reference economy (`ref`) and scaled for a poorer or richer nation by `outputScale` (its price level over its income), so a market pays back in about the
 *  same years in Chad and in Switzerland, and no nation's rich provinces turn a $30M market into a gold mine. The six slots keep their own long-standing shares.
 *
 *  THE SCALE RULE, once: an effect lands on the people the building SERVES. In its own province it is `covers` over the province's
 *  people (never more than all of them); in the national indices (living standard, legitimacy, security, pollution) it is `covers` over
 *  the nation's people. A hospital for two million people moves a province of 300,000 as much as it can move anything, and a province of
 *  twenty million a tenth of that. Two buildings of one kind serve the same people: what they cover together is capped at everyone in
 *  the province, so a second market in a small town adds nothing ("limit by demand", owner, 2026-12-21).
 *
 *  THE BEGINNING OF THE GAME IS NOT TOUCHED. The developments a nation starts with (derived slot tiers, seeded bases, overseas postings)
 *  are already inside its output, tax, growth and unrest figures; only what is built from now on counts. `scripts/check` proves the
 *  world's totals at year zero are the same with and without this table.
 *
 *  Every number is a MODELLING CHOICE at a realistic order of magnitude (ILO and national statistics for staffing, IEA/NEA for power,
 *  the cost tables of config/buildings for money); `scripts/check` holds the table to the rules below, so changing one cannot quietly
 *  break the economy.
 */
import { GRID_BURN } from '@/config/gridBurn';
import { STEEL_IN, WORKS } from './armsDictionary';
import type { Bag } from '@/config/stockpiles';
import { ORES } from '@/config/ores';
import { POLITICS } from '@/config/autonomy';

export type DevKind = 'building' | 'slot' | 'base' | 'overseas' | 'reserved';
/** years: a road or a factory. decades: a hospital or a dam. service: a park or a police station (never in money). */
export type Pays = 'years' | 'decades' | 'service';
/** Per what the figures are given: one building, one tier of a slot, one level of a base. */
export type Per = 'building' | 'tier' | 'level';

/** National effects of a row that has no entry in config/buildings (slots, bases): points per unit on the national indices. */
export interface DevEffects { pollution?: number; living?: number; security?: number; defence?: number }

export interface DevSpec {
  code: string;
  kind: DevKind;
  per: Per;
  pays: Pays;
  scope: 'province' | 'nation';
  jobs: number;
  growth: number;
  unrest: number;
  /** [years, keeps]: after `years` the unrest effect has settled to `keeps` of itself; [0, 1] never fades. */
  fade: readonly [number, number];
  anger: number;
  /** Stock on top of the materials rule, spent when it is started. */
  stock?: Bag;
  /** Stock burnt a turn, per unit, while it works. */
  run?: Bag;
  effects?: DevEffects;
  /** Local money: a share of the province's output / trade a base brings in, per level (bases only; buildings keep theirs in config/buildings). */
  gdp?: number;
  trade?: number;
  /** Its calm is the one sim/unrest already takes off for each economic tier delivered (POLITICS.unrest.devReliefPerTier): the table states it, the sum over a province leaves it out so it is never counted twice. */
  unrestElsewhere?: boolean;
  /** Staff follow the people it serves, not its size: a hospital built for two million and standing in a town of a hundred thousand employs a twentieth. */
  serves?: boolean;
  /** A reserved row has no figures yet; the check skips it. */
  pending?: boolean;
  /** One plain line on why the numbers are what they are. */
  note?: string;
}

/* ---- the rules every row obeys (held by scripts/check: "developments: …") ------------------------------------ */

export const DEV_RULES = {
  /** People who work or look for work, as a share of a province's people: poor places are younger and have fewer in paid work. */
  workforce: { poor: 0.34, rich: 0.5 },
  /** People out of work (or in work too poor to live on), as a share of the workforce, at the campaign start. New jobs fill this pool first. */
  unemployed: { poor: 0.14, rich: 0.05 },
  /** All developments together never employ more than this share of a province's workforce. */
  jobsCap: 0.35,
  /** Unrest points taken off for each point of the workforce put into work, and the most that can take off. */
  jobsCalm: 0.6,
  jobsCalmMax: 6,
  /** Jobs beyond the unemployed bring people in: each job is a household of `household` people, and `pull` of them come; never more than `pullMax` of the province. */
  household: 2.4,
  pull: 0.5,
  pullMax: 0.2,
  /** The most the developments of one province can take off its unrest, or add to it, in points. */
  unrestMax: 14,
  /** The most the developments of one province add to its growth a year, in points; and the most they can drain. How long each lift lasts. */
  growthMax: 3,
  growthDrain: 2,
  growthYears: 8,
  /** The band a province's growth stays inside, points a year, with its nation's trend and cycle (the fastest sustained rates in history, and a slump). */
  growthBand: { min: -6, max: 12 },
  /** Job-years of work for each $1bn of table price while a development is built. */
  jobYearsPerBn: 2000,
  /** Materials a development takes to build, per $1bn of its table price: a school asks 1, a hospital 2, a nuclear unit 36 (a rifle brigade's recipe
   *  asks 26). A nation's whole flow of materials a turn is the world's 14,377 shared out by output (a small nation makes a few), so a small nation
   *  feels a big project and a hospital is no trouble. */
  metalPerBn: 40,
  /** An overbuilt base is a worse neighbour: each level after the first adds this share to the unrest of every level. */
  overbuild: 0.25,
  /** The economy the payback is read in: a province as big as what the building serves (at least 1,000,000 people, at most servedMax: the best-sited case, the
   *  fastest any province can return it) in a nation of $12,000 a head (the World Bank's line for a high-income country), the building ready and working in the first
   *  year, held for `life` years. A sea cell's own output is what its oil and gas are worth. */
  ref: { people: 1_000_000, pc: 12_000, life: 60, rich: 50_000, seaOutput: 2e9 },
  /** Payback bands in years at the reference economy; a row that pays in money must land inside its class, and none may pay back faster than
   *  `floor` in a rich nation (`ref.rich`, about the top ten economies): nothing returns its price in under nine months, anywhere. */
  bands: { years: [1.5, 15], decades: [12, 60], service: [40, Infinity] } as Record<Pays, readonly [number, number]>,
  floor: 0.75,
  /** The most people one building earns money from: a big city is many districts, each its own business. Past this a building's reach in money stops growing
   *  (its calm and its staff follow its `covers`; its output follows min(covers, this)), so a central bank in a thirty-million province is not thirty banks. */
  servedMax: 5_000_000,
  /** The most output (and growth lift together) the developments of one province add, as a share of its own: a province too poor for what is built in it
   *  gets less than the price of it back, not more than it makes. */
  shareMax: 0.3,
  /** The world's totals at year zero (output, tax, growth, unrest) move by no more than this share because of the table. */
  calibration: 0.03,
} as const;

/* ---- helpers for the table below --------------------------------------------------------------------------------- */

const NO_FADE = [0, 1] as const;
type Opt = Partial<Pick<DevSpec, 'scope' | 'fade' | 'anger' | 'stock' | 'run' | 'effects' | 'gdp' | 'trade' | 'note' | 'pending' | 'serves' | 'unrestElsewhere'>>;

/** A building of config/buildings. Civil buildings anger a town when they are put out of service (0.5 of their calm); the rest do not. */
const B = (code: string, pays: Pays, jobs: number, growth: number, unrest: number, o: Opt = {}): DevSpec =>
  ({ code, kind: 'building', per: 'building', pays, scope: 'province', jobs, growth, unrest, fade: NO_FADE, anger: unrest < 0 ? 0.5 : 0, ...o });
/** One tier of a development slot, one level of a base, one tier of an overseas base. */
const T = (kind: 'slot' | 'base' | 'overseas', per: 'tier' | 'level', code: string, pays: Pays, jobs: number, growth: number, unrest: number, o: Opt = {}): DevSpec =>
  ({ code, kind, per, pays, scope: 'province', jobs, growth, unrest, fade: NO_FADE, anger: unrest < 0 ? 0.5 : 0, ...o });

/* The slots' calm is the number province unrest already takes off for each economic tier delivered (config/autonomy POLITICS.unrest). */
const DELIVERED = -POLITICS.unrest.devReliefPerTier;

export const DEVS: DevSpec[] = [
  /* -- transport ---------------------------------------------------------------------------------------------------------- */
  //  code      pays       jobs  growth  unrest   (options)
  B('TRN-03', 'years',      15,  0.10,  -0.2, { note: 'A bridge is a few hundred crew while it is built and almost nobody once it stands.' }),
  B('TRN-04', 'decades',    30,  0.12,  -0.2),
  B('TRN-06', 'service',   250,  0.00,   0.2, { run: { OIL: 0.5 }, note: 'Lorries and fuel in the yard: a little noise, a few hundred jobs.' }),
  B('TRN-07', 'service', 150, 0, -0.1),
  B('TRN-08', 'decades', 900, 0.05, 0.1, { run: { OIL: 0.5 } }),
  /* -- resources: only where the deposit is; the stock they add is not counted in the money payback ---------------------------- */
  ...Object.values(ORES).map((x) => B(x.code, x.pays ?? 'years', x.jobs, 0.03, x.mood, x.on === 'rock' ? { run: { OIL: 0.5 } } : {})),
  /* -- power and fuel ----------------------------------------------------------------------------------------------------- */
  B('SEA-01', 'years',     450,  0.00,   0.3, { note: 'A rig employs a few hundred and is out of sight of the people it enriches.' }),
  B('SEA-02', 'service',   120,  0.02,   0.0),
  B('SEA-03', 'years',     900,  0.00,  -0.1, { note: 'Crews, boats and cages: honest work on the water.' }),
  B('PWR-01', 'service',   650,  0.05,   0.5, { run: { POWER: GRID_BURN.coal }, note: 'It burns its Energy only as far as its Power is used.' }),
  B('PWR-07', 'service',   300,  0.05,   0.2, { run: { POWER: GRID_BURN.gas }, note: 'It burns its Energy only as far as its Power is used.' }),
  B('PWR-08', 'decades',   250,  0.05,   0.3, { run: { OIL: GRID_BURN.oil }, note: 'It burns its oil only as far as its Power is used.' }),
  B('PWR-02', 'service',  1400,  0.12,   0.3, { stock: { URANIUM: 30, RARE: 6 }, run: { URANIUM: 1 }, note: 'The first fuel load is bought with the plant; after that it needs a little every turn.' }),
  B('PWR-03', 'service',   140,  0.08,  -0.1, { stock: { RARE: 1 } }),
  B('PWR-04', 'service',   110,  0.06,   0.1),
  B('PWR-05', 'service',   450,  0.15,   0.3, { fade: [6, 0.4], note: 'A valley is flooded and its people moved. How angry they stay depends on the homes they get.' }),
  B('PWR-09', 'service', 80, 0.02, -0.1, { stock: { RARE: 5 } }),
  B('PWR-06', 'decades',  1500,  0.10,   0.4, { run: { POWER: 15 } }),
  /* -- military sites ----------------------------------------------------------------------------------------------------- */
  B('MIL-03', 'service',   160, -0.03,   0.3, { stock: { RARE: 3 } }),
  B('MIL-04', 'service',   150, -0.01,   0.1, { note: 'Air defence, level 1: gun crews. Materials only to build, so a destroyed one can always be rebuilt.' }),
  B('MIL-09', 'service',    20,  0.00,   0.05, { note: 'Bunkers, level 1: spades and timber.' }),
  B('MIL-10', 'service',    60, -0.01,   0.1, { note: 'Bunkers, level 2: concrete, and a small crew to look after it.' }),
  B('MIL-11', 'service',   180, -0.01,   0.15, { note: 'Bunkers, level 3: a town under ground, with its own power and stores.' }),
  B('MIL-07', 'service',   220, -0.01,   0.15, { note: 'The small shield site (the air-defence development): a crew of guns and radar, a few hundred jobs and a little noise. Materials only to build, so a destroyed one can always be rebuilt.' }),
  B('MIL-08', 'service',   600, -0.03,   0.3, { note: 'The large shield site covers a region with missiles and radar: more staff, a bigger neighbour. Materials only to build.' }),
  B('MIL-06', 'service',   800,  0.02,   0.3, { run: { METAL: 0.8, POWER: 0.4 }, note: 'Steel, brass and powder go in, and 400 tonnes of shells a turn come out.' }),
  B('MIL-05', 'service',   100,  0.00,   0.1),
  B('MIL-12', 'service', 600, 0, -0.4),
  B('MIL-13', 'service', 120, 0, 0),
  B('MIL-14', 'service', 60, 0, 0),
  B('MIL-15', 'service', 200, -0.01, 0.2, { run: { OIL: 0.5 } }),
  B('MIL-18', 'service', 900, 0.02, 0.1, { stock: { ALLOY: 40, CHIPS: 6 }, note: 'It works every turn until it is told to rest, and pays for its uranium as it goes.' }),
  B('MIL-19', 'service', 700, 0.01, 0.1, { stock: { STEEL: 60, CHIPS: 8 }, note: 'What it takes for a warhead it takes turn by turn while it builds one.' }),
  B('MIL-17', 'service', 700, 0, 0, { run: { FOOD: 0.05 } }),
  B('MIL-16', 'service', 300, -0.02, 0.1, { stock: { RARE: 6, CHIPS: 8 } }),
  /* -- industry: what they burn is what they turn into steel, aluminium, electronics and explosives (config/armsDictionary WORKS) ------------------------------ */
  B('IND-01', 'decades',  3200,  0.05,   0.4, { run: WORKS.STEEL.burns, note: 'Smoke and shift work: thousands of jobs and a dirty sky.' }),
  B('IND-02', 'decades',   900,  0.03,  -0.2, { run: WORKS.ALLOY.burns, note: 'What a town throws away is a mine that never runs out.' }),
  B('IND-03', 'decades',  2600,  0.10,  -0.1, { run: WORKS.CHIPS.burns, note: 'Clean, well-paid work, and the costliest of the four to build.' }),
  B('IND-04', 'decades',  1400,  0.03,   0.5, { run: WORKS.BLAST.burns, note: 'Nobody wants to live next to it.' }),
  B('IND-05', 'service',  1800,  0.05,   0.3, { note: 'Guarded gates and steady work. It eats steel, aluminium, electronics and explosives as it builds.' }),
  B('IND-06', 'service',  3000,  0.05,  -0.1, { note: 'A long hall and a runway. Skilled work for a whole town, and a target in a war.' }),
  B('IND-07', 'service',  4500,  0.03,  -0.1, { note: 'The biggest employer on the coast. A hull takes months of steady work.' }),
  B('IND-08', 'service',  2800,  0.04,   0.2, { note: 'Presses, welders and a test track: loud, steady work.' }),
  B('IND-09', 'service', 900, 0.02, 0),
  B('IND-10', 'decades', 1200, 0.04, 0.3, { run: { METAL: 0.6, POWER: 0.4 }, note: 'Rock and gas go in, sacks come out.' }),
  B('IND-11', 'decades', 1500, 0.06, 0.1, { run: { RARE: 0.02, ALLOY: 0.1 }, stock: { CHIPS: 6 } }),
  /* -- society ------------------------------------------------------------------------------------------------------------ */
  B('CIV-01', 'decades',  2400,  0.08,  -2.0, { serves: true, anger: 0.6, note: 'Bombing a hospital angers the province more than it grieves it: the calm turns into 0.6 of itself in anger.' }),
  B('CIV-02', 'decades',  4000,  0.03,  -0.8, { serves: true }),
  B('CIV-03', 'service',   150, -0.03,  -1.5, { serves: true, fade: [3, 0.3], note: 'A camp calms a crisis, then becomes a town of its own: after three years it keeps a third of its calm.' }),
  B('CIV-04', 'service', 350, 0.01, -0.3, { serves: true }),
  B('CIV-05', 'service', 40, 0, -0.3, { serves: true }),
  B('CIV-06', 'years', 500, 0.09, -0.6, { serves: true }),
  B('CIV-07', 'years', 500, 0.05, -0.4, { serves: true }),
  B('CIV-08', 'service', 900, 0.02, -0.1, { run: { RARE: 0.1 } }),
  B('CIV-10', 'decades', 120, 0.02, -0.4, { serves: true, note: 'A flood takes less than a third of what it would have taken.' }),
  B('CIV-09', 'decades', 300, 0.06, -0.4, { serves: true, note: 'Salt out, water in, and a great deal of Power for it.' }),
  /* -- settlements -------------------------------------------------------------------------------------------------------- */
  B('SOC-01', 'service',   120,  0.02,  -0.2),
  B('SOC-02', 'years',     900,  0.10,  -0.5, { serves: true }),
  B('SOC-03', 'years',     250,  0.00,   1.0, { note: 'A settlement thrown up by need: people housed at once, with no water or sewers, and angry about it.' }),
  B('SOC-04', 'years',    9000,  0.25,  -0.5, { serves: true }),
  B('SOC-05', 'years', 700, 0.12, -0.7, { serves: true }),
  B('SOC-06', 'decades', 2200, 0.12, -0.4, { serves: true }),
  /* -- state -------------------------------------------------------------------------------------------------------------- */
  B('GOV-03', 'service',   450,  0.03,  -2.5, { serves: true, anger: 0.4, note: 'Police are the strongest calm in the table; they cost the most to run.' }),
  B('GOV-05', 'decades',  1500,  0.016,  0.0, { scope: 'nation' }),
  B('GOV-06', 'service',  1800,  0.02,   0.3, { scope: 'nation', note: 'Surveillance is not popular.' }),
  B('GOV-07', 'decades', 400, 0.03, -0.8, { serves: true }),
  B('GOV-08', 'service', 600, 0, -0.4, { serves: true }),
  B('GOV-09', 'service', 250, 0, 0),
  B('GOV-10', 'years', 2500, 0.03, 0),
  B('GOV-11', 'years', 500, 0.02, 0),
  B('GOV-12', 'service', 700, 0, 0.1),
  /* -- public life -------------------------------------------------------------------------------------------------------- */
  B('LIF-01', 'decades',   600,  0.06,  -1.0, { serves: true }),
  B('LIF-02', 'years',     500,  0.10,  -0.4, { serves: true }),
  B('LIF-05', 'years',    3000,  0.15,   0.2, { serves: true, run: { OIL: 25 } }),
  B('LIF-06', 'service', 120, 0.02, -0.6, { serves: true }),
  B('LIF-07', 'service', 20, 0, -0.3),
  B('LIF-08', 'decades', 150, 0.02, -0.3),
  /* -- future ------------------------------------------------------------------------------------------------------------- */
  B('NXT-01', 'service',  1000,  0.20,   0.0),
  B('NXT-05', 'service',  3000,  0.10,   0.2, { run: { OIL: 20, RARE: 0.5 }, stock: { RARE: 8 } }),
  B('NXT-06', 'decades',   300,  0.20,   0.0, { run: { RARE: 0.2 }, note: 'A data centre is a few hundred jobs and a lot of power.' }),
  B('NXT-12', 'service', 1800, 0.08, -0.1),
  B('NXT-07', 'service',   400, -0.02,   0.3),
  B('NXT-10', 'service',   150,  0.05,   0.0),

  /* -- the six development slots, per tier (the slot's existing gdp, trade, tax, movement and capacity stay in config/infrastructure) -- */
  //  code            pays       jobs growth unrest
  T('slot', 'tier', 'SLOT-INF',  'years',   1200,  0.25, DELIVERED, { unrestElsewhere: true, effects: { pollution: 0.5 }, note: 'Rail, highways and grids: crews, then maintainers; every tier delivered calms the province for good.' }),
  T('slot', 'tier', 'SLOT-IND',  'years',   3500,  0.15, DELIVERED, { unrestElsewhere: true, effects: { pollution: 3 } }),
  T('slot', 'tier', 'SLOT-FORT', 'service',  400, -0.05,  0.3, { anger: 0, effects: { defence: 0.25 }, run: { METAL: 0.1, FOOD: 0.05 }, note: 'Garrisons and works: some jobs, a drain on the town, and it must be fed and kept up.' }),
  T('slot', 'tier', 'SLOT-PORT', 'years',   2000,  0.15, DELIVERED, { unrestElsewhere: true, effects: { pollution: 1.5 } }),
  T('slot', 'tier', 'SLOT-AIR',  'service',  500, -0.03,  0.4, { anger: 0, effects: { pollution: 1 }, note: 'Noise and land taken: the neighbours do not thank you.' }),
  T('slot', 'tier', 'SLOT-SEZ',  'years',   6000,  0.40, DELIVERED, { unrestElsewhere: true, effects: { pollution: 1 }, note: 'The zone draws workers from far beyond its own province.' }),

  /* -- the military bases, per level (what they train and heal stays in config/installations and config/combat RECOVERY) ----------- */
  T('base', 'level', 'BASE-ACADEMY', 'service', 1500, -0.05, 0.6, { anger: 0, gdp: 0.01, effects: { pollution: 1 }, run: { FOOD: 0.1 }, note: 'Soldiers spend their pay in town and contractors work; each level takes more land and more young men, and past the first it is a worse neighbour.' }),
  T('base', 'level', 'BASE-AIR',     'service', 1100, -0.03, 0.5, { anger: 0, gdp: 0.01, effects: { pollution: 1.5 }, run: { OIL: 6 }, note: 'A runway takes land and makes noise; the town gets ground crew, caterers and a few hundred contractors.' }),
  T('base', 'level', 'BASE-NAVAL',   'service', 2400,  0.04, 0.2, { anger: 0, gdp: 0.008, effects: { pollution: 1.5 }, run: { OIL: 6, METAL: 0.3 }, note: 'A yard is the one base the town is glad of: shipbuilding jobs and a harbour that grows.' }),

  /* -- overseas bases, per tier: money and host consent stay in config/overseas; here, what the host province feels ----------------- */
  T('overseas', 'tier', 'OS-AIR',      'service',  400,  0.02, 1.5, { anger: 0, gdp: 0.01, note: 'Host jobs and trade; a foreign flag over the airfield, and the neighbours notice.' }),
  T('overseas', 'tier', 'OS-NAVAL',    'service',  600,  0.04, 1.5, { anger: 0, gdp: 0.015 }),
  T('overseas', 'tier', 'OS-GARRISON', 'service',  300, -0.02, 2.0, { anger: 0, gdp: 0.005, note: 'Foreign soldiers in the streets are the sorest of the three.' }),

  /* -- reserved: a row for a development another session is still building (`pending: true`, no figures; the checks skip it). The air-defence development's
   *    shield sites landed (MIL-07, MIL-08) and have their rows above, so none is reserved now. ------------------------------------------------------------ */
];

/* Steel goes into the big things (config/armsDictionary STEEL_IN), on top of what a row asks for. */
for (const d of DEVS) if (STEEL_IN[d.code]) d.stock = { ...d.stock, STEEL: STEEL_IN[d.code] };

export const DEV_BY_CODE = new Map(DEVS.map((d) => [d.code, d]));

/** The slot id each slot row stands for, and the base kind each base row stands for. */
export const SLOT_CODE = { infrastructure: 'SLOT-INF', industry: 'SLOT-IND', fortification: 'SLOT-FORT', port: 'SLOT-PORT', airfield: 'SLOT-AIR', special: 'SLOT-SEZ' } as const;
export const BASE_CODE = { ACADEMY: 'BASE-ACADEMY', AIR_BASE: 'BASE-AIR', NAVAL_YARD: 'BASE-NAVAL' } as const;
export const OVERSEAS_CODE = { AIR: 'OS-AIR', NAVAL: 'OS-NAVAL', GARRISON: 'OS-GARRISON' } as const;
