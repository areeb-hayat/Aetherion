/**
 * What is dug out of ground somebody else holds, for the books (sim/market): the points of each deposit a country works on ground it has taken, less those of its own
 * an enemy brigade stands on. Whole provinces lost to the owner are in the war's shock already (sim/shock). store/marketWatch publishes it once a day; the ledgers read it.
 */
export type Points = Record<string, number>;
let swing: ReadonlyMap<string, Points> = new Map();
export const publishGround = (m: ReadonlyMap<string, Points>): void => { swing = m; };
const NONE: Points = {};
/** Points of each deposit it gets (or, below nought, loses) this way. */
export const groundSwing = (nation: string | undefined): Points => (nation && swing.get(nation)) || NONE;
