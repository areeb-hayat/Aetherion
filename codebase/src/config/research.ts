/**
 * ============================================================================
 *  AETHERION — RESEARCH TREE  (P-041; single source of truth)
 * ============================================================================
 *  The future buildings (NXT-*, GOV-06) and the future forces (FUT-*, SPC-*,
 *  when they become units) are gated by research. A nation earns research
 *  points each year from its economy, plus what universities, schools, data
 *  centres and spaceports add; it works on one tech at a time (a player picks,
 *  an AI takes the cheapest it can). `year` is the first year anyone can START
 *  it: fusion is not a 2026 project however rich you are.
 *
 *  Rate: base x (GDP in $tn)^exponent. The exponent is far below 1 on purpose: a
 *  rich state out-researches a poor one, but not in proportion (a small
 *  country buys, copies and borrows). It is set on the time a design takes in a
 *  factory (STUDY: 13 weeks for 150 points): a first discovery takes the US 10
 *  weeks, India 16, Pakistan 27 and Estonia 49 at the normal pace.
 */
export interface Tech {
  id: string;
  name: string;
  branch: 'Power' | 'Cities' | 'Transport' | 'Security' | 'Space' | 'Arms';
  /** Earliest year it can be started. */
  year: number;
  /** Research points. */
  cost: number;
  needs: string[];
  /** Forces of this generation or newer (sim/military) had it before the campaign began. */
  gen?: number;
  /** Plain line for the tree. */
  says: string;
  /** Building codes it opens (checked against config/buildings `tech`), plus unit codes for FUT/SPC. */
  unlocks: string[];
  /** What it saves, as a share off (0.1 = 10% less): stacks with the other techs, never below half. */
  perk?: Partial<Record<Perk, number>>;
}

export type Perk = 'buildCost' | 'buildDays' | 'raiseCost' | 'raiseTurns';
export const PERK_FLOOR = 0.5;

export const TECHS: Tech[] = [
  { id: 'procurement', name: 'Public procurement', branch: 'Cities', year: 2026, cost: 150, needs: [], says: 'Bulk contracts: every building costs 10% less.', unlocks: [], perk: { buildCost: 0.1 } },
  { id: 'prefab', name: 'Prefabrication', branch: 'Cities', year: 2026, cost: 150, needs: [], says: 'Parts made in a yard: buildings go up 20% faster.', unlocks: [], perk: { buildDays: 0.2 } },
  { id: 'framework', name: 'Framework contracts', branch: 'Cities', year: 2027, cost: 600, needs: ['procurement'], says: 'Standing builders on call: another 10% off every building.', unlocks: [], perk: { buildCost: 0.1 } },
  { id: 'modular', name: 'Modular construction', branch: 'Cities', year: 2028, cost: 900, needs: ['prefab'], says: 'Whole floors built off site: buildings go up another 20% faster.', unlocks: [], perk: { buildDays: 0.2 } },
  { id: 'reserves', name: 'Reserve system', branch: 'Security', year: 2026, cost: 150, needs: [], says: 'Trained reservists fill the ranks: units are raised 25% faster.', unlocks: [], perk: { raiseTurns: 0.25 } },
  { id: 'massProduction', name: 'Mass production', branch: 'Security', year: 2026, cost: 200, needs: [], says: 'Standard designs on long runs: units cost 10% less to raise.', unlocks: [], perk: { raiseCost: 0.1 } },
  { id: 'warEconomy', name: 'War economy', branch: 'Security', year: 2028, cost: 900, needs: ['massProduction'], says: 'Factories on a war footing: units cost another 10% less and are raised 15% faster.', unlocks: [], perk: { raiseCost: 0.1, raiseTurns: 0.15 } },
  { id: 'medicine', name: 'Vaccines and medicines', branch: 'Cities', year: 2026, cost: 180, needs: [], says: 'Laboratories that find the cure before the sickness spreads.', unlocks: ['CIV-08'] },
  { id: 'metro', name: 'Metro building', branch: 'Cities', year: 2026, cost: 250, needs: [], says: 'Tunnels under a living city.', unlocks: ['SOC-06'] },
  { id: 'markets', name: 'Open money markets', branch: 'Cities', year: 2026, cost: 200, needs: [], says: 'Rules that foreign money trusts.', unlocks: ['GOV-10'] },
  { id: 'desalination', name: 'Water from the sea', branch: 'Cities', year: 2026, cost: 250, needs: [], says: 'Fields where there was only sand.', unlocks: ['CIV-09'] },
  { id: 'batteries', name: 'Great batteries', branch: 'Power', year: 2026, cost: 250, needs: [], says: 'Sun and wind that last through the night.', unlocks: ['PWR-09'] },
  { id: 'robots', name: 'Factory robots', branch: 'Cities', year: 2026, cost: 400, needs: ['datacentres'], says: 'Machines that build machines.', unlocks: ['IND-11'] },
  { id: 'campus', name: 'Joint laboratories', branch: 'Cities', year: 2026, cost: 300, needs: [], says: 'Our scientists and those of our allies under one roof.', unlocks: ['NXT-12'] },
  { id: 'designOffice', name: 'Design offices', branch: 'Security', year: 2026, cost: 200, needs: [], says: 'Engineers who do nothing but the next weapon.', unlocks: ['IND-09'] },
  { id: 'commandPosts', name: 'Hardened command', branch: 'Security', year: 2026, cost: 200, needs: [], says: 'Headquarters that go on working under fire.', unlocks: ['MIL-13'] },
  { id: 'cyber', name: 'Cyber warfare', branch: 'Security', year: 2026, cost: 200, needs: [], says: 'Offence and defence in networks.', unlocks: ['GOV-06'] },
  { id: 'datacentres', name: 'Hyperscale computing', branch: 'Cities', year: 2026, cost: 250, needs: [], says: 'Data centres at the scale a state runs on.', unlocks: ['NXT-06'] },
  { id: 'satellites', name: 'Satellite networks', branch: 'Space', year: 2026, cost: 250, needs: [], says: 'Imagery, signals and navigation from orbit.', unlocks: ['NXT-10'] },
  { id: 'drones', name: 'Autonomous drones', branch: 'Security', year: 2026, cost: 300, needs: [], says: 'Swarms and one-way drones.', unlocks: ['NXT-07', 'FUT-03', 'FUT-05', 'FUT-06'] },
  { id: 'spaceflight', name: 'Reusable spaceflight', branch: 'Space', year: 2030, cost: 2000, needs: ['satellites'], says: 'Routine launches; anti-satellite platforms follow.', unlocks: ['NXT-05'] },
  { id: 'directedEnergy', name: 'Directed energy and railguns', branch: 'Security', year: 2032, cost: 3000, needs: ['drones'], says: 'Lasers and railguns for forces of the future.', unlocks: ['FUT-01', 'FUT-04', 'MIL-16'] },
  { id: 'fusion', name: 'Fusion power', branch: 'Power', year: 2038, cost: 8000, needs: ['datacentres'], says: 'Limitless clean power.', unlocks: ['NXT-01'] },
  { id: 'antiShip', name: 'Anti-ship missiles', branch: 'Arms', year: 2026, cost: 120, needs: [], gen: 3.5, says: 'A missile made to find and sink ships, close to the coast.', unlocks: [] },
  { id: 'multirole', name: 'Multirole fighters', branch: 'Arms', year: 2026, cost: 300, needs: [], gen: 3, says: 'One jet that fights in the air and strikes the ground.', unlocks: ['AIR-02'] },
  { id: 'bombers', name: 'Strategic bombers', branch: 'Arms', year: 2026, cost: 700, needs: ['multirole'], gen: 4, says: 'Heavy aircraft that carry cruise missiles across a continent.', unlocks: ['BMB-02'] },
  { id: 'stealthFighter', name: 'Stealth fighters', branch: 'Arms', year: 2026, cost: 1500, needs: ['multirole'], gen: 4, says: 'A fighter that radar sees late.', unlocks: ['AIR-03'] },
  { id: 'stealthBomber', name: 'Stealth bombers', branch: 'Arms', year: 2028, cost: 2500, needs: ['bombers', 'stealthFighter'], gen: 4.8, says: 'A flying wing that slips through the defences.', unlocks: ['BMB-04'] },
  { id: 'wingmen', name: 'Loyal wingmen', branch: 'Arms', year: 2029, cost: 800, needs: ['multirole'], says: 'Uncrewed jets that fly beside a crewed one.', unlocks: ['DRN-02'] },
  { id: 'sixthGen', name: 'Sixth-generation fighters', branch: 'Arms', year: 2032, cost: 3500, needs: ['stealthFighter'], says: 'A stealth fighter that commands drones.', unlocks: ['ATK-02'] },
  { id: 'mediumMissiles', name: 'Medium-range ballistic missiles', branch: 'Arms', year: 2028, cost: 400, needs: [], gen: 4.3, says: 'A ballistic missile that reaches seven provinces.', unlocks: [] },
  { id: 'fastCruise', name: 'Supersonic cruise missiles', branch: 'Arms', year: 2029, cost: 500, needs: [], gen: 4.5, says: 'A cruise missile so fast that half the defences miss it.', unlocks: [] },
  { id: 'longMissiles', name: 'Intermediate-range ballistic missiles', branch: 'Arms', year: 2032, cost: 1200, needs: ['mediumMissiles'], gen: 4.8, says: 'A ballistic missile that reaches fifteen provinces.', unlocks: [] },
  { id: 'gliders', name: 'Hypersonic gliders', branch: 'Arms', year: 2034, cost: 2500, needs: ['mediumMissiles', 'fastCruise'], says: 'A warhead that steers as it falls: most defences miss it.', unlocks: [] },
  { id: 'frigates', name: 'Frigates', branch: 'Arms', year: 2026, cost: 150, needs: [], gen: 2.5, says: 'A warship that hunts submarines and guards convoys.', unlocks: ['NAV-05'] },
  { id: 'destroyers', name: 'Missile destroyers', branch: 'Arms', year: 2026, cost: 500, needs: ['frigates'], gen: 3, says: 'A warship that fights aircraft, ships and missiles at once.', unlocks: ['NAV-02'] },
  { id: 'amphibious', name: 'Amphibious ships', branch: 'Arms', year: 2026, cost: 250, needs: ['frigates'], gen: 3, says: 'A ship that carries a brigade to a hostile beach.', unlocks: ['NAV-06', 'NAV-09'] },
  { id: 'navalReactors', name: 'Naval reactors', branch: 'Arms', year: 2026, cost: 600, needs: ['frigates'], gen: 2.5, says: 'A reactor small enough for a hull: submarines and carriers need it.', unlocks: [] },
  { id: 'submarines', name: 'Attack submarines', branch: 'Arms', year: 2026, cost: 500, needs: ['navalReactors'], gen: 2.5, says: 'A boat that sinks ships and is hard to find.', unlocks: ['SUB-01'] },
  { id: 'carriers', name: 'Aircraft carriers', branch: 'Arms', year: 2026, cost: 1500, needs: ['navalReactors', 'destroyers'], gen: 3, says: 'An airfield that sails.', unlocks: ['NAV-10', 'NAV-03'] },
  { id: 'superCarriers', name: 'Supercarriers', branch: 'Arms', year: 2026, cost: 2500, needs: ['carriers'], gen: 4.6, says: 'A hundred thousand tonnes, and aircraft thrown off the deck.', unlocks: ['NAV-11'] },
  { id: 'missileSubs', name: 'Ballistic missile submarines', branch: 'Arms', year: 2026, cost: 1500, needs: ['submarines'], gen: 3.5, says: 'A submarine that carries the last answer.', unlocks: ['SUB-02'] },
  { id: 'battleTanks', name: 'Main battle tanks', branch: 'Arms', year: 2026, cost: 200, needs: [], gen: 2.5, says: 'A tank that sees, moves and hits at once.', unlocks: ['ARM-02'] },
  { id: 'newTanks', name: 'Unmanned-turret tanks', branch: 'Arms', year: 2028, cost: 700, needs: ['battleTanks'], says: 'The crew sits low in the hull; the turret is a machine.', unlocks: ['ARM-03'] },
  { id: 'mobileGuns', name: 'Self-propelled guns', branch: 'Arms', year: 2026, cost: 200, needs: [], gen: 2.5, says: 'A heavy gun that moves off before the answer lands.', unlocks: ['FIR-02'] },
  { id: 'rocketGuns', name: 'Rocket artillery', branch: 'Arms', year: 2026, cost: 250, needs: ['mobileGuns'], gen: 2.5, says: 'A battery that empties itself in a minute.', unlocks: ['ADA-01'] },
  { id: 'launchers', name: 'Heavy missile launchers', branch: 'Arms', year: 2026, cost: 200, needs: [], gen: 2.5, says: 'Launchers for ballistic missiles, and for missiles that guard a coast.', unlocks: ['ADA-04', 'ADA-05', 'ADA-03'] },
  { id: 'modernRifles', name: 'Modern rifles', branch: 'Arms', year: 2026, cost: 80, needs: [], gen: 3, says: 'Lighter rifles with good sights for every soldier.', unlocks: [] },
  { id: 'bodyArmour', name: 'Body armour', branch: 'Arms', year: 2026, cost: 100, needs: [], gen: 3.5, says: 'Plates that bring more of a brigade home.', unlocks: [] },
  { id: 'squadDrones', name: 'Squad drones', branch: 'Arms', year: 2027, cost: 250, needs: ['drones'], says: 'Every squad sees over the next hill, and hits what is behind it.', unlocks: [] },
  { id: 'smartRifles', name: 'Smart-sight rifles', branch: 'Arms', year: 2030, cost: 500, needs: ['modernRifles'], says: 'A sight that waits for the shot that hits.', unlocks: [] },
];

/** What the others work on next is the cheapest for its use to them: arms count this much more in a war or beside a rival, and what they could not field anyway hardly counts. The rest counts more in peace. */
export const AI_RESEARCH = { war: 2.5, rival: 1.5, useless: 0.15, civilPeace: 1.3, civilWar: 0.6 };
export const RESEARCH = {
  base: 380,
  exponent: 0.25,
  /** An AI nation chooses a tech this often if none is under way (months). */
  aiPickMonths: 1,
  /** Research a nation of any size earns, so no one is frozen out (points/yr). */
  floor: 100,
};
