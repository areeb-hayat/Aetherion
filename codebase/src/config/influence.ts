/**
 * Influence (docs/SPEC_CLEAR_PLAY.md 9): points that come in every turn and are spent on acts towards other countries. Standing (store/prestige) is our name and is moved
 * by deeds alone; no friendly or ordinary act takes from it. Every country earns and spends by this one table.
 */
export type SourceId = 'base' | 'standing' | 'friends' | 'allies' | 'treaties' | 'exercises' | 'wonders' | 'seat' | 'makers' | 'institutes' | 'sanctioned' | 'badWar' | 'debt' | 'least';
export interface Source { label: string; /** Points for each one, and the most (or, for a loss, the worst) all of them together bring. */ each: number; most: number }
export const INFLUENCE = {
  /** The most that can be held, and what a campaign begins with. */
  most: 100, start: 30,
  /** What a country thinks of us before it counts as a friend. */
  friendOver: 30,
  /** However the world treats it, a country earns this much a turn. */
  least: 1,
  /** A turn, each of the others counts its friends anew once in so many. */
  recount: 12,
} as const;
export const SOURCES: Record<SourceId, Source> = {
  base: { label: 'Every country has', each: 2, most: 2 },
  standing: { label: 'Our standing', each: 1 / 20, most: 5 },
  friends: { label: 'Countries that like us', each: 0.5, most: 5 },
  allies: { label: 'Allies', each: 1, most: 4 },
  treaties: { label: 'Treaties in force', each: 0.25, most: 3 },
  exercises: { label: 'Joint exercises', each: 1, most: 2 },
  wonders: { label: 'Landmarks and wonders', each: 0.25, most: 2 },
  institutes: { label: 'Institutes abroad and monuments', each: 1, most: 6 },
  makers: { label: 'First among those who make it', each: 1, most: 5 },
  seat: { label: 'A seat on the Security Council', each: 1, most: 1 },
  sanctioned: { label: 'Countries that sanction us', each: -0.5, most: -4 },
  badWar: { label: 'A war with no good reason', each: -2, most: -2 },
  debt: { label: 'Missed payments on our debts', each: -1, most: -1 },
  least: { label: 'No country is ever without a voice', each: 1, most: 99 },
};

/** What an act costs whoever does it, in points. An act that is not here is free: war is paid for in standing, and to lift a ban costs nothing. */
export const ACT_PRICE: Readonly<Record<string, number>> = {
  improve: 3, open_border: 3, open_sky: 3, share_intel: 3, extradite: 3, unrecognise: 3,
  envoy: 4, exchange: 4, rebuild_ties: 4, asylum: 4, request_help: 4,
  joint_exercise: 3, summit: 6,
  trade_agreement: 5, transit: 5, non_aggression: 5, defence_pact: 10, alliance: 15,
  gift: 1, crisis_aid: 1,
  denounce: 3, expel_diplomats: 3, close_border: 3, close_sky: 3, press_smugglers: 3, demand: 3,
  export_controls: 6, sanctions: 6, recognise: 6, embargo: 8, sever_ties: 8, show_of_force: 6,
  lobby: 5, host: 6, helpFree: 15, border: 4, claim: 3, incident: 8,
};
export const priceOf = (act: string): number => ACT_PRICE[act] ?? 0;

/** How the other countries spend what they have to spare: they keep some back, and court a circle of countries while an act still brings enough warmth for its price. */
export const COURTING = {
  every: 2, keep: 40, most: 4, circle: 24, least: -15, worth: 0.4, acts: ['improve', 'exchange', 'envoy', 'summit'],
} as const;
