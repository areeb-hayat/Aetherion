/**
 * What trade tells the layers below it (S8): the share of each country's trade that still moves. The books of every nation read it
 * (sim/nationLedger); store/tradeTurn publishes it once a turn. No imports, so anything can read it. Absent = all of it.
 */
let kept: ReadonlyMap<string, number> = new Map();
export const publishTradeKept = (m: ReadonlyMap<string, number>): void => { kept = m; };
/** What sanctions with an aim come to, as a share of full ones, by "imposer>target"; absent = full ones. */
let aims: Readonly<Record<string, number>> = {};
export const publishSanctionAims = (m: Readonly<Record<string, number>>): void => { aims = m; };
export const sanctionAimOf = (pair: string): number => aims[pair] ?? 1;
export const tradeKeptOf = (nation: string): number => kept.get(nation) ?? 1;
