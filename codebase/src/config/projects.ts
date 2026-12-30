/** National projects (docs/SPEC_SHIP.md 9): one at a time, each in stages, each stage built fast, cheap or safe. Three of them are the great works that win by progress. */
import type { PaintedName } from '@/ui/icons/Painted';

export type Way = 'fast' | 'cheap' | 'safe';
/** Times the usual turns and cost, and how often something goes wrong. */
export const WAYS: Record<Way, { label: string; turns: number; cost: number; risk: number; says: string }> = {
  fast: { label: 'Fast', turns: 0.6, cost: 1.4, risk: 0.2, says: 'Sooner and dearer. One in five goes wrong.' },
  cheap: { label: 'Cheap', turns: 1.2, cost: 0.65, risk: 0.35, says: 'A third off, a little slower. One in three goes wrong.' },
  safe: { label: 'Safe', turns: 1, cost: 1, risk: 0, says: 'The full price, and nothing goes wrong.' },
};

export type GreatId = 'space' | 'energy' | 'medicine';
export type ProjectId = GreatId | 'rail' | 'port' | 'capital' | 'water' | 'sun' | 'atom' | 'chips' | 'launch' | 'games' | 'fund' | 'learning' | 'health' | 'homes' | 'land' | 'wonder';
/** Where it stands: the kind of place it needs. */
export type Ground = 'capital' | 'coast' | 'river' | 'desert' | 'city' | 'farm' | 'empty';
export interface ProjectDef {
  label: string; says: string; icon: PaintedName; great?: true; /** Not one of the list: its shape, city and name are chosen (config/ourWonder). */ own?: true; ground: Ground;
  stages: readonly string[];
  /** Turns a stage takes, and its cost as a share of a year's output. */
  turns: number; share: number;
  /** What must be there first: another project, or a research. */
  after?: readonly ProjectId[]; tech?: string;
  /** What it brings when it is finished. Growth: points a year, and for how many years. Calm: unrest taken away. */
  /** What it does for ever, in our own words (sim/greatWorks). */ always?: string;
  growth?: readonly [number, number]; support?: number; fame?: number; calm?: number;
  /** Buildings it leaves behind, by stage: they stand on the map and work like any other. */
  leaves?: Partial<Record<number, readonly [string, number]>>;
}
export const PROJECTS: Record<ProjectId, ProjectDef> = {
  space: { label: 'A base on the Moon', says: 'People who live and work beyond the Earth.', icon: 'p_moon', great: true, ground: 'capital', stages: ['The heavy rocket', 'A station in orbit', 'First steps on the Moon', 'A base that stays'], turns: 60, share: 0.004, tech: 'satellites', fame: 12, support: 8, always: 'Computing from orbit, for ever' },
  energy: { label: 'Power from fusion', says: 'The fire of the sun, held in a ring of magnets.', icon: 'p_fusion', great: true, ground: 'city', stages: ['Magnets that hold', 'The first burn', 'More out than in', 'Light for the country'], turns: 60, share: 0.004, tech: 'hydrogen', fame: 10, support: 6, growth: [0.004, 15], always: 'our power stations burn a third less, for ever' },
  medicine: { label: 'An end to cancer', says: 'A treatment for everybody who needs it.', icon: 'p_cure', great: true, ground: 'city', stages: ['The map of the cell', 'First trials', 'A treatment that works', 'For everybody'], turns: 60, share: 0.0035, tech: 'datacentres', fame: 10, support: 10, always: 'more of us live, everywhere, for ever: +0.4% people a year' },
  rail: { label: 'High-speed rail', says: 'The great cities an afternoon apart.', icon: 'p_rail', ground: 'city', stages: ['Land and survey', 'The first line', 'The great stations', 'The whole network'], turns: 18, share: 0.002, growth: [0.004, 10], support: 4, fame: 3, always: 'our units go twice as far on our own ground, for ever' },
  port: { label: 'A great port', says: 'Deep water, long quays, ships from everywhere.', icon: 'p_port', ground: 'coast', stages: ['Dredging', 'The breakwater', 'Quays and cranes', 'Open to the world'], turns: 16, share: 0.0015, growth: [0.004, 10], fame: 2, support: 2, leaves: { 3: ['LIF-02', 2] } },
  capital: { label: 'A new capital', says: 'A city drawn on empty ground.', icon: 'p_capital', ground: 'empty', stages: ['The plan', 'Roads and water', 'The government quarter', 'People move in', 'The new capital'], turns: 18, share: 0.003, fame: 6, support: 5, calm: 4, growth: [0.002, 10], leaves: { 2: ['GOV-01', 1], 4: ['SOC-04', 1] } },
  water: { label: 'Dam and irrigation', says: 'Water for dry fields, and power with it.', icon: 'p_dam', ground: 'river', stages: ['Moving the villages', 'The wall', 'Canals to the fields', 'Water flows'], turns: 18, share: 0.0015, support: 4, growth: [0.002, 10], leaves: { 1: ['PWR-05', 1], 3: ['RES-04', 2] } },
  sun: { label: 'A field of sun', says: 'Glass to the horizon, where nothing else grows.', icon: 'p_solar', ground: 'desert', stages: ['Land and lines', 'The first field', 'Stores for the night', 'To the horizon'], turns: 13, share: 0.0012, fame: 3, growth: [0.0015, 10], leaves: { 1: ['PWR-03', 1], 3: ['PWR-03', 3] } },
  atom: { label: 'Nuclear power', says: 'One plant that lights a whole region.', icon: 'p_nuclear', ground: 'river', stages: ['Safety and site', 'The vessel', 'Loading the core', 'On the grid'], turns: 22, share: 0.002, growth: [0.002, 12], leaves: { 3: ['PWR-02', 1] } },
  chips: { label: 'A chip industry', says: 'The smallest things a country can make, and the dearest.', icon: 'p_chips', ground: 'city', stages: ['Clean rooms', 'Machines and people', 'The first wafers', 'Full lines'], turns: 18, share: 0.002, growth: [0.005, 10], fame: 3, leaves: { 1: ['IND-03', 1], 3: ['IND-03', 1] } },
  launch: { label: 'A space programme', says: 'Our own rockets, from our own ground.', icon: 'p_rocket', ground: 'coast', stages: ['The launch site', 'A small rocket', 'Our first satellite', 'A crew in orbit'], turns: 20, share: 0.002, fame: 8, support: 4, leaves: { 0: ['NXT-10', 1] } },
  games: { label: 'The world games', says: 'Two weeks when everybody looks at us.', icon: 'p_fair', ground: 'capital', stages: ['The bid', 'Stadiums', 'The village', 'The games'], turns: 13, share: 0.0015, fame: 9, support: 5, calm: 3, leaves: { 1: ['LIF-02', 1] } },
  fund: { label: 'A wealth fund', says: 'What the ground gives today, kept for the children.', icon: 'p_fund', ground: 'capital', stages: ['The law', 'The first billions', 'Abroad', 'For the children'], turns: 13, share: 0.003, growth: [0.004, 15], support: 3 },
  learning: { label: 'Universities', says: 'A place to study for everybody who can.', icon: 'p_school', ground: 'city', stages: ['Teachers', 'The first campus', 'Laboratories', 'Open doors'], turns: 16, share: 0.0015, growth: [0.003, 15], support: 5, fame: 2, leaves: { 1: ['CIV-02', 1], 3: ['CIV-02', 2] } },
  health: { label: 'Health for all', says: 'A doctor for every village.', icon: 'p_health', ground: 'city', stages: ['The law', 'Nurses and doctors', 'Hospitals', 'Every village'], turns: 16, share: 0.0018, support: 9, calm: 5, leaves: { 2: ['CIV-01', 2], 3: ['CIV-01', 2] } },
  homes: { label: 'A housing drive', says: 'A door of their own for a million families.', icon: 'p_homes', ground: 'city', stages: ['Land', 'Foundations', 'Whole streets', 'The keys'], turns: 13, share: 0.0015, support: 8, calm: 6, growth: [0.0015, 5], leaves: { 1: ['SOC-02', 1], 3: ['SOC-02', 3] } },
  land: { label: 'Land reform', says: 'The fields to those who work them.', icon: 'p_land', ground: 'farm', stages: ['Counting the fields', 'The law', 'The handing over', 'The first harvest'], turns: 13, share: 0.0006, support: 7, calm: 6, leaves: { 3: ['RES-04', 2] } },
  wonder: { label: 'Our own wonder', says: 'One great landmark, in a city of ours, with our name for it.', icon: 'p_wonder', own: true, ground: 'city', stages: ['The drawings', 'The foundations', 'It rises', 'The last stone'], turns: 30, share: 0.005, fame: 8, support: 6, calm: 3 },
};
export const PROJECT_IDS = (Object.keys(PROJECTS) as ProjectId[]).filter((id) => !PROJECTS[id].own);
export const GREAT_IDS = PROJECT_IDS.filter((id) => PROJECTS[id].great) as GreatId[];
export const GREAT_STAGES = GREAT_IDS.reduce((n, id) => n + PROJECTS[id].stages.length, 0);

/** What the finished ones do for ever (sim/greatWorks): how many times as fast units go at home, points a year of births, the part of the fuel saved. */
export const ALWAYS = { rail: 2, cure: 0.4, fusion: 0.33 } as const;

export const PROJECT = {
  atOnce: 1,
  /** Turns a finished stage waits for our choice before the safe way is taken. */
  waits: 6,
  /** What a setback does: turns and money on top, as shares of the stage. */
  setback: { turns: 0.4, cost: 0.2 },
  /** Support and good name for each finished stage; support lost by giving one up. */
  stage: { support: 0.7, fame: 0.5 }, dropped: -3,
  /** Least a stage costs, in dollars: a small country pays more of its own for a great work. */
  least: 4e7, leastGreat: 4e8,
} as const;
