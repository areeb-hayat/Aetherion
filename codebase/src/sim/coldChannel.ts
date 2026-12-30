/** How cold the friends of one side of a war are towards the other (docs/SPEC_DOMINATION.md 12.4b): what trade, passage and regard read. store/warFriends keeps it. A leaf. */
export const COLD = { /** Regard above which a country counts as a friend, and where it is as close as can be. */ from: 30, full: 85, grow: 0.12, fade: 0.04, regard: 50, /** No passage from here on, no trade at all from there on. */ passage: 0.3, trade: 0.5 };
let cold: Record<string, number> = {};
export const publishCold = (c: Record<string, number>): void => { cold = c; };
/** How cold `a` is to `b`, 0 to 1. */
export const coldOf = (a: string, b: string): number => cold[`${a}>${b}`] ?? 0;
/** What is left of the trade between two countries, 0 to 1. */
export const warmTrade = (a: string, b: string): number => Math.max(0, 1 - Math.max(coldOf(a, b), coldOf(b, a)) / COLD.trade);
