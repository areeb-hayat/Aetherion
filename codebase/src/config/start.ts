/** The first ten minutes (docs/SPEC_SHIP.md 11): who we recommend, how a country is judged before the start, and the three first steps. */
import type { PaintedName } from '@/ui/icons/Painted';

/** Six ways to begin, from the easiest to the hardest. */
export const RECOMMENDED: readonly { id: string; says: string }[] = [
  { id: 'USA', says: 'The strongest of all. Everyone watches.' },
  { id: 'BRA', says: 'Room to grow, and no enemy at the border.' },
  { id: 'DEU', says: 'Rich factories, but the oil comes from abroad.' },
  { id: 'IND', says: 'Big, young and armed. An old enemy next door.' },
  { id: 'EST', says: 'Tiny, clever, and next to a giant.' },
  { id: 'EGY', says: 'The canal of the world, and little bread.' },
];

export type StartBarId = 'wealth' | 'people' | 'army' | 'calm' | 'ground';
export const START_BARS: Record<StartBarId, { label: string; icon: PaintedName; says: string }> = {
  wealth: { label: 'Wealth', icon: 'money', says: 'What the country makes in a year' },
  people: { label: 'People', icon: 'people', says: 'Who can work and serve' },
  army: { label: 'Army', icon: 'soldiers', says: 'Strength on land, in the air and at sea' },
  calm: { label: 'Calm', icon: 'support', says: 'How firmly the government sits' },
  ground: { label: 'Own supplies', icon: 'OIL', says: 'How much of its food, power, oil and metal comes from its own ground' },
};

/** How hard a start is, by points for what weighs on it. */
export const HARDNESS = [
  { upTo: 1.5, label: 'Gentle start', says: 'Time to learn and room to grow.' },
  { upTo: 3, label: 'Fair start', says: 'One thing to watch from the first day.' },
  { upTo: 4.5, label: 'Hard start', says: 'Friends come first here.' },
  { upTo: Infinity, label: 'Very hard start', says: 'For those who know the game.' },
] as const;

/** A neighbour this many times as strong is a danger; a stock this far short of our own use is one too; calm below this is one. */
export const START = { /** Who likes us this well is no danger. */ friendly: 25, /** From how many points a reason is named on the card; money only when it is what makes the start hard. */ weighty: 0.45, poorAt: 0.9, giant: 3, short: 0.5, rich: 1.6, restless: 40, firm: 65, top: 10, most: 3 } as const;

/** The first steps: each lights one thing on the screen, and is done by doing it. */
export const FIRST_STEPS = [
  { id: 'stock', says: 'Click the lit figure: the map shows where more could come from.' },
  { id: 'build', says: 'Click the lit place on the map and build there.' },
  { id: 'factory', says: 'Click the lit factory and pick what it makes.' },
  { id: 'meet', says: 'Click the lit neighbour, then Interact: everything between us happens there.' },
  { id: 'turn', says: 'That is all for this week. End the turn.' },
] as const;

/** Two things nobody can learn in the first week: each is said once, the first time it matters, and never again. */
export type LessonId = 'ready' | 'war';
export const LESSONS: Record<LessonId, { says: string; button: string }> = {
  ready: { says: 'Our factory finished something. Recruit it: places light up on the map, click one. Or sell it.', button: 'Show it' },
  war: { says: 'We are at war. Click a zone the enemy holds, choose land, air or naval, read the odds, confirm.', button: 'Show the nearest' },
};
