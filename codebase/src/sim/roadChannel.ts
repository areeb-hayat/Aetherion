/**
 * The links that stand (WAR_MODEL slice 12b), for the systems that feel them:
 * movement (speed), supply (cost) and the economy. roadStore publishes; no
 * imports, so anything can read it (the same arrangement as damageChannel).
 */
export interface LinkState {
  tier: 1 | 2 | 3;
  /** gameHours it opened; the effect ramps in from here. */
  since: number;
}

/** Looked up for every edge of every supply search and march — thousands of
 *  times a game-day — so the hot map is keyed by a NUMBER (a string key built
 *  per lookup was 1.7 s of one world-war game-day). */
let byNum: ReadonlyMap<number, LinkState> = new Map();
let links: ReadonlyMap<string, LinkState> = new Map();
let cut: (pid: number) => boolean = () => false;

export const linkKey = (a: number, b: number): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
const SHIFT = 131072; // 2^17: province ids stay under it
const num = (a: number, b: number) => (a < b ? a * SHIFT + b : b * SHIFT + a);

export function publishLinks(m: ReadonlyMap<string, LinkState>, isCut: (pid: number) => boolean) {
  links = m;
  cut = isCut;
  const n = new Map<number, LinkState>();
  for (const [k, v] of m) {
    const [a, b] = k.split('|').map(Number);
    n.set(num(a, b), v);
  }
  byNum = n;
}

/** The tier carrying traffic between two neighbours now (0 = none, or cut). */
export function linkTier(a: number, b: number): 0 | 1 | 2 | 3 {
  if (byNum.size === 0) return 0;
  const l = byNum.get(num(a, b));
  return !l || cut(a) || cut(b) ? 0 : l.tier;
}

/** Canals that stand (by number key), for the march and the supply trace. */
let canals: ReadonlySet<number> = new Set();
export function publishCanals(keys: Iterable<string>) {
  const n = new Set<number>();
  for (const k of keys) { const [a, b] = k.split('|').map(Number); n.add(num(a, b)); }
  canals = n;
}
export const canalBetween = (a: number, b: number): boolean => canals.size > 0 && canals.has(num(a, b));
export const anyCanals = (): boolean => canals.size > 0;

export const allLinks = (): ReadonlyMap<string, LinkState> => links;
export const anyLinks = (): boolean => byNum.size > 0;
