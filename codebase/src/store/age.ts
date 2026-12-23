/** Which age it is (config/ages): read from the clock and the length of the campaign alone. */
import { AGES, techAge, type AgeId } from '@/config/ages';
import { turnsText } from '@/lib/turnText';
import { paceNow } from '@/store/pace';
import { useSimStore } from '@/store/simStore';

const WEEK = 168, now = () => useSimStore.getState().gameHours;
/** The turn an age begins with, in a campaign of this length. */
export const ageStart = (i: number): number => Math.round((AGES[i]?.from ?? 1) * paceNow().turns);
export const ageAt = (h: number = now()): AgeId => (h < ageStart(1) * WEEK ? 0 : h < ageStart(2) * WEEK ? 1 : 2);
export const turnsUntil = (i: AgeId, h: number = now()): number => Math.max(0, Math.ceil(ageStart(i) - h / WEEK));
/** Why something of a later age cannot be had yet; null when it can. */
export const notYet = (i: AgeId, h: number = now()): string | null => (ageAt(h) >= i ? null : `Opens with ${AGES[i].label.toLowerCase()}, in ${turnsText(turnsUntil(i, h))}`);
export const techNotYet = (year: number, h: number = now()): string | null => notYet(techAge(year), h);
