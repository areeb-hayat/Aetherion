/**
 * What a lease asks (S7b, war spec 14): where in a country a base could stand, what the ground earns its owner, and the rent that makes
 * giving it up worth their while. Reads only; the deal desk (store/dealItems) signs it and store/leases runs it.
 */
import { BASES } from '@/config/overseas';
import { INSTALLATION_KIND } from '@/config/buildings';
import { leaseRev } from '@/sim/leaseChannel';
import type { DealItem } from '@/sim/deals';
import { pactPartnersOf } from '@/sim/diplomacy';
import { portCell } from '@/sim/naval';
import { statecraft } from '@/sim/statecraftChannel';
import { capitalProvinceOf } from '@/sim/territory';
import { hasZones, zonesOf } from '@/sim/zones';
import { baseZones } from '@/store/baseZones';
import { leaseZone, useBuildingStore } from '@/store/buildings';
import { TURN_H, TURNS_A_YEAR, hours, type Case } from '@/store/dealCase';
import { useOverseasStore, type Base, type BaseKind } from '@/store/overseas';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

const L = BASES.lease;
export type LeaseItem = Extract<DealItem, { kind: 'base' }>;
/** A place a base could stand: the zone given up, and the dollars a year it earns its owner. */
export interface Site { province: number; name: string; zone?: number; land: number }

/** The ground in one province, or why there is none. `zone`: this one and no other. */
export function siteIn(pid: number, host: string, kind: BaseKind, zone?: number): Site | string {
  const p = useWorldStore.getState().provinces.get(pid);
  if (!p || p.isSea || p.nationId !== host) return 'That is not their land';
  if (controllerOf(pid) !== host) return `They do not hold ${p.name} themselves`;
  if (statecraft().demilitarised(pid, host)) return `A treaty keeps soldiers out of ${p.name}`;
  if (kind === 'NAVAL' && portCell(pid) === null) return `${p.name} has no coast`;
  const gdp = p.data.economy.gdp;
  if (!hasZones()) return { province: pid, name: p.name, land: (gdp * L.landShare) / 20 };
  const all = zonesOf(pid), taken = new Set(baseZones(pid).map((b) => b.zone));
  if (zone !== undefined) for (const z of all) if (z.id !== zone) taken.add(z.id);
  const z = leaseZone(INSTALLATION_KIND[BASES.kinds[kind].installation], pid, taken);
  if (!z) return zone === undefined ? `There is no free ground for it in ${p.name}` : 'It cannot stand on that zone: pick free ground outside the city';
  return { province: pid, name: p.name, zone: z.id, land: (gdp * L.landShare * z.a) / Math.max(1e-9, all.reduce((n, x) => n + x.a, 0)) };
}

let siteKey = '', siteFrom: unknown = null;
const siteMemo = new Map<string, Site[]>();
/** Where in the country it could stand, among the capital's province and the biggest: the cheapest ground first; for a garrison the coast before that, since brigades come by sea. */
export function sitesFor(host: string, kind: BaseKind): Site[] {
  const u = useUnitStore.getState(), w = useWorldStore.getState(), key = `${Math.floor(hours() / TURN_H)}|${leaseRev()}|${w.sovereigntyRev}|${w.provinceCount}|${u.installations.length}`, from = useBuildingStore.getState().sites;
  if (key !== siteKey || from !== siteFrom) { siteKey = key; siteFrom = from; siteMemo.clear(); }
  const k = `${host}|${kind}`, hit = siteMemo.get(k);
  if (hit) return hit;
  const cap = capitalProvinceOf(host), people = (pid: number) => w.provinces.get(pid)?.data.population ?? 0, inland = (pid: number) => Number(kind === 'GARRISON' && portCell(pid) === null);
  const out: Site[] = [];
  for (const pid of [...provincesOf(host)].sort((a, b) => inland(a) - inland(b) || Number(b === cap) - Number(a === cap) || people(b) - people(a) || a - b)) {
    if (out.length >= L.sites) break;
    const s = siteIn(pid, host, kind);
    if (typeof s !== 'string') out.push(s);
  }
  out.sort((a, b) => inland(a.province) - inland(b.province) || a.land - b.land || a.province - b.province); // cheapest ground first
  siteMemo.set(k, out);
  return out;
}

/** The base of ours a renewal is about. */
export const standing = (me: string, host: string, kind: BaseKind): Base | undefined => useOverseasStore.getState().bases.find((b) => b.owner === me && b.host === host && b.kind === kind);
/** Where this item would stand: the place it names, the base being renewed, or the best they have. */
export function siteOf(i: LeaseItem, c: Pick<Case, 'me' | 'them'>): Site | string {
  if (i.renew) { const b = standing(c.me, c.them, i.base); return b ? { province: b.province, name: useWorldStore.getState().provinces.get(b.province)?.name ?? '', zone: b.zone, land: b.land ?? 0 } : 'That base is gone'; }
  if (i.province !== undefined) return siteIn(i.province, c.them, i.base, i.zone);
  return sitesFor(c.them, i.base)[0] ?? (i.base === 'NAVAL' ? 'They have no free ground on the coast' : 'They have no free ground for it');
}
export const termOf = (i: LeaseItem): number => Math.max(1, Math.floor(i.turns ?? L.standard));

/** The most turns this lease may be signed for now: the host's longest term, less what a renewed one still has to run. */
export function mostTurns(i: LeaseItem, c: Pick<Case, 'me' | 'them' | 'close'>): number {
  const b = i.renew ? standing(c.me, c.them, i.base) : undefined, left = b?.until === undefined ? 0 : Math.max(0, Math.ceil((b.until - hours()) / TURN_H));
  return L.mostTurns[c.close.tier] - left;
}

/** Points of regard they are short of not minding it at all. */
export const minded = (i: LeaseItem, c: Case): number =>
  Math.max(0, BASES.consentAt + BASES.perSize * (i.size - 1) + BASES.protestPerTier * i.size - c.regard - (pactPartnersOf(c.them).includes(c.me) ? BASES.alliedBonus : 0));
/** The least rent a year they would sign for: what the ground earns them and what they mind, with what they ask on top. */
export function fairRent(i: LeaseItem, c: Case, ask: number): number {
  const s = siteOf(i, c), land = typeof s === 'string' ? 0 : s.land;
  return Math.ceil((Math.max(L.least * i.size, (land + minded(i, c) * L.resent * c.point) * (1 + Math.max(0, ask)) / c.cash) * (1 + 1e-9)) / 1e5) * 1e5;
}
/** What the lease is worth to them over its term: the rent above the least they would sign for (below 0: what is missing). Rent to come is worth less by the interest. */
export function leaseWorth(i: LeaseItem, c: Case, ask: number): number {
  const years = termOf(i) / TURNS_A_YEAR, over = ((i.rent ?? 0) - fairRent(i, c, ask)) * c.cash * years / (1 + (Math.max(c.ours, c.market) * years) / 2);
  return over < 0 ? over / (1 + Math.max(-0.05, ask)) : over;
}
