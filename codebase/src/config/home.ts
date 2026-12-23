/** Politics at home (docs/SPEC_SHIP.md 10): support has to be earned. Six groups want named things; a promise is written down and falls due. */
import type { PopClass } from '@/config/pops';

export type GroupId = 'workers' | 'farmers' | 'business' | 'state' | 'thinkers' | 'faithful';
export interface GroupDef {
  label: string; classes: readonly PopClass[];
  /** Whom they vote for, and what they are called where nobody votes. */
  party: string; wing: string;
}
export const GROUPS: Record<GroupId, GroupDef> = {
  workers: { label: 'The workers', classes: ['LABOURERS'], party: 'Labour Party', wing: 'The unions' },
  farmers: { label: 'The farmers', classes: ['FARMERS'], party: 'Farmers\' Union', wing: 'The countryside' },
  business: { label: 'Business', classes: ['CAPITALISTS', 'OLIGARCHS'], party: 'Enterprise Party', wing: 'The money men' },
  state: { label: 'Soldiers and officials', classes: ['OFFICERS', 'BUREAUCRATS'], party: 'National Party', wing: 'The officers' },
  thinkers: { label: 'The educated', classes: ['INTELLIGENTSIA'], party: 'Liberal Party', wing: 'The reformers' },
  faithful: { label: 'The faithful', classes: ['CLERGY'], party: 'Faith and Family', wing: 'The clergy' },
};
export const GROUP_IDS = Object.keys(GROUPS) as GroupId[];

export const HOME = {
  /** Points of support a government loses each turn for doing nothing, and how far that goes down and good deeds go up. */
  fade: 0.16, floor: -28, ceiling: 24,
  /** Questions of every kind that wait for us at once; of those, wishes. */
  atOnce: 3, waiting: 2,
  /** Wishes on the table (promises with them), turns between two new ones, and turns before the same wish may come again. */
  open: 3, everyTurns: 4, againAfter: 60,
  /** Turns an unanswered wish stands. */
  stands: 13,
  /** Promises we can carry at once: ours, and while we govern under somebody else's programme. */
  promises: 2, promisesUnder: 1,
  /** What a wish is worth: met without a word, promised (at once), kept, broken, left lying. As shares of the wish's own points. */
  met: 1, given: 0.4, kept: 1.2, broken: -1.8, lapsed: -0.3,
  /** Anger points the group itself gains or loses, how far that goes, and the share that is forgotten each turn. */
  mood: { given: -3, met: -10, broken: 16, lapsed: 3, least: -18, most: 32, forget: 0.03 },
  /** Being returned to office, and what a new government starts with. */
  returned: 5, fresh: 3,
  /** Turns between two struggles at the top where nobody votes; how much of the officers' bought loyalty counts in it. */
  struggleTurns: 208, boughtCounts: 0.5,
  /** Turns a programme that is not ours binds us: after a lost vote or struggle, after a coup. */
  programme: { election: 208, struggle: 156, coup: 104 },
  /** Turns before a vote or a struggle at which we are told how it stands. */
  warnAt: [52, 26, 8],
  remember: 8,
} as const;
