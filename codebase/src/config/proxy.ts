/** Help for one side of somebody else's war (docs/SPEC_DOMINATION.md 12.5): weapons, money or advisers, turn after turn, in secret until it is found out. */
import type { PaintedName } from '@/ui/icons/art';

export type HelpKind = 'arms' | 'money' | 'advisers';
export const HELP: Record<HelpKind, { label: string; icon: PaintedName; does: string; /** Chance a turn that it is found out, against services that see half of what there is. */ risk: number }> = {
  arms: { label: 'Weapons and shells', icon: 'shell', does: 'Shells from our store, and six worn brigades refitted a turn', risk: 0.07 },
  money: { label: 'Money', icon: 'pay', does: 'Pays for their army and their food', risk: 0.03 },
  advisers: { label: 'Advisers', icon: 'soldiers', does: 'Officers of ours teach six brigades a turn to fight better', risk: 0.05 },
};
export const PROXY = {
  /** Money a turn: a share of the receiver's yearly economy, at most so much. */ share: 0.0015, most: 2e9,
  /** What the officers cost a turn. */ officers: 2.5e7,
  /** Shells a turn: this share of what the giver has in store. */ shells: 0.02,
  brigades: 6, refit: 0.06, teach: 5, taughtTo: 70,
  /** Found out: what the one it hurts thinks of the giver from then on, what its friends think, and what it does to our name. */ anger: -28, friends: -6, prestige: 3,
  /** What going on in the open costs in regard each turn. */ open: -1.5,
  /** Another country begins: the least it must prefer one side over the other, and the chance a turn then. */ prefers: 45, starts: 0.05, atOnce: 2, turns: 26,
};
