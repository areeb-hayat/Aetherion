/**
 * ============================================================================
 *  AETHERION — THE ORDER OF BATTLE  (WAR_MODEL.md)
 * ============================================================================
 *  Every unit a nation fields, derived — owner's decision — from the force
 *  model (`forcesOf`: budget, generation, manpower) and, for the largest
 *  forces, real equipment counts (config/units INVENTORY). Names are generic;
 *  the player renames its own.
 *
 *  COUNTS
 *    land     land personnel / the brigade slice, split by the US mix
 *    air      combat aircraft / squadron size: real counts where known, else
 *             the nation's air equipment at what the US pays per aircraft of
 *             its generation (calibrated on the US's own ~2,700)
 *    naval    real hulls where known, else the same calibration on the US
 *             fleet; none for a landlocked state
 *    missile  SAM batteries in proportion to the air arm (config ORBAT)
 *
 *  BASING (deterministic: by population, then id)
 *    brigades garrison the most populous provinces, one each;
 *    squadrons and SAM batteries sit at air bases — the most populous
 *    provinces, three squadrons to a base;
 *    ships at the most populous coastal provinces, ten to a port.
 *
 *  ponytail: ballistic and cruise batteries, drones and recon assets are
 *  defined (config/units) but not yet fielded — WAR_MODEL slice 7.
 */
import { ORBAT, INVENTORY, BOMBERS, UNIT_TYPES, type UnitType } from '@/config/units';
import { MILITARY, genQuality } from '@/config/military';
import { forcesOf } from '@/sim/military';
import { provinceCoastal } from '@/sim/geography';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { freshRecord, type Unit } from '@/sim/units';

/** Split `total` across `mix` by largest remainder, ties by the mix's order. */
function apportion(total: number, mix: Partial<Record<UnitType, number>>): [UnitType, number][] {
  const entries = Object.entries(mix) as [UnitType, number][];
  const sum = entries.reduce((n, [, w]) => n + w, 0);
  const raw = entries.map(([t, w]) => [t, (total * w) / sum] as const);
  const out = raw.map(([t, x]) => [t, Math.floor(x)] as [UnitType, number]);
  let left = total - out.reduce((n, [, c]) => n + c, 0);
  const byRem = raw.map(([, x], i) => [i, x - Math.floor(x)] as const).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  for (const [i] of byRem) {
    if (left <= 0) break;
    out[i][1]++;
    left--;
  }
  return out;
}

/** What the US pays, in this model's equipment dollars, per aircraft and per
 *  hull of quality 1 — the calibration everyone without real counts uses. */
function usCalibration() {
  const us = forcesOf('USA');
  const q = genQuality(us.generation);
  const inv = INVENTORY.USA;
  const d = MILITARY.domains;
  return {
    perAircraft: (us.stock * d.air) / (inv.aircraft * q),
    perHull: (us.stock * d.naval) / ((inv.surface + inv.subs + inv.carriers * UNIT_TYPES.CARRIER.weight) * q),
  };
}

export interface Counts {
  brigades: number;
  aircraft: number;
  surface: number;
  subs: number;
  carriers: number;
}

/** How much of each a nation fields. */
export function countsOf(id: string): Counts {
  const f = forcesOf(id);
  const brigades = Math.round((f.personnel * MILITARY.landManpowerShare) / ORBAT.brigadeSlice);
  const inv = INVENTORY[id];
  const coastal = f.naval > 0;
  if (inv) return { brigades, aircraft: inv.aircraft, surface: coastal ? inv.surface : 0, subs: coastal ? inv.subs : 0, carriers: coastal ? inv.carriers : 0 };
  const cal = usCalibration();
  const q = genQuality(f.generation);
  const d = MILITARY.domains;
  const aircraft = Math.round((f.stock * d.air) / (cal.perAircraft * q));
  const hulls = coastal ? (f.stock * d.naval) / (cal.perHull * q) : 0;
  // The US fleet's own surface-to-submarine balance.
  const subShare = INVENTORY.USA.subs / (INVENTORY.USA.surface + INVENTORY.USA.subs);
  return { brigades, aircraft, surface: Math.round(hulls * (1 - subShare)), subs: Math.round(hulls * subShare), carriers: 0 };
}

/** The whole order of battle for `id`, as it stands at `formed`. */
export function buildOrbat(id: string, formed = 0): Unit[] {
  const c = countsOf(id);
  const plan: [UnitType, number][] = [];
  const cap = (n: number) => Math.min(ORBAT.cap, n);

  // Land.
  plan.push(...apportion(cap(c.brigades), ORBAT.landMix));
  // Air: bombers first where a bomber fleet exists, the rest by role.
  const bomberSq = Math.round((BOMBERS[id] ?? 0) / ORBAT.squadron);
  const combatSq = Math.max(0, Math.round(c.aircraft / ORBAT.squadron) - bomberSq);
  if (bomberSq > 0) plan.push(['BOMBER', bomberSq]);
  if (combatSq > 0) plan.push(...apportion(cap(Math.max(ORBAT.minimum, combatSq)), ORBAT.airMix));
  // Naval: carriers, the surface fleet (a third destroyers for a modern navy),
  // submarines.
  if (c.carriers) plan.push(['CARRIER', c.carriers]);
  if (c.surface) {
    const dd = forcesOf(id).generation >= 4.3 ? Math.round(c.surface / 3) : 0;
    if (dd) plan.push(['DESTROYER', dd]);
    plan.push(['FRIGATE', cap(c.surface - dd)]);
  }
  if (c.subs) plan.push(['SUBMARINE', cap(c.subs)]);
  // Air defence, in proportion to the air arm.
  const sqTotal = bomberSq + combatSq;
  const samLong = sqTotal > 0 ? Math.max(ORBAT.minimum, Math.round(sqTotal * ORBAT.samPerSquadron)) : 0;
  if (samLong) {
    plan.push(['SAM_LONG', cap(samLong)]);
    plan.push(['SAM_SHORT', cap(samLong * ORBAT.shortPerLong)]);
  }

  // Bases.
  const world = useWorldStore.getState();
  const provs = provincesOf(id)
    .map((pid) => world.provinces.get(pid)!)
    .filter((p) => p && !p.isSea)
    .sort((a, b) => (b.data.population ?? 0) - (a.data.population ?? 0) || a.id - b.id);
  if (provs.length === 0) return [];
  const ports = provs.filter((p) => provinceCoastal(p));
  const airBase = (i: number) => provs[Math.floor(i / 3) % provs.length].id;
  const port = (i: number) => (ports.length ? ports[Math.floor(i / 10) % ports.length] : provs[0]).id;

  const units: Unit[] = [];
  let land = 0;
  let air = 0;
  let sea = 0;
  for (const [type, n] of plan) {
    const domain = UNIT_TYPES[type].domain;
    for (let k = 1; k <= n; k++) {
      let location: number;
      if (domain === 'land') location = provs[land++ % provs.length].id;
      else if (domain === 'naval') location = port(sea++);
      else location = airBase(air++);
      units.push({
        id: `${id}:${type}:${k}`,
        nation: id,
        type,
        number: k,
        location,
        strength: 1,
        record: freshRecord(formed),
        awards: [],
      });
    }
  }
  return units;
}
