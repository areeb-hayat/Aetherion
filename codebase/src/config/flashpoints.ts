/**
 * WHAT SETS TWO COUNTRIES AGAINST EACH OTHER (docs/SPEC_DOMINATION.md 12.4; owner, 2026-12-29: one or two new wars a year, at random and for real reasons: borders, revenge, kin, what lies in the ground).
 * Now and then something happens between two neighbours who like each other little. It puts them in a crisis; what comes of it, a war or talks, is theirs to decide. How: store/flashpoints.
 */
import type { GroundId } from '@/config/diplomacyDictionary';

export type FlashKind = 'revenge' | 'kin' | 'ground' | 'shots' | 'fishers' | 'fugitive';
export interface FlashDef { ground: GroundId; /** How often it is this one, where it could be. */ weight: number; /** {a} is wronged, {b} did it, {place}, {people}, {good}. */ title: string; says: string; why: string }
export const FLASHES: Record<FlashKind, FlashDef> = {
  revenge: { ground: 'annexed', weight: 3, title: '{a} wants {place} back', says: 'A hundred thousand march through its capital with maps of the lost land. The government says it has waited long enough.', why: 'the land {b} took' },
  kin: { ground: 'persecution', weight: 1.6, title: 'Riot in {place}', says: 'Police of {b} fired on {people} there. {a} says these are its own people, and that it will not look on.', why: 'what is done to its people in {place}' },
  ground: { ground: 'claim', weight: 1, title: '{a} claims {place}', says: 'Old maps are held up in its parliament. Under {place} lies {good}, and {a} has too little of it.', why: 'its claim to {place}' },
  shots: { ground: 'incident', weight: 1.2, title: 'Shots at the border near {place}', says: 'Eleven soldiers of {a} are dead. {b} says they had crossed over; {a} says they had not.', why: 'its soldiers shot near {place}' },
  fishers: { ground: 'incident', weight: 0.7, title: 'A boat sunk off {place}', says: 'A patrol of {b} rammed fishermen from {a}. Nine drowned, and it is all on film.', why: 'its fishermen drowned off {place}' },
  fugitive: { ground: 'harbouring', weight: 0.5, title: '{b} hides a wanted general', says: 'He tried to bring down the government of {a} and now gives speeches in {place}. {b} will not hand him over.', why: 'the general {b} hides' },
};
export const FLASH = {
  /** The first comes in these turns; then so many turns lie between two. At the normal pace that is about two a year, and two in three end in a war. */
  first: [5, 12], every: [16, 34],
  /** With so many wars going on among the others the world has enough. */
  wars: 4,
  /** They do not border on friendship: regard below this. */
  regard: 12,
  /** The odds it wants to see before it goes to war over it, whatever its temper; and nobody makes a crisis of a sure defeat or of a mouse. */
  odds: 0.85, mouse: 9,
  /** Unless it truly hates them. */ hates: -20, /** Countries this well off, both free, do not shoot at each other (0 to 1); countries smaller than this are left alone. */ settled: 0.5, people: 400_000,
  /** So long the anger holds. Regard lost on both sides. */
  holds: 26, sours: -28,
  /** Somebody talks them out of it: how often. */
  talks: 0.3,
  /** We are picked this much less often than somebody else would be. */
  us: 0.4,
} as const;
