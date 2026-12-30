/**
 * ============================================================================
 *  AETHERION — RESEARCH TREE  (P-041; single source of truth)
 * ============================================================================
 *  The future buildings (NXT-*, GOV-06) and the future forces (FUT-*, SPC-*,
 *  when they become units) are gated by research. A nation earns research
 *  points each year from its economy, plus what universities, schools, data
 *  centres and spaceports add; it works on two to four projects at a time.
 *
 *  How long a project takes is set by its size and by how strong the country's science is (PACE), 10 to 40 turns; what it asks for stands in PROJECTS.
 */
export const BRANCHES = ['Basics', 'Land', 'Infantry', 'Air', 'Sea', 'Missiles', 'Industry', 'Power', 'Science', 'State'] as const;
export type Branch = (typeof BRANCHES)[number];
export interface Tech {
  id: string;
  name: string;
  branch: Branch;
  /** Earliest year it can be started. */
  year: number;
  /** Research points. */
  cost: number;
  needs: string[];
  /** Forces of this generation or newer (sim/military) had it before the campaign began. */
  gen?: number;
  /** Only these countries know it from the start, whatever their industry. */
  start?: readonly string[];
  /** These know it from the start as well, though they buy a part of what it needs. */
  also?: readonly string[];
  /** Whoever makes this much a year (billions of dollars) knew it before the campaign began. */
  economy?: number;
  /** Plain line for the tree. */
  says: string;
  /** Building codes it opens (checked against config/buildings `tech`), plus unit codes for FUT/SPC. */
  unlocks: string[];
  /** What it saves, as a share off (0.1 = 10% less): stacks with the other techs, never below half. */
  perk?: Partial<Record<Perk, number>>;
}

export type Perk = 'buildCost' | 'buildDays' | 'raiseCost' | 'raiseTurns';
export const PERK_FLOOR = 0.5;

/** Those who have the bomb today. */
export const NUCLEAR_STATES: readonly string[] = ['USA', 'RUS', 'CHN', 'FRA', 'GBR', 'IND', 'PAK', 'ISR', 'PRK'];
/** Who makes these things today, by their own work (the world at the end of 2025; docs/SPEC_DOMINATION.md 10.1). */
const TURBOFAN = ['USA', 'RUS', 'CHN', 'FRA', 'GBR'], JET = [...TURBOFAN, 'DEU', 'JPN', 'UKR'];
const PLANES = [...JET, 'ITA', 'ESP', 'SWE', 'KOR', 'IND', 'TUR', 'BRA', 'ISR', 'CAN', 'IRN', 'POL', 'CZE', 'TWN', 'ZAF', 'IDN', 'PAK', 'ARG', 'ROU', 'SRB', 'NLD', 'CHE'];
const MOTORS = [...JET, 'ITA', 'ESP', 'SWE', 'KOR', 'IND', 'TUR', 'BRA', 'ISR', 'CAN', 'IRN', 'POL', 'CZE', 'ZAF', 'AUT', 'CHE', 'FIN', 'ROU', 'SRB', 'BLR', 'PRK'];
const ROCKETS = [...JET, 'ITA', 'SWE', 'KOR', 'IND', 'TUR', 'BRA', 'ISR', 'IRN', 'PAK', 'PRK', 'TWN', 'ZAF', 'NOR'];
const RADARS = [...JET, 'ITA', 'ESP', 'SWE', 'NLD', 'KOR', 'IND', 'TUR', 'ISR', 'IRN', 'POL', 'CZE', 'AUS', 'NOR', 'CAN', 'PRK', 'BLR', 'ZAF', 'TWN', 'PAK', 'DNK'];
const YARDS = [...JET, 'ITA', 'ESP', 'SWE', 'NLD', 'KOR', 'IND', 'TUR', 'NOR', 'DNK', 'FIN', 'POL', 'CAN', 'AUS', 'SGP', 'TWN', 'IRN', 'PAK', 'IDN', 'BRA', 'PRK', 'ZAF', 'EGY'];
export const TECHS: Tech[] = [
  // the base technologies: they open little by themselves but the way on
  { id: 'metallurgy', name: 'Metallurgy', branch: 'Basics', year: 2026, cost: 250, needs: [], economy: 25, also: ['PRK'], says: 'Steels and light metals that bear great heat and load.', unlocks: [] },
  { id: 'explosives', name: 'Military explosives', branch: 'Basics', year: 2026, cost: 200, needs: [], economy: 100, also: ['PRK', 'SRB', 'BLR', 'TWN', 'UKR'], says: 'Explosives and propellants that are safe to store and sure to work.', unlocks: ['IND-04'] },
  { id: 'refining', name: 'Oil refining', branch: 'Basics', year: 2026, cost: 200, needs: [], economy: 25, also: ['PRK'], says: 'Crude oil into fuel for engines.', unlocks: ['PWR-06'] },
  { id: 'electronics', name: 'Electronics', branch: 'Basics', year: 2026, cost: 500, needs: ['metallurgy'], economy: 240, also: ['PRK', 'UKR', 'BLR', 'CZE', 'HUN', 'SVK', 'EST', 'TWN', 'SRB'], says: 'Circuits of our own: everything that sees, steers or reckons begins here.', unlocks: ['IND-03'] },
  { id: 'engines', name: 'Heavy engines', branch: 'Basics', year: 2026, cost: 500, needs: ['metallurgy'], start: MOTORS, says: 'Engines that move forty tonnes over a field, or turn a rotor.', unlocks: ['IND-08'] },
  { id: 'jetEngines', name: 'Jet engines', branch: 'Basics', year: 2026, cost: 1500, needs: ['engines'], start: JET, says: 'Blades that turn in fire. Few countries in the world make them.', unlocks: [] },
  { id: 'turbofans', name: 'Turbofans', branch: 'Basics', year: 2026, cost: 2200, needs: ['jetEngines'], start: TURBOFAN, says: 'Jet engines that carry a heavy aircraft far, or past the speed of sound without burning twice the fuel.', unlocks: [] },
  { id: 'airframes', name: 'Airframes', branch: 'Basics', year: 2026, cost: 500, needs: ['metallurgy'], start: PLANES, says: 'Wings and hulls that are light and do not break.', unlocks: ['IND-06'] },
  { id: 'rocketry', name: 'Rocket engines', branch: 'Basics', year: 2026, cost: 700, needs: ['explosives', 'metallurgy'], start: ROCKETS, says: 'Motors that burn evenly from the first second to the last.', unlocks: ['IND-05'] },
  { id: 'guidance', name: 'Guidance', branch: 'Basics', year: 2026, cost: 700, needs: ['electronics'], start: ROCKETS, says: 'A weapon that knows where it is and where it must go.', unlocks: [] },
  { id: 'radar', name: 'Radar', branch: 'Basics', year: 2026, cost: 600, needs: ['electronics'], start: RADARS, says: 'Eyes that see through night and cloud.', unlocks: ['MIL-05'] },
  { id: 'datacentres', name: 'Computing', branch: 'Basics', year: 2026, cost: 700, needs: ['electronics'], economy: 1000, also: ['ISR', 'SGP', 'TWN', 'SWE', 'NLD', 'CHE', 'NOR', 'FIN', 'DNK', 'IRL', 'BEL', 'AUT', 'ARE', 'POL'], says: 'Machines that reckon for a whole state: data centres, and all that is designed on them.', unlocks: ['NXT-06'] },
  { id: 'newRadar', name: 'Advanced radar', branch: 'Basics', year: 2026, cost: 1500, needs: ['radar', 'datacentres'], start: ['USA', 'RUS', 'CHN', 'FRA', 'GBR', 'DEU', 'ITA', 'SWE', 'ISR', 'JPN', 'KOR', 'NLD'], says: 'A radar without moving parts that follows a hundred targets at once.', unlocks: [] },
  { id: 'fireControl', name: 'Fire control', branch: 'Basics', year: 2026, cost: 500, needs: ['electronics'], start: [...RADARS, 'ROU', 'SRB', 'AUT', 'CHE', 'FIN', 'BRA'], says: 'A gun that hits while it moves.', unlocks: [] },
  { id: 'composites', name: 'Composite armour', branch: 'Basics', year: 2026, cost: 800, needs: ['metallurgy'], start: ['USA', 'RUS', 'CHN', 'FRA', 'GBR', 'DEU', 'ITA', 'ISR', 'KOR', 'JPN', 'IND', 'TUR', 'POL', 'UKR', 'SWE', 'IRN'], says: 'Layers of ceramic and metal that stop what steel does not.', unlocks: [] },
  { id: 'stealthShaping', name: 'Stealth materials', branch: 'Basics', year: 2026, cost: 2500, needs: ['composites', 'newRadar'], start: ['USA', 'CHN', 'RUS'], says: 'Shapes and skins that send nothing back to the radar.', unlocks: [] },
  { id: 'shipbuilding', name: 'Warship building', branch: 'Basics', year: 2026, cost: 500, needs: ['metallurgy'], start: YARDS, says: 'Hulls that take a hit and stay afloat.', unlocks: ['IND-07'] },
  { id: 'turbines', name: 'Naval turbines', branch: 'Basics', year: 2026, cost: 900, needs: ['shipbuilding', 'engines'], start: ['USA', 'RUS', 'CHN', 'FRA', 'GBR', 'DEU', 'UKR', 'JPN', 'ITA', 'KOR'], says: 'Engines that drive a warship at thirty knots.', unlocks: [] },
  { id: 'sonar', name: 'Sonar', branch: 'Basics', year: 2026, cost: 700, needs: ['shipbuilding', 'electronics'], start: ['USA', 'RUS', 'CHN', 'FRA', 'GBR', 'DEU', 'JPN', 'UKR', 'ITA', 'ESP', 'SWE', 'NLD', 'KOR', 'IND', 'TUR', 'NOR', 'DNK', 'AUS', 'CAN'], says: 'Ears that hear a screw across a sea.', unlocks: [] },
  { id: 'reactors', name: 'Nuclear reactors', branch: 'Basics', year: 2026, cost: 1000, needs: ['metallurgy', 'electronics'], start: ['USA', 'RUS', 'CHN', 'FRA', 'GBR', 'DEU', 'JPN', 'KOR', 'IND', 'CAN', 'SWE', 'ARG', 'CZE', 'UKR'], says: 'A fire that needs no coal and must never go out of hand.', unlocks: ['PWR-02'] },
  // the first designs of each kind
  { id: 'attackJets', name: 'Ground attack jets', branch: 'Air', year: 2026, cost: 200, needs: ['jetEngines', 'airframes'], gen: 2, says: 'A tough jet that flies low over the front.', unlocks: ['ATK-01'] },
  { id: 'helicopters', name: 'Attack helicopters', branch: 'Air', year: 2026, cost: 250, needs: ['engines', 'airframes', 'fireControl'], gen: 3, says: 'It waits behind a hill, and rises when the tanks come.', unlocks: ['HEL-01'] },
  { id: 'castTanks', name: 'Tanks', branch: 'Land', year: 2026, cost: 100, needs: ['engines'], gen: 2, says: 'A gun, tracks and thick steel.', unlocks: ['ARM-01'] },
  { id: 'corvettes', name: 'Corvettes', branch: 'Sea', year: 2026, cost: 100, needs: ['shipbuilding', 'fireControl'], gen: 2, says: 'A small warship that keeps our own waters.', unlocks: ['NAV-04'] },
  { id: 'shortMissiles', name: 'Short-range ballistic missiles', branch: 'Missiles', year: 2026, cost: 200, needs: ['rocketry', 'guidance'], gen: 2, says: 'A ballistic missile that reaches two provinces.', unlocks: [] },
  { id: 'cruiseMissiles', name: 'Cruise missiles', branch: 'Missiles', year: 2026, cost: 300, needs: ['rocketry', 'guidance', 'airframes'], gen: 2, also: ['NOR', 'PRK'], says: 'A small unmanned aircraft with a warhead: it flies low, and far.', unlocks: ['FIR-03'] },
  { id: 'airDefence', name: 'Air defence missiles', branch: 'Missiles', year: 2026, cost: 250, needs: ['radar', 'guidance', 'rocketry'], gen: 2, says: 'A missile that meets aircraft and other missiles in the air.', unlocks: ['ADA-02', 'MIL-04'] },
  { id: 'longAirDefence', name: 'Long-range air defence', branch: 'Missiles', year: 2026, cost: 900, needs: ['airDefence', 'newRadar'], gen: 3.5, also: ['IND'], says: 'One battery that guards the sky over three provinces.', unlocks: ['ADA-03', 'MIL-07', 'MIL-08'] },
  { id: 'procurement', name: 'Public procurement', branch: 'Industry', year: 2026, cost: 150, needs: [], says: 'Bulk contracts: every building costs 10% less.', unlocks: [], perk: { buildCost: 0.1 } },
  { id: 'prefab', name: 'Prefabrication', branch: 'Industry', year: 2026, cost: 150, needs: [], says: 'Parts made in a yard: buildings go up 20% faster.', unlocks: [], perk: { buildDays: 0.2 } },
  { id: 'framework', name: 'Framework contracts', branch: 'Industry', year: 2027, cost: 600, needs: ['procurement'], says: 'Standing builders on call: another 10% off every building.', unlocks: [], perk: { buildCost: 0.1 } },
  { id: 'modular', name: 'Modular construction', branch: 'Industry', year: 2028, cost: 900, needs: ['prefab'], says: 'Whole floors built off site: buildings go up another 20% faster.', unlocks: [], perk: { buildDays: 0.2 } },
  { id: 'reserves', name: 'Reserve system', branch: 'State', year: 2026, cost: 150, needs: [], says: 'Trained reservists fill the ranks: units are raised 25% faster.', unlocks: [], perk: { raiseTurns: 0.25 } },
  { id: 'massProduction', name: 'Mass production', branch: 'Industry', year: 2026, cost: 200, needs: [], says: 'Standard designs on long runs: units cost 10% less to raise.', unlocks: [], perk: { raiseCost: 0.1 } },
  { id: 'warEconomy', name: 'War economy', branch: 'Industry', year: 2028, cost: 900, needs: ['massProduction'], says: 'Factories on a war footing: units cost another 10% less and are raised 15% faster.', unlocks: [], perk: { raiseCost: 0.1, raiseTurns: 0.15 } },
  { id: 'medicine', name: 'Vaccines and medicines', branch: 'Science', year: 2026, cost: 180, needs: [], economy: 1000, also: ['CHE', 'DNK', 'BEL', 'NLD', 'SWE', 'CUB'], says: 'Laboratories that find the cure before the sickness spreads.', unlocks: ['CIV-08'] },
  { id: 'metro', name: 'Metro building', branch: 'State', year: 2026, cost: 250, needs: [], economy: 400, says: 'Tunnels under a living city.', unlocks: ['SOC-06'] },
  { id: 'markets', name: 'Open money markets', branch: 'State', year: 2026, cost: 200, needs: [], economy: 250, says: 'Rules that foreign money trusts.', unlocks: ['GOV-10'] },
  { id: 'desalination', name: 'Water from the sea', branch: 'State', year: 2026, cost: 250, needs: [], start: ['SAU', 'ARE', 'ISR', 'USA', 'ESP', 'AUS', 'KWT', 'QAT', 'BHR', 'OMN', 'SGP'], says: 'Fields where there was only sand.', unlocks: ['CIV-09'] },
  { id: 'batteries', name: 'Great batteries', branch: 'Power', year: 2026, cost: 250, needs: ['electronics'], start: ['USA', 'CHN', 'AUS', 'GBR', 'DEU', 'KOR', 'JPN'], says: 'Sun and wind that last through the night.', unlocks: ['PWR-09'] },
  { id: 'robots', name: 'Factory robots', branch: 'Industry', year: 2026, cost: 400, needs: ['datacentres'], start: ['JPN', 'DEU', 'USA', 'CHN', 'KOR', 'CHE', 'ITA', 'SWE'], says: 'Machines that build machines.', unlocks: ['IND-11'] },
  { id: 'campus', name: 'Joint laboratories', branch: 'Science', year: 2026, cost: 300, needs: [], says: 'Our scientists and those of our allies under one roof.', unlocks: ['NXT-12'] },
  { id: 'designOffice', name: 'Design offices', branch: 'Industry', year: 2026, cost: 200, needs: [], says: 'Engineers who do nothing but the next weapon.', unlocks: ['IND-09'] },
  { id: 'commandPosts', name: 'Hardened command', branch: 'State', year: 2026, cost: 200, needs: [], says: 'Headquarters that go on working under fire.', unlocks: ['MIL-13'] },
  { id: 'cyber', name: 'Cyber warfare', branch: 'Science', year: 2026, cost: 200, needs: ['datacentres'], start: ['USA', 'RUS', 'CHN', 'GBR', 'FRA', 'ISR', 'PRK', 'IRN', 'DEU', 'NLD', 'IND', 'KOR'], says: 'Offence and defence in networks.', unlocks: ['GOV-06'] },
  { id: 'satellites', name: 'Satellite networks', branch: 'Science', year: 2026, cost: 250, needs: ['rocketry', 'datacentres'], start: ['USA', 'RUS', 'CHN', 'FRA', 'GBR', 'DEU', 'ITA', 'JPN', 'IND', 'ISR', 'KOR'], says: 'Imagery, signals and navigation from orbit.', unlocks: ['NXT-10'] },
  { id: 'drones', name: 'Autonomous drones', branch: 'Air', year: 2026, cost: 300, needs: ['datacentres', 'guidance'], says: 'Swarms and one-way drones.', unlocks: ['NXT-07', 'FUT-03', 'FUT-05', 'FUT-06'] },
  { id: 'spaceflight', name: 'Reusable spaceflight', branch: 'Science', year: 2030, cost: 2000, needs: ['satellites'], says: 'Routine launches; anti-satellite platforms follow.', unlocks: ['NXT-05'] },
  { id: 'enrichment', name: 'Uranium enrichment', branch: 'Missiles', year: 2026, cost: 900, needs: ['metallurgy'], start: [...NUCLEAR_STATES, 'IRN'], says: 'Uranium becomes fuel for a weapon. Who sees it will ask what it is for.', unlocks: ['MIL-18'] },
  { id: 'tacticalBomb', name: 'Tactical nuclear weapon', branch: 'Missiles', year: 2026, cost: 700, needs: ['enrichment'], start: NUCLEAR_STATES, says: 'A small warhead that takes one zone and the units on it.', unlocks: ['MIL-19'] },
  { id: 'atomicBomb', name: 'Atomic bomb', branch: 'Missiles', year: 2026, cost: 1500, needs: ['tacticalBomb'], start: NUCLEAR_STATES, says: 'A warhead that takes a town and what lies round it.', unlocks: [] },
  { id: 'hydrogenBomb', name: 'Hydrogen bomb', branch: 'Missiles', year: 2026, cost: 4500, needs: ['atomicBomb'], start: ['USA', 'RUS', 'CHN', 'FRA', 'GBR', 'IND'], says: 'A warhead that takes a province and more.', unlocks: [] },
  { id: 'directedEnergy', name: 'Directed energy and railguns', branch: 'Missiles', year: 2032, cost: 3000, needs: ['drones', 'newRadar'], says: 'Lasers and railguns for forces of the future.', unlocks: ['FUT-01', 'FUT-04', 'MIL-16'] },
  { id: 'fusion', name: 'Fusion power', branch: 'Power', year: 2038, cost: 8000, needs: ['datacentres', 'reactors'], says: 'Limitless clean power.', unlocks: ['NXT-01'] },
  { id: 'antiShip', name: 'Anti-ship missiles', branch: 'Missiles', year: 2026, cost: 120, needs: ['cruiseMissiles', 'radar'], gen: 3.5, says: 'A missile made to find and sink ships, close to the coast.', unlocks: [] },
  { id: 'multirole', name: 'Multirole fighters', branch: 'Air', year: 2026, cost: 300, needs: ['jetEngines', 'airframes', 'radar'], gen: 3, also: ['SWE', 'ITA', 'ESP', 'KOR'], says: 'One jet that fights in the air and strikes the ground.', unlocks: ['AIR-02'] },
  { id: 'bombers', name: 'Strategic bombers', branch: 'Air', year: 2026, cost: 700, needs: ['multirole', 'turbofans'], gen: 4, says: 'Heavy aircraft that carry cruise missiles across a continent.', unlocks: ['BMB-02'] },
  { id: 'stealthFighter', name: 'Stealth fighters', branch: 'Air', year: 2026, cost: 1500, needs: ['multirole', 'turbofans', 'stealthShaping'], gen: 4, says: 'A fighter that radar sees late.', unlocks: ['AIR-03'] },
  { id: 'stealthBomber', name: 'Stealth bombers', branch: 'Air', year: 2028, cost: 2500, needs: ['bombers', 'stealthFighter'], gen: 4.8, says: 'A flying wing that slips through the defences.', unlocks: ['BMB-04'] },
  { id: 'wingmen', name: 'Loyal wingmen', branch: 'Air', year: 2029, cost: 800, needs: ['multirole', 'drones'], says: 'Uncrewed jets that fly beside a crewed one.', unlocks: ['DRN-02'] },
  { id: 'sixthGen', name: 'Sixth-generation fighters', branch: 'Air', year: 2032, cost: 3500, needs: ['stealthFighter'], says: 'A stealth fighter that commands drones.', unlocks: ['ATK-02'] },
  { id: 'interceptors', name: 'Interceptors', branch: 'Air', year: 2026, cost: 250, needs: ['jetEngines', 'airframes', 'radar'], gen: 3, says: 'A jet that does one thing: reach other aircraft first.', unlocks: ['AIR-04'] },
  { id: 'gunships', name: 'Gunships', branch: 'Air', year: 2026, cost: 250, needs: ['helicopters'], gen: 4, says: 'A big slow aircraft with cannons along its side.', unlocks: ['ATK-04'] },
  { id: 'stealthStrike', name: 'Stealth strike jets', branch: 'Air', year: 2026, cost: 1400, needs: ['stealthFighter'], gen: 4.6, says: 'A bomb on the target before radar has said a word.', unlocks: ['ATK-03'] },
  { id: 'attackDrones', name: 'Attack drones', branch: 'Air', year: 2026, cost: 180, needs: ['airframes', 'guidance'], gen: 3, says: 'A drone that waits above the front until something moves.', unlocks: ['DRN-01'] },
  { id: 'swarms', name: 'Drone swarms', branch: 'Air', year: 2027, cost: 500, needs: ['drones', 'attackDrones'], says: 'Hundreds of small drones that find their targets together.', unlocks: ['DRN-03'] },
  { id: 'mediumMissiles', name: 'Medium-range ballistic missiles', branch: 'Missiles', year: 2028, cost: 400, needs: ['shortMissiles'], start: ['USA', 'RUS', 'CHN', 'FRA', 'IND', 'PAK', 'ISR', 'IRN', 'PRK'], says: 'A ballistic missile that reaches seven provinces.', unlocks: [] },
  { id: 'fastCruise', name: 'Supersonic cruise missiles', branch: 'Missiles', year: 2029, cost: 500, needs: ['cruiseMissiles'], start: ['USA', 'RUS', 'CHN', 'FRA', 'IND', 'JPN', 'TWN'], says: 'A cruise missile so fast that half the defences miss it.', unlocks: [] },
  { id: 'longMissiles', name: 'Intermediate-range ballistic missiles', branch: 'Missiles', year: 2032, cost: 1200, needs: ['mediumMissiles'], start: ['USA', 'RUS', 'CHN', 'FRA', 'IND', 'ISR', 'PRK'], says: 'A ballistic missile that reaches fifteen provinces.', unlocks: [] },
  { id: 'gliders', name: 'Hypersonic gliders', branch: 'Missiles', year: 2034, cost: 2500, needs: ['mediumMissiles', 'fastCruise'], says: 'A warhead that steers as it falls: most defences miss it.', unlocks: [] },
  { id: 'frigates', name: 'Frigates', branch: 'Sea', year: 2026, cost: 150, needs: ['corvettes', 'turbines', 'sonar'], gen: 2.5, also: ['ESP', 'NLD', 'IND', 'TUR', 'DNK', 'NOR', 'AUS', 'CAN', 'SGP', 'TWN', 'SWE'], says: 'A warship that hunts submarines and guards convoys.', unlocks: ['NAV-05'] },
  { id: 'destroyers', name: 'Missile destroyers', branch: 'Sea', year: 2026, cost: 500, needs: ['frigates', 'airDefence'], gen: 3, says: 'A warship that fights aircraft, ships and missiles at once.', unlocks: ['NAV-02'] },
  { id: 'amphibious', name: 'Amphibious ships', branch: 'Sea', year: 2026, cost: 250, needs: ['frigates', 'landingShips'], gen: 3, says: 'A ship that carries a brigade to a hostile beach.', unlocks: ['NAV-06', 'NAV-09'] },
  { id: 'missileBoats', name: 'Missile boats', branch: 'Sea', year: 2026, cost: 100, needs: ['shipbuilding', 'guidance'], gen: 2.5, says: 'Small, quick, and with a big ship\'s missiles.', unlocks: ['NAV-12'] },
  { id: 'landingShips', name: 'Landing ships', branch: 'Sea', year: 2026, cost: 120, needs: ['shipbuilding'], gen: 2.5, says: 'A ship that runs up on the beach and opens its bow.', unlocks: ['NAV-07'] },
  { id: 'cruisers', name: 'Cruisers', branch: 'Sea', year: 2026, cost: 900, needs: ['destroyers'], start: ['USA', 'RUS', 'CHN', 'KOR', 'JPN'], says: 'A warship that shields a whole fleet.', unlocks: ['NAV-13'] },
  { id: 'navalReactors', name: 'Naval reactors', branch: 'Sea', year: 2026, cost: 600, needs: ['reactors', 'shipbuilding'], start: ['USA', 'RUS', 'CHN', 'FRA', 'GBR', 'IND'], says: 'A reactor small enough for a hull: submarines and carriers need it.', unlocks: [] },
  { id: 'submarines', name: 'Attack submarines', branch: 'Sea', year: 2026, cost: 500, needs: ['navalReactors', 'sonar'], gen: 2.5, also: ['DEU', 'SWE', 'KOR', 'JPN', 'ITA', 'ESP', 'NLD'], says: 'A boat that sinks ships and is hard to find.', unlocks: ['SUB-01'] },
  { id: 'carriers', name: 'Aircraft carriers', branch: 'Sea', year: 2026, cost: 1500, needs: ['navalReactors', 'destroyers'], start: ['USA', 'CHN', 'FRA', 'GBR', 'IND', 'ITA', 'JPN', 'ESP', 'RUS'], says: 'An airfield that sails.', unlocks: ['NAV-10', 'NAV-03'] },
  { id: 'superCarriers', name: 'Supercarriers', branch: 'Sea', year: 2026, cost: 2500, needs: ['carriers'], start: ['USA'], says: 'A hundred thousand tonnes, and aircraft thrown off the deck.', unlocks: ['NAV-11'] },
  { id: 'missileSubs', name: 'Ballistic missile submarines', branch: 'Sea', year: 2026, cost: 1500, needs: ['submarines'], start: ['USA', 'RUS', 'CHN', 'FRA', 'GBR', 'IND'], says: 'A submarine that carries the last answer.', unlocks: ['SUB-02'] },
  { id: 'battleTanks', name: 'Main battle tanks', branch: 'Land', year: 2026, cost: 200, needs: ['castTanks', 'composites', 'fireControl'], gen: 2.5, says: 'A tank that sees, moves and hits at once.', unlocks: ['ARM-02'] },
  { id: 'newTanks', name: 'Unmanned-turret tanks', branch: 'Land', year: 2028, cost: 700, needs: ['battleTanks', 'datacentres'], says: 'The crew sits low in the hull; the turret is a machine.', unlocks: ['ARM-03'] },
  { id: 'lightTanks', name: 'Light tanks', branch: 'Land', year: 2026, cost: 120, needs: ['castTanks'], gen: 2.5, says: 'A small tank that swims, scouts and is gone again.', unlocks: ['ARM-04'] },
  { id: 'tankDestroyers', name: 'Tank destroyers', branch: 'Land', year: 2026, cost: 180, needs: ['lightTanks'], gen: 3, says: 'A great gun on a light hull, made to kill tanks.', unlocks: ['ARM-06'] },
  { id: 'heavyTanks', name: 'Heavy tanks', branch: 'Land', year: 2026, cost: 450, needs: ['battleTanks'], gen: 4, says: 'So much armour that a town no longer stops it.', unlocks: ['ARM-05'] },
  { id: 'fightingVehicles', name: 'Infantry fighting vehicles', branch: 'Land', year: 2026, cost: 200, needs: ['engines', 'fireControl'], gen: 3, says: 'A carrier with a cannon, that stays in the fight after it has let its soldiers out.', unlocks: ['VEH-01'] },
  { id: 'mobileGuns', name: 'Self-propelled guns', branch: 'Land', year: 2026, cost: 200, needs: ['engines', 'fireControl'], gen: 2.5, says: 'A heavy gun that moves off before the answer lands.', unlocks: ['FIR-02'] },
  { id: 'rocketGuns', name: 'Rocket artillery', branch: 'Land', year: 2026, cost: 250, needs: ['mobileGuns', 'rocketry'], gen: 2.5, says: 'A battery that empties itself in a minute.', unlocks: ['ADA-01'] },
  { id: 'launchers', name: 'Heavy missile launchers', branch: 'Missiles', year: 2026, cost: 200, needs: ['shortMissiles'], gen: 2.5, says: 'Launchers for ballistic missiles, and for missiles that guard a coast.', unlocks: ['ADA-04', 'ADA-05'] },
  { id: 'modernRifles', name: 'Modern rifles', branch: 'Infantry', year: 2026, cost: 80, needs: [], gen: 3, says: 'Lighter rifles with good sights for every soldier.', unlocks: [] },
  { id: 'bodyArmour', name: 'Body armour', branch: 'Infantry', year: 2026, cost: 100, needs: ['metallurgy'], gen: 3.5, says: 'Plates that bring more of a brigade home.', unlocks: [] },
  { id: 'squadDrones', name: 'Squad drones', branch: 'Infantry', year: 2027, cost: 250, needs: ['drones'], says: 'Every squad sees over the next hill, and hits what is behind it.', unlocks: [] },
  { id: 'paratroops', name: 'Paratroopers', branch: 'Infantry', year: 2026, cost: 200, needs: [], gen: 3, says: 'A brigade that lands behind the front, by parachute.', unlocks: ['INF-03'] },
  { id: 'motorised', name: 'Motorised infantry', branch: 'Infantry', year: 2026, cost: 80, needs: [], gen: 2.5, says: 'Lorries for every company: soldiers who arrive with the tanks.', unlocks: ['INF-07'] },
  { id: 'engineers', name: 'Field engineers', branch: 'Infantry', year: 2026, cost: 120, needs: [], gen: 2.5, says: 'Bridges in a night, and minefields that open.', unlocks: ['INF-10'] },
  { id: 'mountainTroops', name: 'Mountain troops', branch: 'Infantry', year: 2026, cost: 120, needs: [], gen: 3, says: 'Soldiers who fight where nobody else can climb.', unlocks: ['INF-08'] },
  { id: 'marines', name: 'Marines', branch: 'Infantry', year: 2026, cost: 280, needs: ['landingShips'], gen: 3.5, says: 'Soldiers trained for the one worst hour: the beach.', unlocks: ['INF-09'] },
  { id: 'specialForces', name: 'Special forces', branch: 'Infantry', year: 2026, cost: 350, needs: [], gen: 3, says: 'Few men, unseen, where nobody expects them.', unlocks: ['INF-02'] },
  { id: 'smartRifles', name: 'Smart-sight rifles', branch: 'Infantry', year: 2030, cost: 500, needs: ['modernRifles'], says: 'A sight that waits for the shot that hits.', unlocks: [] },
];

/** Weapons themselves; and what else serves a war more than a peace. */
export const ARMS_BRANCH: ReadonlySet<Branch> = new Set<Branch>(['Land', 'Infantry', 'Air', 'Sea', 'Missiles']);
export const FOR_WAR: ReadonlySet<string> = new Set(['reserves', 'massProduction', 'warEconomy', 'designOffice', 'commandPosts', 'cyber']);

/** What has to be there before a project can begin (docs/SPEC_DOMINATION.md 10): buildings that work, a factory of a certain level, and what our forces have lived through. */
export type Lived = 'tanks' | 'foot' | 'air' | 'sea';
export interface Demand { /** Any of these buildings, that many. */ built?: readonly string[]; plant?: true; lived?: Lived; n: number }
export interface Project { demands?: readonly Demand[]; /** Taken from the stores each turn it runs. */ uses?: Readonly<Partial<Record<'METAL' | 'RARE' | 'STEEL' | 'ALLOY' | 'CHIPS' | 'URANIUM' | 'BLAST' | 'FOOD', number>>>; /** Computing it needs while it runs (config: COMPUTING). */ thinks?: number }
const uni = (n: number): Demand => ({ built: ['CIV-02', 'NXT-12'], n }), built = (n: number, ...b: string[]): Demand => ({ built: b, n }), plant = (n: number): Demand => ({ plant: true, n }), lived = (l: Lived, n: number): Demand => ({ lived: l, n });
/** The military academy: infantry is worked out there, and its officers make new units better (config/buildingWork 'officers': like so many exercises before the first day). */
export const ACADEMY = { code: 'MIL-17' } as const;
const ACADEMY_CODE = ACADEMY.code;
export const PROJECTS: Readonly<Record<string, Project>> = {
  metallurgy: { uses: { STEEL: 20 } }, explosives: { uses: { STEEL: 10 } }, refining: { uses: { STEEL: 20 } }, electronics: { demands: [uni(1)], uses: { RARE: 2 } }, engines: { demands: [uni(1)], uses: { STEEL: 40 } }, jetEngines: { demands: [uni(2)], uses: { STEEL: 30, ALLOY: 10 } },
  turbofans: { demands: [uni(3)], uses: { ALLOY: 20, RARE: 3 }, thinks: 1 }, airframes: { demands: [uni(1)], uses: { ALLOY: 10 } }, rocketry: { demands: [uni(1)], uses: { STEEL: 20, BLAST: 6 } }, guidance: { demands: [uni(1)], uses: { CHIPS: 1 } }, radar: { demands: [uni(1)], uses: { CHIPS: 1 } },
  newRadar: { demands: [uni(2)], uses: { CHIPS: 2, RARE: 2 }, thinks: 1 }, fireControl: { demands: [uni(1)], uses: { CHIPS: 1 } }, composites: { demands: [uni(1)], uses: { STEEL: 20, ALLOY: 10 } }, stealthShaping: { demands: [uni(3)], uses: { ALLOY: 20, RARE: 4 }, thinks: 2 },
  shipbuilding: { uses: { STEEL: 60 } }, turbines: { demands: [uni(1)], uses: { STEEL: 30, ALLOY: 10 } }, sonar: { demands: [uni(1)], uses: { CHIPS: 1 } }, reactors: { demands: [uni(2)], uses: { STEEL: 40, URANIUM: 1 } },
  framework: { demands: [built(1, 'GOV-07', 'IND-01')] }, modular: { demands: [built(1, 'CIV-07', 'IND-01')], uses: { STEEL: 60 } }, warEconomy: { demands: [built(2, 'IND-05', 'IND-06', 'IND-07', 'IND-08')], uses: { STEEL: 80 } },
  robots: { demands: [uni(1), built(1, 'NXT-06')], uses: { CHIPS: 1, STEEL: 40 }, thinks: 1 }, designOffice: { demands: [built(1, 'IND-05', 'IND-06', 'IND-07', 'IND-08')] },
  medicine: { demands: [uni(1)] }, campus: { demands: [uni(2)] }, datacentres: { demands: [uni(1)], uses: { CHIPS: 1 } }, cyber: { demands: [uni(1)], uses: { CHIPS: 0.5 } }, satellites: { demands: [uni(2)], uses: { CHIPS: 1, ALLOY: 10 } },
  spaceflight: { demands: [uni(3), built(1, 'NXT-10')], uses: { ALLOY: 40, CHIPS: 2, BLAST: 10 }, thinks: 2 },
  metro: { uses: { STEEL: 60 } }, desalination: { uses: { STEEL: 40 } }, commandPosts: { uses: { STEEL: 60 } }, batteries: { demands: [uni(1)], uses: { RARE: 4 } },
  fusion: { demands: [uni(3), built(1, 'NXT-12')], uses: { ALLOY: 30, CHIPS: 3, RARE: 6 }, thinks: 4 },
  drones: { demands: [uni(1)], uses: { CHIPS: 1 } }, bombers: { demands: [plant(2)] }, stealthFighter: { demands: [uni(2), plant(3), lived('air', 10)] }, stealthBomber: { demands: [uni(3), plant(3)], thinks: 2 },
  wingmen: { demands: [plant(2)], thinks: 1 }, sixthGen: { demands: [uni(3), plant(3), lived('air', 20)], thinks: 3 },
  mediumMissiles: { demands: [plant(2)] }, fastCruise: { demands: [uni(1), plant(2)] }, longMissiles: { demands: [uni(2), plant(3)] }, gliders: { demands: [uni(3), plant(3)], thinks: 2 }, directedEnergy: { demands: [uni(3), built(1, 'MIL-05', 'MIL-08')], uses: { CHIPS: 2, RARE: 4 }, thinks: 2 },
  destroyers: { demands: [plant(2)] }, navalReactors: { demands: [uni(1), plant(2)] }, submarines: { demands: [plant(2)] }, carriers: { demands: [plant(3), lived('sea', 5)] }, superCarriers: { demands: [uni(2), plant(3), lived('sea', 10)] }, missileSubs: { demands: [uni(1), plant(3)] },
  newTanks: { demands: [uni(1), plant(2), lived('tanks', 5)] }, rocketGuns: { demands: [plant(2)] },
  squadDrones: { demands: [uni(1)] }, smartRifles: { demands: [uni(1), lived('foot', 5)] },
  enrichment: { demands: [uni(1), built(1, 'PWR-02')], uses: { URANIUM: 2 } }, tacticalBomb: { demands: [uni(1), built(1, 'MIL-18')], uses: { URANIUM: 1, BLAST: 4 } }, atomicBomb: { demands: [uni(2), built(1, 'MIL-19')], uses: { URANIUM: 2, BLAST: 6, CHIPS: 0.5 } },
  hydrogenBomb: { demands: [uni(3), built(1, 'MIL-19')], uses: { URANIUM: 3, BLAST: 8, CHIPS: 1 }, thinks: 3 },
  heavyTanks: { demands: [plant(2), lived('tanks', 5)] }, fightingVehicles: { demands: [plant(1)] }, interceptors: { demands: [plant(1)] }, gunships: { demands: [plant(2)] }, stealthStrike: { demands: [uni(2), plant(3), lived('air', 10)] },
  attackDrones: { demands: [plant(1)] }, swarms: { demands: [uni(1), plant(2)], thinks: 1 }, cruisers: { demands: [plant(3), lived('sea', 5)] },
  motorised: { demands: [built(1, ACADEMY_CODE)] }, engineers: { demands: [built(1, ACADEMY_CODE)], uses: { STEEL: 20 } }, mountainTroops: { demands: [built(1, ACADEMY_CODE)], uses: { FOOD: 200 } }, marines: { demands: [built(1, ACADEMY_CODE), lived('foot', 5)], uses: { FOOD: 200 } },
  paratroops: { demands: [built(1, ACADEMY_CODE)], uses: { FOOD: 200 } }, specialForces: { demands: [built(1, ACADEMY_CODE), lived('foot', 5)], uses: { FOOD: 200, CHIPS: 0.3 } },
};
/** Every kind of building a project asks for. */
export const ASKED_FOR: readonly string[] = [...new Set(Object.values(PROJECTS).flatMap((p) => p.demands?.flatMap((d) => d.built ?? []) ?? []))];
/** How long a project takes: turns by its size, from the smallest (cost 80) to the largest (8,000), for a middling country; a strong science is quicker, a weak one slower. */
export const PACE = { turns: [10, 40], cost: [80, 8000], usual: 500, bend: 0.4, quick: 1.35, slow: 0.7 } as const;
/** What the universities carry at full speed: two projects, and one more for every so many universities and campuses. Any number may run; beyond this all of them go slower. */
export const PLACES = { least: 2, each: 2 } as const;
/** Money the universities ask: dollars for each point of a project's size, spread over its turns, and never more a turn than this share of what the country takes in. */
export const LAB = { point: 4e6, share: 0.015 } as const;
/** Prestige it takes to begin, from the smallest project to the largest; whoever finishes one of at least this size among the first of the world has so many times as much back. */
export const NAME = { cost: [1, 6], great: 1500, first: 5, back: 2 } as const;
/** What a factory of this kind was building under licence when the campaign began, in a country that has the arms and not the knowledge. */
export const START_LICENCES = { AIRCRAFT: ['AIR-02'], VEHICLE: ['ARM-02', 'VEH-01'], SHIP: ['NAV-04', 'NAV-05', 'SUB-01'], MISSILE: ['CRUISE', 'SRBM', 'INTERCEPTOR'], ARMS: [] } as const;
/** Computing is made by data centres and used the same turn, like Power. */
export const COMPUTING = { code: 'NXT-06', each: 2, /** A base on the Moon. */ moon: 4, ground: { code: 'NXT-10', takes: 1 }, attack: 1 } as const;
/** Agents who bring something home bring this part of a project; a captured or shot-down machine of a kind we do not know gives this, up to so much of it in all. */
export const SPOILS = { theft: 0.4, piece: 0.08, most: 0.5 } as const;

/** What the others work on next is the cheapest for its use to them: arms count this much more in a war or beside a rival, and what they could not field anyway hardly counts. The rest counts more in peace. */
export const AI_RESEARCH = { /** The base technologies, on which every weapon stands. */ base: 1.5, war: 2.5, rival: 1.5, useless: 0.15, civilPeace: 1.3, civilWar: 0.6 };
export const RESEARCH = {
  base: 380,
  exponent: 0.25,
  /** An AI nation chooses a tech this often if none is under way (months). */
  aiPickMonths: 1,
  /** Research a nation of any size earns, so no one is frozen out (points/yr). */
  floor: 100,
};
