/** Every province grows by itself (docs/SPEC_REALISM.md 14.3). The country grows as fast as it does (sim/growth); this says WHERE: each province has engines that push it ahead of the rest of
 *  the country or hold it back, in points a year. The nation's total never moves by it. Every engine has a ceiling, and a place that has pulled ahead finds each next step harder. */
export type EngineId = 'work' | 'trade' | 'people' | 'calm' | 'visitors' | 'room';

export const ENGINES: Record<EngineId, { label: string; /** The most it gives and takes, points a year. */ most: number; least: number }> = {
  work: { label: 'Work', most: 3, least: -2.5 },
  trade: { label: 'Trade', most: 3, least: -4 },
  people: { label: 'People', most: 2.5, least: -3 },
  calm: { label: 'Calm', most: 0.5, least: -5 },
  visitors: { label: 'Visitors', most: 1, least: 0 },
  room: { label: 'Room', most: 0.5, least: -1.5 },
};

export const PROVINCE_GROWTH = {
  /** What is ahead slows and what is behind catches up: this share of the lead (in log terms) is lost a year. It is what stops a runaway. */
  settle: 0.055,
  /** People follow the work: this share of what a province gains on the others is people moving in, and they settle more slowly than money does. */
  follow: 0.4, peopleSettle: 0.025,
  /** Births and deaths are a province's own (points a year on top of the country's pace, which stands for the clinics and schools it always had). Unlike the engines, these change how many live in the country. */
  births: {
    hospital: 0.5, school: 0.3, university: 0.15, home: 0.3, sport: 0.1, /** A town whose power fails, for as long as it does. */ dark: -0.5, hunger: -2.5, /** For each point of unrest above it. */ unrest: -0.02, from: 40,
    fighting: -1.5, occupied: -0.5, siege: -2, ash: -3, crowd: -0.3, /** The most and the least of it all. */ most: 1.6, least: -4, /** A lead is hard to keep up: this share of it is lost a year. */ settle: 0.01,
  },
  /** People move to where a person earns more, inside the country only: points a year for a place that pays e times what the country pays on average. Nothing holds them back but work, schools, clinics, homes and roads. */
  wealth: 1.6, wealthMost: 2, /** A young, growing country moves to its cities; an old one has mostly done so: the pull is times this much, and this much more for each percent the country's people grow by. */ young: [0.55, 0.65],
  /** Every province moves once in so many turns, a part of the world each turn. */
  turns: 13,

  work: { industry: 0.45, mines: 1, /** $ of raw goods a head a year that counts as a mining country. */ minesFull: 1500, /** Points for the whole workforce at work in what was built: a twentieth of it gives one. */ jobs: 20, dark: -2.5, noMetal: -1 },
  trade: { road: 0.3, port: 0.4, coast: 0.45, link: 0.4, links: 1.2, neighbour: 0.8, siege: -4, blockade: -2, shutBorder: -0.7 },
  people: { school: 0.5, hospital: 0.5, home: 0.6, university: 0.6, comes: 5, hunger: -3 },
  calm: { /** Unrest below this helps, above it hurts. */ from: 30, a: 0.06, occupied: -3, fighting: -2.5, ash: -5 },
  visitors: { landmark: 0.4, wonder: 0.6 },
  room: { full: -1, spill: 0.3, /** People a square km from which ground is dear. */ dense: 3000, crowd: -0.6, empty: 0.3 },
} as const;
