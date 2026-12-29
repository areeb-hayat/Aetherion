/**
 * WHAT EACH RAW RESOURCE IS GOOD FOR (docs/SPEC_CLEAR_PLAY.md 3). One row a resource: the works that take it out of the ground and what they cost, how much of its good
 * a point of it gives next to the plain one of its kind, how much it earns, and the one thing only it does. `each` is what one works adds of that, `most` the most a whole
 * country gets of it, so that ten nickel mines do not make tanks free. The bonuses are read through sim/oreChannel, where they take hold.
 * Our picks, on the owner's table; measured in scripts/check/oreChecks.ts.
 */
import type { TerrainId } from '@/config/terrain';

/** What a works earns, as a share of its province's output. */
export const ORE_MONEY = { low: 0.012, middling: 0.018, good: 0.026, high: 0.034, 'very high': 0.06 } as const;
type Suits = 'grain' | 'paddy' | 'pasture' | 'plantation' | 'wood' | 'rock' | 'any';
export interface Ore {
  /** The works: its code, its name, and the older one whose drawing it borrows. */
  code: string; works: string; look?: string;
  /** $bn, days, and the ground it can stand on. */
  cost: number; days: number; on: Suits;
  good: number; money: keyof typeof ORE_MONEY;
  /** The one thing only it does, said before it is built; {each} and {most} are filled in. */
  only: string; each?: number; most?: number;
  /** Jobs, unrest and living standards, where that is the one thing. */
  jobs: number; mood: number; living?: number; trade?: number; pollution?: number;
  coast?: true;
  /** How fast it pays its price back in money (config/developments), where that is not in years. */
  pays?: 'years' | 'decades' | 'service';
}
const O = (code: string, works: string, cost: number, days: number, on: Suits, good: number, money: Ore['money'], jobs: number, mood: number, only: string, o: Partial<Ore> = {}): Ore => ({ code, works, cost, days, on, good, money, jobs, mood, only, ...o });
const FARM = 'Wheat farm', FIELD = 'Plantation', PIT = 'Iron mine', SHAFT = 'Gold mine';

export const ORES: Readonly<Record<string, Ore>> = {
  wheat: O('RES-04', 'Wheat farm', 0.3, 240, 'grain', 1, 'low', 900, -0.3, 'Wheat keeps: our food stores hold {each} more for each farm, {most} at most', { each: 0.04, most: 0.2 }),
  rice: O('RES-05', 'Rice paddies', 0.3, 240, 'paddy', 1.2, 'low', 2400, -0.5, 'Most jobs of any farm'),
  maize: O('RES-13', 'Maize farm', 0.3, 240, 'grain', 1.1, 'low', 900, -0.3, 'Feeds cattle: ranches in this province and the next give {each} more', { each: 0.25, most: 0.25, look: FARM }),
  livestock: O('RES-06', 'Ranch', 0.3, 240, 'pasture', 0.8, 'middling', 400, -0.3, 'People here live better', { living: 0.5 }),
  fish: O('RES-07', 'Fishing harbour', 0.3, 240, 'any', 0.9, 'middling', 700, -0.2, 'The shoals cannot be struck flat like a field', { coast: true }),
  sugar: O('RES-08', 'Sugar plantation', 0.3, 300, 'plantation', 0.6, 'low', 1500, 0.2, 'The cane is burnt for Power: a little less Energy used', { look: FIELD }),
  phosphate: O('RES-14', 'Phosphate mine', 0.5, 360, 'rock', 0, 'middling', 700, 0.3, 'Fertiliser: all our farms give {each} more for each mine, {most} at most', { each: 0.01, most: 0.05, look: PIT }),
  tea: O('RES-15', 'Tea plantation', 0.3, 300, 'plantation', 0.1, 'good', 1200, -1.2, 'Calms the towns of the province more than any other farm', { look: FIELD }),
  coffee: O('RES-16', 'Coffee plantation', 0.35, 300, 'plantation', 0.1, 'high', 1500, 0.2, 'Sells dearest abroad: it adds most to our trade', { trade: 0.05, look: FIELD }),
  cocoa: O('RES-17', 'Cocoa plantation', 0.3, 300, 'plantation', 0.2, 'good', 1500, 0.2, 'Countries we have trade deals with like us {each} better for each, {most} at most', { each: 1, most: 4, look: FIELD }),
  cotton: O('RES-18', 'Cotton farm', 0.3, 240, 'plantation', 0, 'good', 1900, 0, 'Uniforms and tents: infantry costs {each} less for each farm, {most} at most', { each: 0.02, most: 0.1, look: FIELD }),
  iron: O('RES-10', 'Iron mine', 0.8, 420, 'rock', 1, 'middling', 1100, 0.4, 'Rich ore: our steelworks need {each} less materials for each mine, {most} at most', { each: 0.03, most: 0.15 }),
  bauxite: O('RES-20', 'Bauxite mine', 0.7, 420, 'rock', 1, 'middling', 1100, 0.4, 'Aluminium straight from the ground: all our bauxite mines give {each} more for each mine, {most} at most', { each: 0.04, most: 0.2, look: PIT, pays: 'decades' }),
  nickel: O('RES-21', 'Nickel mine', 0.9, 420, 'rock', 0.5, 'good', 900, 0.4, 'Hard steel: tanks and guns are finished {each} sooner for each mine, {most} at most', { each: 0.04, most: 0.2, look: PIT }),
  zinc: O('RES-22', 'Zinc mine', 0.7, 420, 'rock', 0.7, 'middling', 900, 0.4, 'Nothing rusts: our buildings and bases take {each} less upkeep for each mine, {most} at most', { each: 0.02, most: 0.1, look: PIT }),
  tin: O('RES-23', 'Tin mine', 0.7, 420, 'rock', 0.5, 'good', 900, 0.4, 'Solder: our electronics plants give {each} more for each mine, {most} at most', { each: 0.04, most: 0.2, look: PIT }),
  timber: O('RES-09', 'Sawmill', 0.25, 240, 'wood', 0.7, 'low', 500, 0, 'Homes, schools and other civil buildings cost {each} less for each mill, {most} at most', { each: 0.02, most: 0.1 }),
  rubber: O('RES-24', 'Rubber plantation', 0.35, 300, 'plantation', 0.4, 'good', 1500, 0.2, 'Good tyres: our vehicles use {each} less oil for each, {most} at most', { each: 0.03, most: 0.15, look: FIELD }),
  rare_earths: O('RES-11', 'Rare earths mine', 1.6, 540, 'rock', 1, 'high', 800, 0.4, 'Magnets and guidance: missiles need {each} less of every good for each mine, {most} at most', { each: 0.03, most: 0.15, look: SHAFT }),
  lithium: O('RES-25', 'Lithium mine', 1.4, 540, 'rock', 0.8, 'high', 600, 0.4, 'Batteries: our solar and wind farms give {each} more power for each mine, {most} at most', { each: 0.05, most: 0.25, look: SHAFT }),
  cobalt: O('RES-26', 'Cobalt mine', 1.4, 540, 'rock', 0.7, 'high', 800, 0.4, 'Engine blades: aircraft are finished {each} sooner for each mine, {most} at most', { each: 0.04, most: 0.2, look: SHAFT }),
  titanium: O('RES-27', 'Titanium mine', 1.2, 540, 'rock', 0.7, 'high', 800, 0.4, 'Light and strong: aircraft and submarines cost {each} less for each mine, {most} at most', { each: 0.03, most: 0.15, look: SHAFT }),
  oil: O('RES-01', 'Oil field', 1.2, 480, 'rock', 1, 'high', 700, 0.3, 'The fuel of every tank, ship and aircraft'),
  gas: O('RES-02', 'Gas works', 1.1, 420, 'rock', 1, 'high', 500, 0.3, 'Burns cleaner: our pollution falls {each} for each, {most} at most', { each: 0.02, most: 0.1 }),
  coal: O('RES-03', 'Coal mine', 0.45, 360, 'rock', 1.2, 'low', 1400, 0.6, 'Cheapest fuel to start, and the dirtiest', { pollution: 4 }),
  uranium: O('RES-12', 'Uranium mine', 1.5, 600, 'rock', 1, 'high', 400, 0.3, 'Feeds nuclear power stations and the bomb'),
  gold: O('RES-28', 'Gold mine', 1.3, 480, 'rock', 0, 'very high', 900, 0.4, 'Lenders trust us: we pay {each} less interest for each mine, {most} at most', { each: 0.03, most: 0.15 }),
  gems: O('RES-29', 'Gem mine', 1, 420, 'rock', 0, 'very high', 700, 1.6, 'Crime comes with it: more unrest around the mine than any other works', { look: SHAFT }),
};
/** What else comes out with it (docs/SPEC_DOMINATION.md 8.1), for each point: of the goods the ground gives, as a part of a plain point of that good; of aluminium and explosives, in their own units. Only works dig it out. */
export const ALSO: Readonly<Record<string, Partial<Record<'METAL' | 'RARE' | 'POWER' | 'BLAST', number>>>> = {
  iron: { RARE: 0.08 }, bauxite: { METAL: 0.3 }, nickel: { RARE: 0.15 }, zinc: { RARE: 0.15 }, tin: { RARE: 0.15 }, titanium: { METAL: 0.5 },
  rare_earths: { METAL: 0.3 }, lithium: { METAL: 0.25 }, cobalt: { METAL: 0.3 }, phosphate: { METAL: 0.2, BLAST: 1 }, uranium: { RARE: 0.1 }, coal: { METAL: 0.3 }, gas: { BLAST: 0.5 },
  gold: { RARE: 0.1 }, gems: { RARE: 0.08 }, timber: { POWER: 0.15 }, cotton: { METAL: 0.1 }, sugar: { POWER: 0.2 },
};
/** Aluminium for each point of bauxite, in its own units (ten tonnes): as it lies, and out of works. */
export const ALUMINIUM = { ground: 0.4, works: 2.5 };
/** How much of its good a point of it gives, next to the plain one of its kind. */
export const goodOf = (res: string): number => ORES[res]?.good ?? 1;
const share = (v: number) => (v >= 1 ? `${v} point${v === 1 ? '' : 's'}` : `${Math.round(v * 100)}%`);
/** The one thing only it does, in words. */
export const onlyOf = (res: string): string => { const o = ORES[res]; return o ? o.only.replace('{each}', share(o.each ?? 0)).replace('{most}', share(o.most ?? 0)) : ''; };
export const ORE_OF_CODE = new Map(Object.entries(ORES).map(([res, o]) => [o.code, res]));
/** The drawing a works borrows on the paper map, by its name. */
export const LOOKS_LIKE: Readonly<Record<string, string>> = Object.fromEntries(Object.values(ORES).flatMap((o) => (o.look ? [[o.works, o.look]] : [])));

/** Sugar cane: what one plantation saves of gas and coal a turn (thousand tonnes). */
export const CANE = 3;
export const GROUND: Record<Suits, (b: Record<'broken' | 'steep' | 'soft' | 'frozen', readonly TerrainId[]>) => readonly TerrainId[]> = {
  grain: (b) => [...b.broken, ...b.soft, ...b.frozen, 'DESERT', 'RAINFOREST', 'TAIGA'], paddy: (b) => [...b.broken, ...b.frozen, 'DESERT'], pasture: (b) => [...b.steep, ...b.soft, 'POLAR', 'DESERT', 'RAINFOREST'],
  plantation: (b) => [...b.steep, ...b.frozen, 'DESERT'], wood: () => ['DESERT', 'POLAR', 'TUNDRA'], rock: (b) => b.soft, any: () => [],
};

/** Much of one thing (docs/SPEC_DOMINATION.md 8.6): at so many works of one kind the whole country gets a name for it and a clear gain. */
export const STEPS = [{ at: 3, name: 'Producer' }, { at: 6, name: 'Major producer' }, { at: 10, name: 'Power' }] as const;
/** What grows with the steps. `own`: the one thing only this resource does, more of it; `food`: all our farms; `fuel`: our units' oil; `burn`: our stations' fuel; `atom`: our nuclear stations; `money`: what these works earn; `calm`: the mood of the whole country. */
export type Grows = 'own' | 'food' | 'fuel' | 'burn' | 'atom' | 'money' | 'calm';
const OWN: readonly number[] = [0.5, 1, 1.6]; // of the most its row allows
export const GROWS: Readonly<Record<string, { does: Grows; gain: readonly number[]; says: string }>> = {
  ...Object.fromEntries(Object.entries(ORES).filter(([, o]) => o.most && o.each !== undefined).map(([res]) => [res, { does: 'own' as const, gain: OWN, says: '' }])),
  maize: { does: 'food', gain: [0.03, 0.07, 0.12], says: 'All our farms give {} more food' }, rice: { does: 'food', gain: [0.03, 0.07, 0.12], says: 'All our farms give {} more food' },
  livestock: { does: 'food', gain: [0.03, 0.06, 0.1], says: 'All our farms give {} more food' }, fish: { does: 'food', gain: [0.03, 0.06, 0.1], says: 'All our farms give {} more food' },
  oil: { does: 'fuel', gain: [0.05, 0.1, 0.18], says: 'Our units need {} less oil' }, coal: { does: 'burn', gain: [0.05, 0.1, 0.15], says: 'Our power stations burn {} less' }, uranium: { does: 'atom', gain: [0.1, 0.2, 0.35], says: 'Our nuclear stations give {} more' },
  coffee: { does: 'money', gain: [0.25, 0.5, 1], says: 'Our coffee plantations earn {} more' }, sugar: { does: 'money', gain: [0.25, 0.5, 1], says: 'Our sugar plantations earn {} more' }, gems: { does: 'money', gain: [0.25, 0.5, 1], says: 'Our gem mines earn {} more' },
  tea: { does: 'calm', gain: [1, 2, 4], says: 'Unrest is {} lower everywhere' },
};
export const stepOf = (works: number): number => STEPS.filter((s) => works >= s.at - 1e-6).length;
/** The gain of a step (1 to 3) in words. */
export const stepSays = (res: string, step: number): string => { const g = GROWS[res], o = ORES[res]; if (!g || !step) return ''; const v = g.gain[step - 1]; return g.does === 'own' ? onlyOf(res).replace(/ for each[^,]*?, .*$/, '').replace(share(o.each ?? 0), `${share(Math.round((o.most ?? 0) * v * 100) / 100)} more on top`) : g.says.replace('{}', g.does === 'calm' ? `${v} point${v === 1 ? '' : 's'}` : share(v)); };
/** What the first three in the world get for their goods beyond the going price, and in Influence a turn; goods that wars are fought over count double. */
export const RANK = { price: [0.15, 0.08, 0.04], influence: [1, 0.6, 0.3], double: ['oil', 'gas', 'uranium', 'rare_earths', 'lithium', 'cobalt', 'titanium'] as readonly string[], squeeze: { price: 0.25, own: 0.5, anger: 1.2, turns: 26 } } as const;
