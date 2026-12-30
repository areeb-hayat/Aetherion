/** What a war is declared for (docs/SPEC_DOMINATION.md 12.1). The goal is worth points in the war score as it is reached, and costs less at the peace table than anything else one asks for. */
import type { PaintedName } from '@/ui/icons/art';

export type GoalId = 'land' | 'revenge' | 'free' | 'vassal' | 'regime';
export interface WarGoal { id: GoalId; /** The provinces it is about. */ pids?: number[] }
export interface GoalDef { id: GoalId; label: string; says: string; /** How it is reached, as the player reads it. */ how: string; icon: PaintedName; /** How the world takes it, times the ordinary outrage over a war. */ outrage: number; picks?: boolean }
export const GOALS: Record<GoalId, GoalDef> = {
  land: { id: 'land', label: 'Take land', says: 'Provinces of theirs become ours.', how: 'Hold every province chosen', icon: 'map', outrage: 1, picks: true },
  revenge: { id: 'revenge', label: 'Punish them', says: 'Break their army and make them pay.', how: 'Destroy a third of their army', icon: 'war', outrage: 0.7 },
  free: { id: 'free', label: 'Set land free', says: 'Provinces of theirs become a country of their own.', how: 'Hold every province chosen', icon: 'country', outrage: 0.5, picks: true },
  vassal: { id: 'vassal', label: 'Make them our vassal', says: 'They stay a country, pay us and follow us.', how: 'Hold half of their land, or their capital and a third', icon: 'ally', outrage: 1.3 },
  regime: { id: 'regime', label: 'Change their government', says: 'A government like ours takes office there.', how: 'Take their capital', icon: 'law', outrage: 1.1 },
};
export const GOAL_ORDER: readonly GoalId[] = ['land', 'revenge', 'free', 'vassal', 'regime'];
export const GOAL = {
  /** Provinces one war can be declared for. */
  most: 8,
  /** The share of their army that has to go; the share of the land, and with the capital in hand. */
  army: 0.33, hold: 0.5, holdWithSeat: 0.33, seat: 0.6,
  /** What was the goal costs this much of its ordinary price at the table. */
  price: 0.7,
  /** An AI goes for a vassal when it is this many times the bigger economy, and for so many provinces at once. */
  vassalAt: 6, aiLand: 3,
} as const;
