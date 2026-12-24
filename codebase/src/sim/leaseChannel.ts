/**
 * Bases on other people's land, as every layer reads them (S7b, war spec 14). Diplomacy keeps the list (store/overseas); movement, air,
 * sea, supply, building and the ledger read it here, below. It is asked for, never pushed: a loaded save is right from its first hour.
 * Pure module: it imports nothing, so no store has to import another for it.
 */
export interface LeasePost {
  id: string; owner: string; host: string; province: number;
  /** The zone the host has given up; none until the map's zones are loaded. */ zone?: number;
  /** What it is on the map: an army base, an air base or a naval base. */ kind: 'ACADEMY' | 'AIR_BASE' | 'NAVAL_YARD';
  tier: 1 | 2 | 3;
  /** Dollars a year: rent, and what running it costs. None for the postings the world opened with (they are inside every figure). */ rent: number; upkeep: number;
  /** Share of the host's output that stood on the zone. */ lost: number;
}
let source: () => readonly LeasePost[] = () => posts;
let posts: readonly LeasePost[] = [], rev = 0;
let at = new Map<number, LeasePost[]>();
/** The one who keeps the list says where it is. The same array means nothing has changed. */
export const setLeaseSource = (f: () => readonly LeasePost[]): void => { source = f; };
const list = (): readonly LeasePost[] => {
  const now = source();
  if (now !== posts) {
    posts = now; rev++; at = new Map();
    for (const p of now) at.set(p.province, [...(at.get(p.province) ?? []), p]);
  }
  return posts;
};
/** Moves whenever the list does: caches key on it. */
export const leaseRev = (): number => { list(); return rev; };
export const leasesOf = (owner: string): LeasePost[] => list().filter((p) => p.owner === owner);
export const leasesAt = (pid: number): readonly LeasePost[] => { list(); return at.get(pid) ?? NONE; };
const NONE: readonly LeasePost[] = [];
export const leaseAt = (pid: number, owner: string, kind?: LeasePost['kind']): LeasePost | undefined => leasesAt(pid).find((p) => p.owner === owner && (!kind || p.kind === kind));
/** Zones of a province the host may not build on, earn from or station in. */
export const leasedZones = (pid: number): number[] => leasesAt(pid).flatMap((p) => (p.zone === undefined ? [] : [p.zone]));
/** Does `host` have a base of `guest` on its land? */
export const hosts = (host: string, guest: string): boolean => list().some((p) => p.host === host && p.owner === guest);
/** Share of a country's output it has given up with the ground. */
export const leasedOut = (host: string): number => { let n = 0; for (const p of list()) if (p.host === host) n += p.lost; return Math.min(0.5, n); };
/** What a country pays a year for its bases abroad: rent and running costs. */
export const leaseBill = (owner: string): number => { let n = 0; for (const p of list()) if (p.owner === owner) n += p.rent + p.upkeep; return n; };
