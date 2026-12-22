/** Goods that get through all the same (slice S8; war spec 7): pure arithmetic over config/tradeRules SMUGGLE. */
import { SMUGGLE as S } from '@/config/tradeRules';

/** How willing a country is to let goods for `needy` slip over its border while `hunter` tries to stop them, 0 to 1. `likes`: its regard for each; `fears`: how much it fears the hunter. */
export const willing = (likesNeedy: number, likesHunter: number, fearsHunter: number): number =>
  Math.max(0, Math.min(1, S.willing.base + S.willing.regard * (likesNeedy - likesHunter) - S.willing.fear * Math.max(0, fearsHunter)));
/** Share of what is stopped that gets through: every door helps by how willing it is, each less than the one before, and guards on the water take their part. */
export const leakShare = (doors: readonly { willing: number; boats: boolean }[], strength: number): number =>
  S.most * (1 - S.guard * Math.max(0, Math.min(1, strength))) * (1 - doors.reduce((n, d) => n * (1 - S.door * (d.boats ? S.boats : 1) * d.willing), 1));
/** Chance a turn that a route is found. */
export const caughtChance = (stopped: number): number => S.caught * Math.max(0, Math.min(1, stopped));
