/**
 * How the other countries think (S11; spec 8, 20.6, 22.10): temperament, what they do between wars, and how they fight.
 * Time is turns (a week) unless it says days. What each act costs and does is in diplomacyDictionary; what a battle costs in combatDictionary.
 */
import type { DemandId } from '@/sim/dialogue';

/** Temperament, 0 to 1 each. `bold`: ready to threaten and fight; `warm`: ready to give and to talk; `false`: ready to break its word. */
export const TEMPER = {
  /** Share of boldness that is the leader's own; the rest is the kind of government. */
  leader: 0.6,
  /** Appetite for war is multiplied by between these, from the meekest to the boldest. */
  war: [0.6, 1.4],
  /** The first years: appetite for war starts at this share and is whole after so many years (22.10). */
  safe: { share: 0.35, years: 3 },
  /** Tension: a rival (regard this low) is worth this much more appetite. */
  rival: { regard: -50, more: 0.15 },
  /** The strongest so many countries leave each other alone unless the reason is at least this good. */
  great: { rank: 8, provoked: 0.7 },
  words: [[0.35, 'cautious'], [0.6, 'steady'], [1.01, 'warlike']] as [number, string][],
} as const;

/** Between wars. Every acting country has its say once in `round` turns. */
export const AI_STATE = {
  round: 4,
  /** The world sends us at most one friendly act in so many turns, and one demand. */
  us: { kind: 9, demand: 16, call: 10, lease: 78, drill: 26 },
  /** Somebody takes notice of us who borders us, is close or hostile by this much regard, or is among this many of the strongest. */
  notices: { regard: 35, rank: 8 },
  /** An act it does not want at least this much is not worth a government's time; and it keeps this share of a year's income back. */
  worthIt: 34, keep: 0.05,
  /** Turns the same country rests after the same kind of act on the same other one, on top of the act's own rest. */
  rest: 26,
  /** Regard (ours of them, theirs of us) at which each is considered. */
  gift: { mine: 10, theirsUnder: 45, fear: 40 },
  aid: { mine: 25 },
  /** What a gift or aid is worth at most, as a share of a year's income of the one who gets it: a giant's small change must not run a small country. */
  most: { gift: 0.005, crisis_aid: 0.02 } as Record<string, number>,
  talk: { mine: 5, theirsUnder: 60 },
  intel: { mine: 45 },
  drill: { mine: 45 },
  expel: { mine: -55 },
  force: { mine: -40, bold: 0.5 },
  /** Taking in those who flee a country it dislikes, and handing them back to one it likes or fears. */
  asylum: { mine: -15 }, extradite: { mine: 35, fear: 45 },
  border: { shut: -50, open: -25, bold: 0.45 },
  controls: { on: -45, off: -15 },
  /** Treaties: notice when regard has fallen this far under what signing asked; torn up when it pays (regard, boldness, falseness, strength). */
  leave: { under: 30 },
  betray: { regard: -20, bold: 0.6, false: 0.6, edge: 2.5, rest: 52 },
  /** Ultimatums: only with a reason, if they would probably give in, or if the sender could win the war that follows; land only by the bold. */
  ultimatum: { bold: 0.45, chance: 0.4, edge: 2, act: 1.3, regard: -25, turns: 4, worldRest: 6, land: 0.65, pairRest: 104 },
  /** Asked quietly first by the less bold. */
  demand: { chance: 0.5 },
  /** Hosting other people's talks: what it asks of the host. */
  host: { warm: 0.45, rank: 40 },
  /** Suing for peace: this many turns of war, losing by this much score or this much ground, and the winner is content with this much. */
  sue: { after: 8, behind: 20, content: 25 },
  /** Sanctions with an aim: a sector is hit when it hurts them this many times what it costs us. The bold hit everything. */
  aim: { worth: 1.5, all: 0.75 },
  /** Changing doctrine: losing a war by this much, or facing a neighbour this much stronger. */
  doctrine: { behind: 15, outmatched: 2, notBefore: 52 },
} as const;
/** What a country asks for first, second, third: what was taken, what hurts, then money and ground. */
export const DEMAND_ORDER: DemandId[] = ['RETURN_LAND', 'LIFT_SANCTIONS', 'HALT_PROGRAMME', 'DEMILITARISE', 'TRIBUTE', 'CEDE_LAND'];

/** Bases and money among themselves (S7b, S7c). */
export const AI_DEALS = {
  /** One country looks for a base each turn: those with this strength rank; at most so many of its own begun this campaign, and in the world in a year. */
  lease: { rank: 15, own: 3, worldYear: 2, turns: 208, size: 1 as 1 | 2 | 3, over: 1.1, share: 0.1, closer: 0.6 },
  /** Knowledge sold to a friend, at the price a licence costs everyone: regard on both sides, and turns between two such sales in the world. */
  tech: { regard: 45, worldRest: 3 },
  /** Money lent to a friend in trouble. */
  help: { regard: 40, share: 0.002 },
} as const;

/** The land campaign (spec 8). */
export const AI_CAMPAIGN = {
  /** Provinces deep the staff looks for an objective; days without getting nearer before it picks another. */
  deep: 6, staleDays: 84,
  /** What a province on the way to the objective, one that cuts others off, and one that is asked for in the war aims are worth, against its own value (0 to 1). */
  way: 1.2, cutsOff: 1.5, aim: 1.5,
  /** Where it cannot yet bring enough, it gathers: brigades sent a week to the ground next to the target. */
  gather: 6,
  /** Cities it garrisons: near the front this many provinces, at least this weight; brigades in each; orders a week. */
  /** Brigades in the fields of their own province go for an enemy zone beside them when they bring this many times what stands on it. */
  counter: 1.3,
  /** Days a garrison has been shut in before it goes out against a thin ring. */
  sallyAfterDays: 7,
  garrison: { near: 1, weight: 0.12, most: 2, orders: 4, /** From this weight of a town on, one brigade never leaves it while the enemy is next door (a town of a million; a capital always keeps one). */ stays: 0.45 },
  /** A brigade on foreign ground facing this many times what stands with it pulls back, if there is a way. */
  withdraw: { ratio: 3 },
  /** Relief of a surrounded city: the strength it gathers against the ring first; a garrison cuts its way out at these odds, or when the food is gone. */
  relief: { ratio: 1.2, reachKm: 450, breakout: 0.55 },
} as const;

export const AI_SEA = {
  /** A strait is worth holding when it stops this share of the enemy's trade; ships in it. */
  strait: { share: 0.2, near: 3 },
  /** Warships sent along with a convoy, and how much of an idle fleet that may take. */
  escort: { ships: 2, share: 0.4 },
  /** Landings behind a front that has not moved for so many days. */
  stuckDays: 56,
} as const;

export const AI_AIR = {
  /** Fighters that go with a strike, at most. */
  escorts: 1,
  /** Batteries and shields over the target are struck first when so many cover it; fields first when the enemy has more fighters by this. */
  shieldsFirst: 1, fieldsFirst: 1.1,
  /** Transports flown toward a surrounded city. */
  airlift: 2,
  /** Strikes on ships at sea a country sends a day, at most. */
  shipStrikes: 3,
} as const;
