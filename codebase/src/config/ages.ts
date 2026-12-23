/** The three ages of a campaign (docs/SPEC_SHIP.md 10): each opens new projects, weapons and crises, and one great event changes the board. */
import type { ResourceCategory } from '@/config/resources';
import type { ProjectId } from '@/config/projects';
import type { StoryId } from '@/config/stories';
import type { PaintedName } from '@/ui/icons/Painted';

export type AgeId = 0 | 1 | 2;
export interface Age { label: string; short: string; icon: PaintedName; says: string; /** It begins after this part of the campaign. */ from: number; /** ...and its great event strikes after this part of the age. */ event: number }
export const AGES: readonly Age[] = [
  { label: 'The age of rise', short: 'Rise', icon: 'build', says: 'Everybody builds. The places at the table are still open.', from: 0, event: 0.42 },
  { label: 'The age of rivalry', short: 'Rivalry', icon: 'goal', says: 'The table is full. What one gains, another loses.', from: 0.3, event: 0.25 },
  { label: 'The age of reckoning', short: 'Reckoning', icon: 'war', says: 'Old debts fall due, and somebody will win.', from: 0.65, event: 0.25 },
];
/** What opens later than the first age. */
export const PROJECT_AGE: Partial<Record<ProjectId, AgeId>> = { space: 1, energy: 1, atom: 1, chips: 1, launch: 1, games: 1, capital: 2, fund: 2 };
export const STORY_AGE: Partial<Record<StoryId, AgeId>> = { hacking: 1, bank: 1, blackout: 2, leak: 2 };
/** The age a technology opens in, by the first year it is thinkable (config/research). */
export const techAge = (year: number): AgeId => (year <= 2027 ? 0 : year <= 2031 ? 1 : 2);

export type EventId = 'oil' | 'grain' | 'plague' | 'giant' | 'heat' | 'machine';
export interface WorldEventDef {
  label: string; icon: PaintedName; age: AgeId; says: string;
  /** What it does, in plain words; {nation} is whom it strikes. */
  does: readonly string[];
  /** For us in particular. */
  advice: string;
  turns: number;
  /** World prices, as a share on top. */
  price?: Partial<Record<ResourceCategory, number>>;
}
export const EVENTS: Record<EventId, WorldEventDef> = {
  oil: { label: 'The oil runs dry', icon: 'OIL', age: 0, says: 'Three great fields give out in one winter. The tankers wait in line, and so do the cars.', does: ['Fuel costs two thirds more', 'Who sells it grows rich, who buys it pays'], advice: 'Wells and power plants of our own are worth more now.', turns: 52, price: { FUEL: 0.65 } },
  grain: { label: 'The year without a harvest', icon: 'drought', age: 0, says: 'No rain on three continents. Bread is the only news.', does: ['Food costs four fifths more', 'Unrest grows in the poor countries'], advice: 'Farms, markets and a full store of food keep our streets quiet.', turns: 44, price: { AGRICULTURE: 0.8 } },
  plague: { label: 'The grey fever', icon: 'sickness', age: 1, says: 'It came with a passenger nobody remembers. Now the airports are empty.', does: ['Every economy shrinks for a year', 'Countries with health for all lose half as much'], advice: 'The national project Health for all halves it, even now.', turns: 52 },
  giant: { label: 'A giant stumbles', icon: 'crash', age: 1, says: 'The banks of {nation} closed on a Friday, and did not open on Monday.', does: ['{nation} loses output for two years, and its streets are restless', 'Its friends lose a little with it'], advice: 'Its place in the race is open. So are its friends.', turns: 104 },
  heat: { label: 'The long summer', icon: 'drought', age: 2, says: 'The third year of it. In the south the fields are glass, in the north they plant vines.', does: ['Hot countries lose growth, cold ones gain a little', 'Food costs two fifths more'], advice: 'Dams, irrigation and farms are what others will need.', turns: 156, price: { AGRICULTURE: 0.4 } },
  machine: { label: 'The machine that thinks', icon: 'CHIPS', age: 2, says: 'It read every book in a night, and in the morning it had questions.', does: ['Countries that know large computing grow faster for years', 'The others fall behind'], advice: 'Large computing is a matter of a few turns of research.', turns: 260 },
};
export const EVENT_IDS = Object.keys(EVENTS) as EventId[];
/** How hard each strikes: growth a year and for how many years, unrest, regard. */
export const EVENT = {
  grain: { poor: 0.45, unrest: 3 }, plague: { growth: -0.05, years: 1, healthy: 0.5 },
  giant: { growth: -0.055, years: 2, unrest: 6, friends: -0.012 }, heat: { hot: 25, cold: 48, loss: -0.012, gain: 0.004, years: 3 }, machine: { knows: 'datacentres', growth: 0.01, rest: -0.003, years: 6 },
} as const;
