/**
 * The links that stand (WAR_MODEL slice 12b), for the systems that feel them:
 * movement (speed), supply (cost) and the economy. roadStore publishes; no
 * imports, so anything can read it (the same arrangement as damageChannel).
 */
export interface LinkState {
  tier: 1 | 2;
  /** gameHours it opened; the effect ramps in from here. */
  since: number;
}

let links: ReadonlyMap<string, LinkState> = new Map();
let cut: (pid: number) => boolean = () => false;

export const linkKey = (a: number, b: number): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function publishLinks(m: ReadonlyMap<string, LinkState>, isCut: (pid: number) => boolean) {
  links = m;
  cut = isCut;
}

/** The tier carrying traffic between two neighbours now (0 = none, or cut). */
export function linkTier(a: number, b: number): 0 | 1 | 2 {
  if (links.size === 0) return 0;
  const l = links.get(linkKey(a, b));
  return !l || cut(a) || cut(b) ? 0 : l.tier;
}

export const allLinks = (): ReadonlyMap<string, LinkState> => links;
export const anyLinks = (): boolean => links.size > 0;
