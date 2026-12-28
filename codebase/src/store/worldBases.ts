/** Every base in the world (docs/SPEC_CLEAR_PLAY.md 6). A country's units are raised only when we have to do with it; until then its bases and what stands on them are worked out the way they will be raised, so its mark is where the base is. */
import type { InstallationKind } from '@/config/installations';
import { YEAR_HOURS } from '@/config/economy';
import { rivalsOf, seedInstallations } from '@/sim/orbat';
import { isSovereign } from '@/sim/sovereignty';
import { domainOfType, type Unit } from '@/sim/units';
import { useSimStore } from '@/store/simStore';
import { controllerOf, raisedAs, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

export interface WorldBase { nation: string; province: number; kind: InstallationKind; lease?: string }
interface Plan { bases: WorldBase[]; units: Unit[] }
let plans = new Map<string, Plan>(), planned = { year: -1, seed: '' };
const EMPTY: Plan = { bases: [], units: [] };
function planOf(n: string): Plan {
  const year = Math.floor(useSimStore.getState().gameHours / YEAR_HOURS), seed = `${year}|${useWorldStore.getState().sovereigntyRev}`;
  if (planned.seed !== seed) { plans = new Map(); planned = { year, seed }; }
  let p = plans.get(n);
  if (!p) { p = EMPTY; if (isSovereign(n)) { const units = raisedAs(n, rivalsOf(n)); p = { units, bases: seedInstallations(n, units).map(({ nation, province, kind }) => ({ nation, province, kind })) }; } plans.set(n, p); }
  return p;
}
let made: { of: unknown; seed: unknown; raised: string; by: Map<number, WorldBase[]> } | null = null;
/** All of them, by province. A base of a country that holds the ground no longer stands with whoever took it. */
export function worldBases(): ReadonlyMap<number, WorldBase[]> {
  const s = useUnitStore.getState(), has = new Set<string>(); for (const i of s.installations) if (!i.lease) has.add(i.nation);
  const raised = [...has].sort().join(), year = Math.floor(useSimStore.getState().gameHours / YEAR_HOURS), seed = `${year}|${useWorldStore.getState().sovereigntyRev}`;
  if (made && made.of === s.installations && made.seed === seed && made.raised === raised) return made.by;
  const by = new Map<number, WorldBase[]>(), put = (b: WorldBase) => { const l = by.get(b.province); if (l) l.push(b); else by.set(b.province, [b]); };
  for (const i of s.installations) put({ nation: i.nation, province: i.province, kind: i.kind, ...(i.lease ? { lease: i.lease } : {}) });
  const armed = new Set(s.units.map((u) => u.nation));
  for (const n of useWorldStore.getState().nations.keys()) if (!has.has(n) && !armed.has(n)) for (const b of planOf(n).bases) if (!by.get(b.province)?.some((x) => x.kind === b.kind)) put(b);
  made = { of: s.installations, seed, raised, by }; return by;
}
export const basesIn = (pid: number): readonly WorldBase[] => worldBases().get(pid) ?? [];
/** Who has the use of it now: the tenant, or whoever holds the ground. */
export const holderOf = (b: WorldBase): string => (b.lease ? b.nation : controllerOf(b.province));
const ON: Record<InstallationKind, (u: Unit) => boolean> = {
  ACADEMY: (u) => domainOfType(u.type) === 'land',
  AIR_BASE: (u) => !['land', 'naval', 'recon'].includes(domainOfType(u.type)),
  NAVAL_YARD: (u) => domainOfType(u.type) === 'naval',
};
let where: { of: unknown; by: Map<number, Unit[]>; armed: Set<string> } = { of: null, by: new Map(), armed: new Set() };
/** What really stands there: for what looks at it, never for the page. */
export function unitsOn(b: WorldBase): Unit[] {
  const { units } = useUnitStore.getState(), n = holderOf(b);
  if (where.of !== units) { const by = new Map<number, Unit[]>(), armed = new Set<string>(); for (const u of units) armed.add(u.nation); for (const u of units) if (u.strength > 0) { const l = by.get(u.location); if (l) l.push(u); else by.set(u.location, [u]); } where = { of: units, by, armed }; }
  const real = (where.by.get(b.province) ?? []).filter((u) => u.nation === n && !u.carrier && ON[b.kind](u));
  if (real.length || n !== b.nation || where.armed.has(n)) return real;
  return planOf(n).units.filter((u) => u.location === b.province && ON[b.kind](u));
}
/** Batteries that would guard its sky, of a country whose units are not raised yet. */
export const plannedUnits = (n: string): readonly Unit[] => planOf(n).units;
export const resetWorldBases = (): void => { made = null; plans = new Map(); planned = { year: -1, seed: '' }; where = { of: null, by: new Map(), armed: new Set() }; };
