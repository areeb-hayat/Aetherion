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
 *  Rate: base x (GDP in $tn)^exponent. The exponent is below 1 on purpose: a
 *  rich state out-researches a poor one, but not in proportion (a small
 *  country buys, copies and borrows). The US (~$27tn) earns ~400 a year, a
 *  $1tn economy 40, a $50bn one ~5.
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
  { id: 'cyber', name: 'Cyber warfare', branch: 'Security', year: 2026, cost: 200, needs: [], says: 'Offence and defence in networks.', unlocks: ['GOV-06'] },
  { id: 'datacentres', name: 'Hyperscale computing', branch: 'Cities', year: 2026, cost: 250, needs: [], says: 'Data centres at the scale a state runs on.', unlocks: ['NXT-06'] },
  { id: 'satellites', name: 'Satellite networks', branch: 'Space', year: 2026, cost: 250, needs: [], says: 'Imagery, signals and navigation from orbit.', unlocks: ['NXT-10', 'SPC-01', 'SPC-02'] },
  { id: 'drones', name: 'Autonomous drones', branch: 'Security', year: 2026, cost: 300, needs: [], says: 'Swarms and one-way drones.', unlocks: ['NXT-07', 'FUT-03', 'FUT-05', 'FUT-06'] },
  { id: 'hydrogen', name: 'Hydrogen economy', branch: 'Power', year: 2027, cost: 900, needs: [], says: 'Clean fuel made and stored at scale.', unlocks: ['NXT-08'] },
  { id: 'verticalFarm', name: 'Vertical farming', branch: 'Cities', year: 2027, cost: 700, needs: ['datacentres'], says: 'Food grown in towers.', unlocks: ['NXT-04'] },
  { id: 'carbonCapture', name: 'Carbon capture', branch: 'Power', year: 2028, cost: 1200, needs: ['hydrogen'], says: 'Pulling carbon from the air.', unlocks: ['NXT-09'] },
  { id: 'maglev', name: 'Magnetic levitation', branch: 'Transport', year: 2028, cost: 1500, needs: ['datacentres'], says: 'Trains that float at 500 km/h.', unlocks: ['NXT-03'] },
  { id: 'spaceflight', name: 'Reusable spaceflight', branch: 'Space', year: 2030, cost: 2000, needs: ['satellites'], says: 'Routine launches; anti-satellite platforms follow.', unlocks: ['NXT-05', 'SPC-03'] },
  { id: 'directedEnergy', name: 'Directed energy and railguns', branch: 'Security', year: 2032, cost: 3000, needs: ['hydrogen', 'drones'], says: 'Lasers and railguns for forces of the future.', unlocks: ['FUT-01', 'FUT-02', 'FUT-04'] },
  { id: 'arcology', name: 'Arcologies', branch: 'Cities', year: 2034, cost: 4000, needs: ['verticalFarm', 'maglev'], says: 'A whole city under one roof.', unlocks: ['NXT-02'] },
  { id: 'fusion', name: 'Fusion power', branch: 'Power', year: 2038, cost: 8000, needs: ['hydrogen', 'carbonCapture'], says: 'Limitless clean power.', unlocks: ['NXT-01'] },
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
];

export const RESEARCH = {
  base: 40,
  exponent: 0.7,
  /** An AI nation chooses a tech this often if none is under way (months). */
  aiPickMonths: 1,
  /** Research a nation of any size earns, so no one is frozen out (points/yr). */
  floor: 2,
};
