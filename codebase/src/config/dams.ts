/** Dams and the lakes behind them (docs/SPEC_DOMINATION.md 8.5). The places themselves: public/data/map/dams.json. */
export const DAM = {
  code: 'PWR-05',
  /** What the table's price is meant for; a greater one costs more, though less for each gigawatt. */
  gw: 0.8, grows: 0.7,
  /** Turns the lake needs for each zone it rises over, once the wall stands and everybody has left. */
  fillTurns: 2,
  /** Hours until the mud a lake leaves can be built on and farmed again: two years. */
  mud: 2 * 8640,
  /** People one zone takes in, and the most zones that are asked for. */
  perHome: 250_000, homesMost: 4,
  homes: {
    good: { label: 'Good homes', says: 'Houses, schools and work wait for them. They come round within a year or two.', each: 25_000, anger: 0.4 },
    poor: { label: 'Poor homes', says: 'Cheap huts on bad ground. They will not forgive it for six years.', each: 6_000, anger: 3 },
  },
  /** Hours until those who were moved forgive it. */
  forgive: 6 * 8640,
  /** Unrest their poor (or good) homes bring to a province, in points, at first. */
  back: 0.5,
  flood: {
    /** Of the people on a zone it runs over, this share dies at the wall's foot; less and less further down. */ dead: 0.008,
    /** What it takes from a building, from a brigade, and how long the roads there are cut (hours). */ building: 1.3, unit: 0.45, roads: 4 * 168,
    /** Of those who live there, this share flees. */ flee: 0.25,
    /** What every country thinks of whoever did it, and what the world holds against them. */ opinion: -9, owner: -40, infamy: 12,
  },
} as const;
export type HomeKind = keyof typeof DAM.homes;
/** What a dam of this power costs, against the one in the table. */
export const damSize = (gw: number): number => Math.max(0.2, Math.pow(gw / DAM.gw, DAM.grows));
/** How many zones down the river the flood of a full lake runs. */
export const floodReach = (gw: number): number => Math.round(2 + 1.2 * Math.sqrt(gw));
