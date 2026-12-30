/**
 * ============================================================================
 *  AETHERION — BUILDINGS, TERRAIN RULES, DAMAGE  (P-040, P-041; single source)
 * ============================================================================
 *  The ground decides what can be built. `BUILD_RULES` was a UI table
 *  (features/units3d/rules.ts); it lives here now and `canBuild`, the slot
 *  builds, academies and every building below read it. Kinds are the plain
 *  names the map draws ('Airfield', 'Rail hub', ...); each building also has
 *  its asset code (docs/assets/asset-catalogue.pdf).
 *
 *  Costs are order-of-magnitude real, priced at rich-world rates and scaled in
 *  sim/buildings by the province's price level and the ground: a 1 GW coal
 *  plant ~$2bn, a 1.2 GW nuclear unit ~$8-10bn (IEA/NEA Projected Costs of
 *  Generating Electricity), a 500 MW solar farm ~$0.6bn, a district hospital
 *  ~$0.4bn, a university campus ~$0.5bn, a silo ~$0.5bn, a radar ~$0.3bn.
 *  Build days follow the same projects: a dam 4-6 years, a nuclear unit 5-7,
 *  a solar farm 1, a school a year.
 *
 *  EFFECTS are stated per building, at full output, as:
 *    gdp            share of the province's own output that it adds
 *    trade          share of the province's trade revenue (TRADE.baseShare of its output) that it adds, as a slot's tradePerTier is
 *    living         points on the 0..100 standard-of-living index
 *    legitimacy     points on the government's standing
 *    pollution      points on the 0..100 pollution index (+ is dirtier)
 *    power          GW generated (+) or drawn (-)
 *    research       research points a year
 *    security       points on the 0..100 internal-security index
 *    defence        share added to the defender's strength in this province
 *  Every effect except gdp/trade/power/research/defence is a NATIONAL point
 *  value weighted by `covers`, the people it serves, over the nation's people
 *  (a hospital for 2M people moves a 5M country far more than a 200M one).
 *  What it does to ITS PROVINCE (jobs, unrest, growth, stock to build and to run) is
 *  in config/developments, one row per code; the national points above are read
 *  through the same rule (sim/developments evaluate).
 *  Output is x1 intact, `DAMAGE` while pillaged or being repaired, and x
 *  power ratio when it draws power the grid cannot supply.
 */
import { TERRAINS, type TerrainId } from '@/config/terrain';
import { CANE, GROUND, onlyOf, ORE_MONEY, ORES } from '@/config/ores';

export type BuildingGroup = 'Transport' | 'Power' | 'Military' | 'Society' | 'Settlement' | 'State' | 'Public life' | 'Future' | 'Resources' | 'Industry';

/** How much more a resource building draws from its province's deposits of the kind it works (our pick). */
export const WORKS_BONUS = 0.5;
/** Construction takes this share of the table's days (the owner found it slow): a plantation in about ten turns, not twenty-five. */
export const BUILD_PACE = 0.4;
export type Water = 'coast' | 'river' | 'water' | /** On a zone beside any river, great or small. */ 'bank';

export interface Effects {
  gdp?: number; trade?: number; living?: number; legitimacy?: number;
  pollution?: number; power?: number; research?: number; security?: number; defence?: number;
}

export interface BuildingDef {
  code: string;
  /** The plain name; also the key in BUILD_RULES. */
  name: string;
  group: BuildingGroup;
  /** $ at rich-world rates, before price level and ground. */
  cost: number;
  days: number;
  /** Yearly upkeep as a share of cost. */
  upkeep: number;
  /** Terrains it cannot stand on. */
  ban: readonly TerrainId[];
  /** If set, ONLY these terrains. */
  only?: readonly TerrainId[];
  /** Must touch: the sea, a navigable river, or either. */
  water?: Water;
  /** Least people in the province. */
  minPop?: number;
  /** People it serves (default 1M). */
  covers?: number;
  /** A country has one of these. */
  one?: boolean;
  /** Another building that must stand in the province first. */
  beside?: string;
  /** Research needed (config/research); absent = open from the start. */
  tech?: string;
  /** How much a player may stack in one province. */
  max: number;
  eff: Effects;
  /** One plain line for the build menu. */
  says: string;
  /** Stands in a sea province, not on land. */
  atSea?: boolean;
  /** At sea: one of these deposits must lie under the cell. */
  needs?: readonly string[];
}

const STEEP: TerrainId[] = ['MOUNTAINS', 'ALPINE'];
const SOFT: TerrainId[] = ['WETLAND', 'SWAMP', 'MANGROVE'];
const BROKEN: TerrainId[] = [...STEEP, 'HIGHLANDS'];
const FROZEN: TerrainId[] = ['TUNDRA', 'POLAR'];
const BASE: TerrainId[] = [...STEEP, ...SOFT, 'POLAR']; // anything big: no cliffs, no bog, no ice sheet

/** The legacy development kinds (the six slots, the installations and the
 *  resource sites the map already draws). Kept exactly as the UI had them. */
const LEGACY: Record<string, readonly TerrainId[]> = {
  Airfield: [...BROKEN, ...SOFT, 'RAINFOREST', 'POLAR', 'HILLS'],
  'Wheat farm': [...BROKEN, ...SOFT, ...FROZEN, 'DESERT', 'RAINFOREST', 'TAIGA'],
  'Rice paddies': [...BROKEN, ...FROZEN, 'DESERT'],
  Ranch: [...STEEP, ...SOFT, 'POLAR', 'DESERT', 'RAINFOREST'],
  Plantation: [...STEEP, ...FROZEN, 'DESERT'],
  Industry: [...STEEP, ...SOFT, 'POLAR'],
  'City district': [...STEEP, ...SOFT, 'POLAR'],
  'Rail hub': [...STEEP, ...SOFT, 'POLAR'],
  Sawmill: ['DESERT', 'POLAR', 'TUNDRA'],
  // the slots the legacy table did not name
  Port: ['POLAR'],
  Fortification: [],
  Barracks: [...STEEP, ...SOFT, 'POLAR'],
};

/** Which plain kind each development slot is (config/infrastructure DevSlotId). */
export const SLOT_KIND = {
  infrastructure: 'Rail hub',
  industry: 'Industry',
  fortification: 'Fortification',
  port: 'Port',
  airfield: 'Airfield',
  special: 'City district',
} as const;
/** What the player reads for a kind: an airfield and a port earn money, an air base and a naval base carry units (docs/SPEC_CLEAR_PLAY.md 10). */
const SHOWN: Record<string, string> = { Airfield: 'Civil airfield', Port: 'Trading port' };
export const shownKind = (kind: string): string => SHOWN[kind] ?? kind;
/** The kind an installation is raised as. */
export const INSTALLATION_KIND = { ACADEMY: 'Barracks', AIR_BASE: 'Airfield', NAVAL_YARD: 'Port' } as const;

/** The tab a building stands under in the build list: the fishery feeds us, so it is a resource; what makes or refines Power and fuel is Energy. */
export const tabOf = (d: { code: string; group: BuildingGroup }): string => (d.code === 'SEA-03' ? 'Resources' : d.group);

const D = (code: string, name: string, group: BuildingGroup, cost: number, days: number, upkeep: number, ban: readonly TerrainId[], eff: Effects, says: string, o: Partial<BuildingDef> = {}): BuildingDef =>
  ({ code, name, group, cost, days, upkeep, ban, eff, says, max: 1, ...o });

const bn = 1e9;
export const BUILDINGS: BuildingDef[] = [
  // ---- Transport (roads, highways and rail are LINKS: config/roads) -------
  D('TRN-03', 'Bridge', 'Transport', 0.3 * bn, 240, 0.02, [], { gdp: 0.021, trade: 0.03, defence: -0.1 }, 'Carries a road or rail over a river; armies cross it at full pace, and it can be bombed.', { water: 'river', max: 2 }),
  D('TRN-04', 'Tunnel', 'Transport', 1.5 * bn, 720, 0.015, [], { gdp: 0.009, trade: 0.04 }, 'Takes a road or rail through a mountain or ridge that has no pass.', { only: ['MOUNTAINS', 'ALPINE', 'HIGHLANDS', 'HILLS'], max: 2 }),
  D('TRN-06', 'Supply depot', 'Transport', 0.15 * bn, 120, 0.03, BASE, { defence: 0.05 }, 'Holds 2M more barrels of oil, 200K t of food and 2K t of ammunition. Feeds troops further into enemy land.', { max: 2 }),
  D('TRN-07', 'Grain and fuel reserves', 'Transport', 0.4 * bn, 240, 0.02, BASE, {}, 'Silos and tanks for a bad year: room for 6M barrels of oil, 600K t of food and 6K t of ammunition.', { max: 2 }),
  D('TRN-08', 'Logistics hub', 'Transport', 0.5 * bn, 300, 0.05, BASE, { trade: 0.04, gdp: 0.004, power: -0.02 }, 'Warehouses, lorries and a yard that never sleeps.', {}),
  // ---- Resources: only where the deposit is (`needs`), one works for each (config/ores); each adds WORKS_BONUS of it (sim/stockpiles) ----
  ...Object.entries(ORES).map(([res, x]) => D(x.code, x.works, 'Resources', x.cost * bn, x.days, 0.03, GROUND[x.on]({ broken: BROKEN, steep: STEEP, soft: SOFT, frozen: FROZEN }), { gdp: ORE_MONEY[x.money], ...(x.trade ? { trade: x.trade } : {}), ...(x.living ? { living: x.living } : {}), ...(x.pollution ? { pollution: x.pollution } : {}) }, `${onlyOf(res)}.`, { needs: [res], ...(x.coast ? { water: 'coast' as const } : {}) })),
  // ---- Power and fuel ------------------------------------------------------
  // At sea: on a sea province in our own waters, one of each. Figures are the owner-approved kinds at our own pick of cost.
  D('SEA-01', 'Offshore rig', 'Power', 3 * bn, 900, 0.04, [], { gdp: 1.0, trade: 0.5, pollution: 4 }, 'Drills the oil or gas under this water.', { atSea: true, needs: ['oil', 'gas'] }),
  D('SEA-02', 'Offshore wind farm', 'Power', 1.6 * bn, 500, 0.03, [], { power: 0.4, pollution: 0 }, 'Turbines in our own waters: Power from the sea wind. It burns nothing.', { atSea: true }),
  D('SEA-03', 'Sea fishery', 'Power', 0.35 * bn, 240, 0.03, [], { gdp: 0.12, trade: 0.05 }, 'Boats and cages on the shoals of this water: food every turn, as much as the water holds.', { atSea: true, needs: ['fish'] }),
  D('PWR-01', 'Coal power station', 'Power', 2 * bn, 900, 0.035, BASE, { power: 1.0, pollution: 14, gdp: 0.005, living: -0.6 }, 'A great deal of Power, dirty, and it burns the most Energy.', { covers: 3e6 }),
  D('PWR-07', 'Gas power station', 'Power', 1.1 * bn, 420, 0.045, BASE, { power: 1.0, pollution: 7, gdp: 0.002, living: -0.3 }, 'Quick to build, half as dirty as coal, and it burns less Energy. It costs more to keep.', { covers: 3e6 }),
  D('PWR-08', 'Oil power station', 'Power', 0.8 * bn, 280, 0.05, BASE, { power: 1.0, pollution: 11, gdp: 0.002, living: -0.4 }, 'The quickest station to build, and it stands anywhere. It burns oil that the army and the ships want too.', { covers: 3e6 }),
  D('PWR-02', 'Nuclear power station', 'Power', 9 * bn, 1050, 0.03, BASE, { power: 1.2, pollution: 1, gdp: 0.01, security: -0.3 }, 'A great deal of clean Power for a little uranium every turn. Needs cooling water and years of work.', { water: 'water', tech: 'reactors' }),
  D('PWR-03', 'Solar farm', 'Power', 0.6 * bn, 330, 0.02, ['POLAR', 'RAINFOREST', 'MANGROVE', 'SWAMP', 'TAIGA'], { power: 0.35, pollution: 0 }, 'Power from the sun: it burns nothing. Best in deserts and open plains.'),
  D('PWR-04', 'Wind farm', 'Power', 0.8 * bn, 400, 0.025, ['RAINFOREST', 'MANGROVE', 'SWAMP'], { power: 0.3, pollution: 0 }, 'Power from the wind: it burns nothing. Best on hills and coasts.'),
  D('PWR-05', 'Dam', 'Power', 5 * bn, 1000, 0.015, [], { power: 0.8, pollution: 0, gdp: 0.015, living: 0.3, defence: -0.1 }, 'Power from a river: it burns nothing, and there are far fewer floods where it stands. It drowns a valley.', { water: 'river', only: ['HILLS', 'HIGHLANDS', 'MOUNTAINS', 'ALPINE', 'FOREST', 'TAIGA'] }),
  D('PWR-09', 'Battery store', 'Power', 0.7 * bn, 240, 0.03, SOFT, { gdp: 0.002 }, 'Halls of batteries that keep the noon for the night.', { max: 2, tech: 'batteries' }),
  D('PWR-06', 'Refinery', 'Power', 6 * bn, 950, 0.04, BASE, { gdp: 0.1, trade: 0.04, pollution: 12, power: -0.15 }, 'Gets more fuel out of every barrel: the country needs less oil every turn.', { tech: 'refining' }),
  // ---- Military sites (MIL-01 barracks and MIL-02 naval base are installations) ----
  D('MIL-03', 'Missile silo', 'Military', 0.5 * bn, 540, 0.05, [...SOFT, 'RAINFOREST'], { defence: 0.05, security: 0.2 }, 'A hardened launch site: holds any missile in our stock and fires where we aim it.', { max: 3 }),
  // Air defence and bunkers go up level by level and share their zone with what stands there (config/levels)
  D('MIL-04', 'Air defence site', 'Military', 0.15 * bn, 70, 0.05, SOFT, { defence: 0.02 }, 'Air defence, level 1: guns that shoot at aircraft and cruise missiles over this province. It shares its zone, and can be raised to missiles.', { max: 3, tech: 'airDefence' }),
  D('MIL-07', 'Shield site', 'Military', 0.4 * bn, 140, 0.07, SOFT, { defence: 0.04, power: -0.01 }, 'Air defence, level 2: short-range missiles and radar that stop aircraft and cruise missiles over the provinces around it. It can be damaged; a destroyed one is rebuilt.', { max: 3, tech: 'longAirDefence' }),
  D('MIL-08', 'Large shield site', 'Military', 1.6 * bn, 270, 0.09, SOFT, { defence: 0.06, power: -0.04 }, 'Air defence, level 3: long-range missiles and radar that cover a whole region, bombers and ballistic missiles included. It can be damaged; a destroyed one is rebuilt.', { max: 3, tech: 'longAirDefence' }),
  D('MIL-09', 'Trenches', 'Military', 0.04 * bn, 35, 0.03, SOFT, { defence: 0.02 }, 'Bunkers, level 1: trenches and dugouts. Brigades on this zone are hit less by strikes and shells, and the province holds better.', { max: 4 }),
  D('MIL-10', 'Bunkers', 'Military', 0.25 * bn, 112, 0.03, SOFT, { defence: 0.05 }, 'Bunkers, level 2: concrete. A third of what would hit the brigades here is stopped, and raids and attacks on the province cost more.', { max: 4 }),
  D('MIL-11', 'Deep bunkers', 'Military', 1 * bn, 224, 0.03, SOFT, { defence: 0.1, power: -0.01 }, 'Bunkers, level 3: halls deep under ground. Half of what would hit the brigades here is stopped, even from a nuclear weapon.', { max: 4 }),
  D('MIL-06', 'Ammunition factory', 'Military', 0.6 * bn, 56, 0.04, BASE, { power: -0.03 }, 'Makes 400 t of ammunition a turn. It can grow into a weapons factory that makes weapons for the infantry as well.', { max: 3 }),
  D('MIL-05', 'Radar station', 'Military', 0.3 * bn, 200, 0.04, SOFT, { security: 0.3, power: -0.01 }, 'Early warning: nobody surprises us from the air near it, and our air defence there hits more.', { max: 2, tech: 'radar' }),
  D('MIL-12', 'City garrison', 'Military', 0.15 * bn, 210, 0.08, BASE, { security: 0.3, power: -0.004 }, 'Soldiers and armed police who know every street of the town.', {}),
  D('MIL-13', 'Command bunker', 'Military', 0.5 * bn, 330, 0.05, SOFT, { security: 0.2, power: -0.02 }, 'Generals, maps and radios under ten metres of concrete.', { tech: 'commandPosts' }),
  D('MIL-14', 'Recruiting office', 'Military', 0.06 * bn, 120, 0.1, STEEP, { power: -0.002 }, 'A desk, a doctor and a uniform.', { covers: 3e6 }),
  D('MIL-15', 'Training ground', 'Military', 0.3 * bn, 240, 0.06, [...SOFT, 'POLAR'], { power: -0.004 }, 'Open ground with ranges and a village of empty houses.', { }),
  D('MIL-16', 'Laser defence site', 'Military', 2.4 * bn, 300, 0.05, SOFT, { defence: 0.07, power: -0.12 }, 'Air defence, level 4: a beam of light. It covers as much as the large shield site, hits more, and needs Power instead of missiles.', { max: 3, tech: 'directedEnergy' }),
  D('MIL-18', 'Enrichment plant', 'Military', 2.2 * bn, 720, 0.03, BASE, { power: -0.12, security: -0.2 }, 'Turns 3 t of uranium a turn into 5 kg of weapon fuel. Whoever sees it asks what it is for.', { tech: 'enrichment' }),
  D('MIL-19', 'Warhead plant', 'Military', 3 * bn, 900, 0.03, BASE, { power: -0.05, security: -0.2 }, 'Builds nuclear warheads by order, out of weapon fuel, electronics, alloys and explosives.', { tech: 'tacticalBomb' }),
  D('MIL-17', 'Military academy', 'Military', 0.6 * bn, 360, 0.06, BASE, { power: -0.01 }, 'Officers learn their trade here, and new kinds of infantry are worked out: paratroopers and special forces.', { max: 1 }),
  // ---- Industry: what the made stocks come from (config/armsDictionary WORKS) ----
  D('IND-01', 'Steelworks', 'Industry', 1.4 * bn, 300, 0.04, BASE, { gdp: 0.02, trade: 0.02, pollution: 9, power: -0.12 }, `Turns 1,600 tonnes of materials into 1,000 tonnes of steel a turn. Bases, plants, ships and tanks are built of it.`, { max: 3 }),
  D('IND-02', 'Recycling plant', 'Industry', 0.7 * bn, 210, 0.04, BASE, { gdp: 0.012, trade: 0.01, pollution: -2, power: -0.08 }, `Melts down the scrap of our towns: 40 tonnes of aluminium a turn, and materials with it.`, { max: 3, minPop: 100_000 }),
  D('IND-03', 'Electronics plant', 'Industry', 3 * bn, 420, 0.04, BASE, { gdp: 0.045, trade: 0.05, pollution: 2, power: -0.1 }, `Turns 4 tonnes of rare materials into 4 tonnes of electronics a turn: every guided weapon and radar needs them.`, { max: 3, tech: 'electronics' }),
  D('IND-04', 'Explosives works', 'Industry', 1.2 * bn, 270, 0.04, BASE, { gdp: 0.018, trade: 0.02, pollution: 10, power: -0.06 }, `Turns 100 barrels of oil and 50 tonnes of Energy into 10 tonnes of explosives a turn, for missiles and shells.`, { max: 3, tech: 'explosives' }),
  D('IND-05', 'Missile factory', 'Industry', 2.2 * bn, 360, 0.04, BASE, { gdp: 0.02, trade: 0.01, pollution: 4, power: -0.08 }, 'Makes one type of missile at a time, for our launchers, ships and silos.', { max: 2, tech: 'rocketry' }),
  D('IND-06', 'Aircraft factory', 'Industry', 3 * bn, 540, 0.05, BASE, { gdp: 0.025, trade: 0.015, pollution: 3, power: -0.1 }, 'Makes aircraft one by one. Eighteen of a kind can be recruited as a squadron.', { max: 2, tech: 'airframes' }),
  D('IND-07', 'Naval shipyard', 'Industry', 3.5 * bn, 600, 0.05, BASE, { gdp: 0.03, trade: 0.02, pollution: 5, power: -0.1 }, 'Builds warships, one hull at a time on each slip. It grows out of a naval base of ours in the province.', { max: 1, water: 'coast', tech: 'shipbuilding' }),
  D('IND-08', 'Tank and gun factory', 'Industry', 2.2 * bn, 420, 0.04, BASE, { gdp: 0.025, trade: 0.015, pollution: 5, power: -0.09 }, 'Makes tanks, guns and carriers. A brigade is recruited out of what it has made.', { max: 2, tech: 'engines' }),
  D('IND-09', 'Arms design bureau', 'Industry', 0.4 * bn, 330, 0.08, BASE, { research: 30, power: -0.02 }, 'Engineers who draw the next tank while this one is still being built.', { tech: 'designOffice' }),
  D('IND-10', 'Fertiliser plant', 'Industry', 0.8 * bn, 330, 0.04, BASE, { gdp: 0.012, trade: 0.01, pollution: 5, power: -0.05 }, 'Turns the phosphate of our mines, or bought materials, into food for the fields.', { max: 2 }),
  D('IND-11', 'Robot factory', 'Industry', 2.6 * bn, 420, 0.05, BASE, { gdp: 0.07, trade: 0.04, pollution: 1, power: -0.1 }, 'It builds the arms that build everything else.', { tech: 'robots' }),
  // ---- Society -------------------------------------------------------------
  D('CIV-01', 'Hospital', 'Society', 0.4 * bn, 540, 0.06, BASE, { living: 1.6, power: -0.02 }, 'Halves the risk of a fever here. Brigades here and next door recover half as fast again.', { covers: 2e6, max: 4 }),
  D('CIV-02', 'University', 'Society', 0.5 * bn, 720, 0.05, BASE, { research: 72, living: 0.8, power: -0.03 }, 'Trains engineers and doctors and drives research.', { covers: 5e6, max: 3 }),
  D('CIV-03', 'Refugee camp', 'Society', 0.05 * bn, 60, 0.12, [...STEEP, 'POLAR', 'SWAMP'], { living: -0.2, pollution: 2 }, 'Shelters people driven from their homes; keeps unrest down, costs a lot to run.', { covers: 1e6, max: 3 }),
  D('CIV-04', 'Fire and rescue station', 'Society', 0.12 * bn, 200, 0.07, BASE, { living: 0.3, power: -0.004 }, 'Crews, engines and shelters for the night: what is hit burns less.', { covers: 2e6, max: 2 }),
  D('CIV-05', 'Civil shelters', 'Society', 0.25 * bn, 300, 0.02, BASE, { security: 0.1 }, 'Deep rooms under the streets with water and beds. Sirens send people down.', { covers: 2e6 }),
  D('CIV-06', 'Waterworks', 'Society', 0.3 * bn, 320, 0.05, BASE, { living: 1.1, power: -0.02 }, 'Clean water and sewers: fewer sick children, and a town that can grow.', { covers: 3e6, max: 2 }),
  D('CIV-07', 'Technical college', 'Society', 0.15 * bn, 300, 0.07, BASE, { living: 0.3, research: 14, power: -0.008 }, 'Welders, fitters and machinists for the factories. Its pupils come from a school in the province.', { covers: 2e6, beside: 'LIF-01' }),
  D('CIV-08', 'Medicine laboratory', 'Society', 0.45 * bn, 360, 0.06, BASE, { living: 0.5, research: 30, power: -0.03 }, 'Vaccines and medicines of our own.', { covers: 2e7, tech: 'medicine' }),
  D('CIV-09', 'Desalination plant', 'Society', 0.9 * bn, 420, 0.05, [...STEEP, 'POLAR'], { living: 0.6, pollution: 1, power: -0.15 }, 'Turns the sea into water for towns and fields.', { covers: 4e6, water: 'coast', tech: 'desalination' }),
  // ---- Settlements (how a place is built up) --------------------------------
  D('CIV-10', 'River wall', 'Society', 0.18 * bn, 300, 0.02, ['DESERT', 'POLAR'], { living: 0.1, power: -0.003 }, 'Walls, gates and pumps along the river: when it rises, it stays in its bed.', { water: 'bank', max: 1 }),
  D('SOC-01', 'Village', 'Settlement', 0.02 * bn, 90, 0.04, ['POLAR'], { living: 0.2 }, 'A farming village: homes, a well and a track to market.', { max: 4, covers: 2e5 }),
  D('SOC-02', 'Suburb', 'Settlement', 0.25 * bn, 360, 0.03, BASE, { living: 1.0, gdp: 0.019, pollution: 2, power: -0.1 }, 'Housing around a town: more people, more commuters, more cars.', { minPop: 100_000, covers: 1e6, max: 3 }),
  D('SOC-03', 'Informal settlement', 'Settlement', 0.01 * bn, 45, 0.02, [...STEEP, 'POLAR'], { living: -0.5, pollution: 3, gdp: 0.0008 }, 'Cheap housing thrown up by need: shelters people at once, with no water or sewers.', { minPop: 200_000, covers: 1e6, max: 4 }),
  D('SOC-04', 'City skyline', 'Settlement', 1.2 * bn, 900, 0.03, BASE, { gdp: 0.027, trade: 0.05, living: 0.9, pollution: 5, power: -0.4 }, 'A dense business and residential core: a city that earns.', { minPop: 1_000_000, covers: 3e6 }),
  D('SOC-05', 'Housing blocks', 'Settlement', 0.35 * bn, 330, 0.03, BASE, { living: 0.8, gdp: 0.012, pollution: 1, power: -0.06 }, 'Flats for thousands of families: people move in from the country round about.', { minPop: 100_000, covers: 1e6, max: 3 }),
  D('SOC-06', 'Metro', 'Settlement', 1.8 * bn, 720, 0.04, BASE, { gdp: 0.006, living: 0.8, pollution: -4, power: 0.12 }, 'Trains under the town. It saves more Power than it takes: the cars stay at home.', { minPop: 1_000_000, covers: 4e6, tech: 'metro' }),
  // ---- State ---------------------------------------------------------------
  D('GOV-03', 'Police station', 'State', 0.05 * bn, 120, 0.1, STEEP, { security: 0.8, power: -0.01 }, 'Police for a province: crime down, more foreign agents caught and two of them held, and some freedom gone.', { covers: 5e5, max: 6 }),
  D('GOV-05', 'Central bank', 'State', 0.35 * bn, 540, 0.03, BASE, { legitimacy: 0.8, power: -0.02 }, 'Keeps the currency steady: the state pays a tenth less on its debt.', { covers: 50e6, one: true }),
  D('GOV-06', 'Cyber command', 'State', 0.45 * bn, 360, 0.06, STEEP, { security: 1.2, research: 24, power: -0.08 }, 'Makes a cyber attack likelier to work and lets it wreck factories. Halves the chance of one against us.', { covers: 50e6, tech: 'cyber' }),
  D('GOV-07', 'Courthouse', 'State', 0.15 * bn, 270, 0.07, STEEP, { security: 0.4, gdp: 0.0009, power: -0.004 }, 'Judges nobody can buy: contracts hold, and officials think twice.', { covers: 2e6, max: 2 }),
  D('GOV-08', 'Broadcast centre', 'State', 0.2 * bn, 240, 0.08, STEEP, { legitimacy: 0.7, power: -0.02 }, 'Our own news in every home, before theirs.', { covers: 1e7, max: 2 }),
  D('GOV-09', 'Foreign institute', 'State', 0.25 * bn, 300, 0.09, BASE, { legitimacy: 0.2, power: -0.004 }, 'Our language, our films and places for their students.', { covers: 1e7 }),
  D('GOV-10', 'Stock exchange', 'State', 0.6 * bn, 420, 0.04, BASE, { gdp: 0.01, trade: 0.012, power: -0.03 }, 'Money from all over the world looks for work here.', { minPop: 1_000_000, covers: 50e6, tech: 'markets', one: true }),
  D('GOV-11', 'Customs house', 'State', 0.12 * bn, 210, 0.07, BASE, { trade: 0.045, security: 0.2, power: -0.004 }, 'Every box is counted, and the smugglers go elsewhere.', { covers: 2e6 }),
  D('GOV-12', 'Intelligence office', 'State', 0.3 * bn, 300, 0.1, STEEP, { security: 0.5, power: -0.02 }, 'It trains our agents and hunts theirs.', { covers: 1e7 }),
  // ---- Public life -----------------------------------------------------------
  D('LIF-01', 'School', 'Public life', 0.04 * bn, 270, 0.07, STEEP, { living: 0.7, research: 12 }, 'Teaches a district\'s children; pays back for a generation.', { covers: 3e5, max: 8 }),
  D('LIF-02', 'Market', 'Public life', 0.03 * bn, 120, 0.05, STEEP, { trade: 0.03, gdp: 0.0075, living: 0.3 }, 'A trading place: goods and gossip.', { covers: 4e5, max: 6 }),
  D('LIF-05', 'Civil airport', 'Public life', 0.9 * bn, 540, 0.05, LEGACY.Airfield, { trade: 0.06, gdp: 0.073, pollution: 3, power: -0.05 }, 'Passengers and cargo by air; the same flat ground as an airfield.', { minPop: 300_000 }),
  D('LIF-06', 'Sports park', 'Public life', 0.1 * bn, 210, 0.06, STEEP, { living: 0.5 }, 'Pitches, a pool and shade for the evenings.', { covers: 1e6, max: 2 }),
  D('LIF-07', 'Memorial', 'Public life', 0.04 * bn, 150, 0.03, [], { legitimacy: 0.2 }, 'The names of those who did not come home.', { covers: 2e6 }),
  D('LIF-08', 'Monument', 'Public life', 0.3 * bn, 400, 0.03, [], {}, 'We choose its shape, its name and what it stands for. It means more with every year.', { covers: 5e6 }),
  // ---- Future developments (a tech year and research gate each) ---------------
  D('NXT-01', 'Fusion power station', 'Future', 18 * bn, 1050, 0.03, BASE, { power: 2.0, pollution: 0, gdp: 0.02 }, 'Power from the fusion of hydrogen: clean and nearly limitless.', { tech: 'fusion', water: 'water' }),
  D('NXT-05', 'Spaceport', 'Future', 6 * bn, 980, 0.04, [...BASE, 'HILLS', 'HIGHLANDS', 'RAINFOREST'], { research: 150, trade: 0.02, legitimacy: 1.2, pollution: 3, power: -0.1 }, 'Launches satellites; a name in the world and the road to orbit.', { water: 'coast', tech: 'spaceflight' }),
  D('NXT-06', 'Data centre', 'Future', 1.4 * bn, 360, 0.06, BASE, { research: 60, gdp: 0.018, power: -0.5, pollution: 1 }, 'Rows of servers: the machine that runs the country.', { tech: 'datacentres' }),
  D('NXT-12', 'Research campus', 'Future', 1.6 * bn, 540, 0.07, BASE, { research: 110, living: 0.3, power: -0.08 }, 'Laboratories, workshops and a guest house for the scientists of our allies.', { covers: 5e6, tech: 'campus' }),
  D('NXT-07', 'Drone port', 'Future', 0.7 * bn, 300, 0.05, [...BROKEN, ...SOFT], { defence: 0.06, trade: 0.02, power: -0.08 }, 'Hangars and pads for swarms of drones: the province is harder to take.', { max: 2, tech: 'drones' }),
  D('NXT-10', 'Satellite ground station', 'Future', 0.5 * bn, 300, 0.05, BASE, { research: 30, security: 0.6, power: -0.05 }, 'Talks to satellites: imagery, signals and navigation.', { tech: 'satellites' }),
];

export const BUILDING_BY_CODE = new Map(BUILDINGS.map((b) => [b.code, b]));
export const BUILDING_BY_NAME = new Map(BUILDINGS.map((b) => [b.name, b]));

/** The terrains each kind cannot stand on (P-040): the UI imports this. A
 *  building with an `only` list bans every other terrain. */
export const BUILD_RULES: Record<string, readonly TerrainId[]> = {
  ...LEGACY,
  ...Object.fromEntries(BUILDINGS.map((b) => [b.name, b.only ? TERRAINS.filter((t) => !b.only!.includes(t)) : b.ban])),
};

export const allowed = (kind: string, terrain: TerrainId | null): boolean => !terrain || !BUILD_RULES[kind]?.includes(terrain);

/** Plain reason a kind cannot stand on this ground, or null. */
export function groundReason(kind: string, terrain: TerrainId | null, names: Record<TerrainId, string>): string | null {
  if (allowed(kind, terrain)) return null;
  const b = BUILDING_BY_NAME.get(kind);
  return b?.only ? `${kind} is built only on ${b.only.map((t) => names[t].toLowerCase()).join(', ')}` : `${kind} cannot be built on ${names[terrain!].toLowerCase()}`;
}

/** What a damaged development gives (P-041): output share, and what repair costs. */
export const DAMAGE = {
  /** Raw ground (an oil zone, a wheat zone) that is struck gives nothing for this many turns, whether or not works stand on it; its holder can pay to have it back in `groundFast`. */
  groundTurns: 12, groundFast: 4,
  /** ...at this price, whatever the ground ($, before the price level). */
  groundPrice: 0.05e9,
  /** An AI nation orders a repair after this many days, and pays for it by the turn as we do; it asks again every week while it cannot. */
  aiWaitDays: 28,
};

/** What saves fuel: a refinery stretches the oil, cane is burnt for Power. A country cannot save more than so much of what it uses (`most`). */
export const SAVES_FUEL = { most: { POWER: 0.9, OIL: 0.1 }, oil: { 'PWR-06': 100 } as Readonly<Record<string, number>>, power: { [ORES.sugar.code]: CANE } as Readonly<Record<string, number>> } as const;

export const BUILD_RULES_OF = {
  /** Output ramps in over this many days after completion (traffic and trust). */
  rampDays: 60,
  /** AI nations start a building about this often (months) when they are rich enough. */
  aiEveryMonths: 10,
  aiMinGdp: 5e10,
};

/** The first years go faster (play test 3: a solar farm took 284 days, a refinery 948; nothing to see for most of a year). Build time runs at `mult` of its figure at the start and reaches the full figure after `years`. */
export const EARLY = { years: 3, mult: 0.5 };
