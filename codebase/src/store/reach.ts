/** What a unit can reach and what we KNOW is in there (P-036 K2). Enemy units
 *  only if our intelligence sees them; capitals, bases and civil works are
 *  public knowledge. */
import { MISSILE_RANGE_KM, RADIUS_KM, SAM_RANGE_KM, type StrikeTarget } from '@/config/air';
import { UNIT_TYPES } from '@/config/units';
import { INSTALLATION_LABEL } from '@/config/installations';
import { distanceKm } from '@/sim/movement';
import { reachKm, tankerFor } from '@/sim/reach';
import { canHitWords } from '@/sim/specFire';
import { domainOfType, type Unit } from '@/sim/units';
import { capitalProvinceOf } from '@/sim/territory';
import { useUnitStore, mapEnemies } from '@/store/unitStore';
import { isSilo, launcherById } from '@/store/silos';
import { useWorldStore } from '@/store/worldStore';
import { seenBy } from '@/store/landWar';
import { developmentsAt } from '@/store/buildings';
import { forecastStrike } from '@/store/airWar';

export interface Reach { km: number; extendedKm: number; provinces: number[]; why: string }

export function reach(unitId: string): Reach | null {
  const units = useUnitStore.getState().units;
  const u = launcherById(unitId);
  if (!u) return null;
  const km = reachKm([], u), extendedKm = reachKm(units, u);
  if (!km) return null;
  const provinces: number[] = [];
  for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea && p.id !== u.location && distanceKm(u.location, p.id) <= extendedKm) provinces.push(p.id);
  const what = RADIUS_KM[u.type] !== undefined ? 'combat radius' : MISSILE_RANGE_KM[u.type] !== undefined ? 'missile range' : SAM_RANGE_KM[u.type] !== undefined ? 'air defence cover' : 'gun range';
  const tanker = extendedKm > km ? tankerFor(units, u) : undefined;
  return { km, extendedKm, provinces, why: `reaches ${provinces.length} provinces from where it stands (${what}${tanker ? ', stretched by a refuelling squadron' : ''}); hits ${canHitWords(u)}` };
}

export interface Target {
  pid: number; kind: 'capital' | 'unit' | 'base' | 'works'; label: string;
  /** 1 = seen now or public record. */
  confidence: number;
  /** Rough worth of hitting it, 1..3. */
  value: 1 | 2 | 3;
  /** A strike by this unit today, when it can fly one. */
  forecast?: { lostAircraft: number; targetLoss: number; defences: number };
}

export function targets(unitId: string, within?: Reach | null): Target[] {
  const s = useUnitStore.getState();
  const u: Unit | undefined = launcherById(unitId);
  const r = within ?? reach(unitId);
  if (!u || !r) return [];
  const me = u.nation;
  const at = new Set(r.provinces);
  const provinces = useWorldStore.getState().provinces;
  const seen = seenBy(me);
  const out: Target[] = [];
  const nations = new Set<string>();
  for (const pid of at) { const n = provinces.get(pid)?.nationId; if (n && n !== me) nations.add(n); }
  for (const n of nations) {
    const cap = capitalProvinceOf(n);
    if (cap != null && at.has(cap)) out.push({ pid: cap, kind: 'capital', label: 'Capital', confidence: 1, value: 3 });
  }
  for (const e of s.units) {
    if (e.nation === me || !mapEnemies(me, e.nation) || !at.has(e.location) || !seen?.has(e.id)) continue;
    const d = domainOfType(e.type);
    out.push({ pid: e.location, kind: 'unit', label: UNIT_TYPES[e.type].label, confidence: 1, value: d === 'land' ? 1 : d === 'air' || d === 'missile' ? 2 : 3 });
  }
  for (const i of s.installations) if (i.nation !== me && mapEnemies(me, i.nation) && at.has(i.province)) out.push({ pid: i.province, kind: 'base', label: INSTALLATION_LABEL[i.kind], confidence: 1, value: 2 });
  for (const pid of at) {
    const owner = provinces.get(pid)?.nationId;
    if (!owner || owner === me || !mapEnemies(me, owner)) continue;
    for (const d of developmentsAt(pid)) if (d.state === 'intact') out.push({ pid, kind: 'works', label: d.kind, confidence: 1, value: 2 });
  }
  out.sort((a, b) => b.value - a.value);
  // Forecasts for the most valuable few: a strike resolution each is not free.
  if (!isSilo(u) && (RADIUS_KM[u.type] !== undefined || MISSILE_RANGE_KM[u.type] !== undefined)) {
    const kindOf = (t: Target): StrikeTarget => (t.kind === 'base' ? 'AIRBASE' : t.kind === 'unit' ? 'UNITS' : 'POWER');
    for (const t of out.filter((x) => x.kind !== 'capital').slice(0, 12)) {
      const f = forecastStrike([u.id], [], t.pid, kindOf(t));
      if (f) t.forecast = { lostAircraft: f.lostAircraft, targetLoss: f.targetLoss, defences: f.interceptors + f.sams };
    }
  }
  return out;
}
