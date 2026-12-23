/** Winning and rivals (docs/SPEC_SHIP.md 9 and 10): five ways to win, open to everybody from the first turn, and three to five countries that race us. */
import type { PaintedName } from '@/ui/icons/Painted';

export type PaceId = 'evening' | 'evenings' | 'grand';
export interface Pace {
  label: string; length: string; says: string;
  /** The end year falls this many turns after the start. */
  turns: number;
  /** Growth, building, research and projects go this much faster. */
  speed: number;
  rivals: number;
  /** What each victory takes. Conquest: share of the world's land and people taken since the start. Economy: times the greatest output of today, and turns held. Diplomacy: share of the world's votes. */
  conquest: number; economy: number; held: number; votes: number;
  /** A peace of ours binds this many times shorter than between two others: ten years would be two campaigns of one evening. */
  truce: number;
}
export const PACES: Record<PaceId, Pace> = {
  evening: { label: 'One evening', length: '2 to 4 hours', says: 'Everything goes faster, and three rivals race us.', turns: 260, speed: 3, rivals: 3, conquest: 0.03, economy: 1.5, held: 13, votes: 0.18, truce: 10 },
  evenings: { label: 'Several evenings', length: '8 to 12 hours', says: 'The normal rules, with four rivals.', turns: 780, speed: 1, rivals: 4, conquest: 0.07, economy: 1.75, held: 26, votes: 0.25, truce: 4 },
  grand: { label: 'Grand campaign', length: '25 hours or more', says: 'Slower, with longer races and five rivals.', turns: 2000, speed: 0.6, rivals: 5, conquest: 0.15, economy: 2.6, held: 52, votes: 0.33, truce: 2 },
};
export const DEFAULT_PACE: PaceId = 'evenings';

export type VictoryId = 'conquest' | 'economy' | 'diplomacy' | 'progress' | 'prestige';
export const VICTORIES: Record<VictoryId, { label: string; icon: PaintedName; how: string; won: string }> = {
  conquest: { label: 'Conquest', icon: 'attack', how: 'Take a share of the world\'s land and people that was not ours, and keep it quiet. A vassal counts half.', won: 'by the sword' },
  economy: { label: 'Economy', icon: 'money', how: 'Have the largest output in the world, for a while, with no hunger and no empty treasury.', won: 'by wealth' },
  diplomacy: { label: 'Diplomacy', icon: 'council', how: 'Lead a pact that holds the most votes on the world council.', won: 'by friendship' },
  progress: { label: 'Progress', icon: 'research', how: 'Finish the three great works: space, energy and medicine.', won: 'by knowledge' },
  prestige: { label: 'Prestige', icon: 'prestige', how: 'Have the best name in the world when the end year comes.', won: 'by its good name' },
};
export const VICTORY_IDS = Object.keys(VICTORIES) as VictoryId[];

export const VICTORY = {
  /** How far a rival's aim may stray from its character, from campaign to campaign. */
  whim: 0.5,
  /** Countries looked at besides us and our rivals: this many of the richest. */
  field: 14,
  /** We are told when somebody else has come this far. */
  warnAt: [0.6, 0.8, 0.92],
  /** A friend not sworn to anybody votes with whoever it likes best, from this regard on, and counts this much. A permanent seat counts for more. */
  friendAt: 45, friend: 0.5, seat: 5, /** A member of our club votes with us while it likes us this much. */ clubAt: 25,
  /** A good name: points a month for a rival who seeks it, for any other; what a finished great work brings. */
  fame: { seeker: 1.8, other: 0.7, atWar: -0.8, infamy: -0.02, most: 100, /** A great name fades: this part a month of what stands above the mark. */ fadeFrom: 60, fade: 0.04 },
} as const;

/** What a deed adds to a name that stands so high: all of it up to the mark, less and less above it, nothing at the top. Losses count in full. */
export const fameStep = (was: number, by: number): number => (by <= 0 ? by : by * Math.min(1, Math.max(0, VICTORY.fame.most - was) / (VICTORY.fame.most - VICTORY.fame.fadeFrom)));

export type RaceKind = 'output' | 'ally' | 'market' | 'project' | 'record';
/** Races with a rival: how long each lasts, in turns. */
export const RACES: Record<RaceKind, { label: string; turns: readonly [number, number] }> = {
  output: { label: 'Growth', turns: [26, 40] }, ally: { label: 'An ally', turns: [22, 34] }, market: { label: 'A market', turns: [20, 30] }, project: { label: 'A great work', turns: [30, 40] }, record: { label: 'A record', turns: [22, 34] },
};
export type RecordId = 'learning' | 'sun' | 'doctors' | 'roads' | 'homes';
/** Records: the first to open so many of a kind from now on. */
export const RECORDS: Record<RecordId, { says: string; codes: readonly string[]; need: number }> = {
  learning: { says: 'Who opens three universities first', codes: ['CIV-02'], need: 3 },
  sun: { says: 'Who opens four solar fields first', codes: ['PWR-03'], need: 4 },
  doctors: { says: 'Who opens three hospitals first', codes: ['CIV-01'], need: 3 },
  roads: { says: 'Who opens four markets first', codes: ['LIF-02'], need: 4 },
  homes: { says: 'Who opens four places to live first', codes: ['SOC-02', 'SOC-03', 'SOC-04'], need: 4 },
};
export const RACE = {
  atOnce: 2, first: 4, gap: 12, gapLeast: 8,
  /** A rival is done after this part of the time, at best and at worst. */
  pace: [0.85, 1.45],
  /** Output: growth a year that wins outright. Regard: points of liking that all but win a country. Stages of a project that win it. */
  output: 0.07, regard: 45, stages: 2,
  prize: { support: 4, fame: 3, lost: -1.5, growth: 0.002, years: 3 },
  hinder: { share: 0.0002, least: 2e7, slows: 0.16, every: 5, seen: 0.35, name: 4, fame: 2, regard: 8 },
  askEvery: 6, sharedLead: 0.3, sharedFrom: -25, sharedTrust: 3, sharedRegard: 8,
  offerLead: 0.3, offerTurns: 4,
  cheat: { often: 0.9, jump: 0.25, proof: 0.7, fame: 5 },
  /** A rival acts on its aim every so many turns; growth it gives itself, a year. */
  plan: 8, planGrowth: 0.005,
} as const;
