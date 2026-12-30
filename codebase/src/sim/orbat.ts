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
 *    brigades first form a covering force on the borders the nation faces
 *    (its rivals on the record, and whoever it is at war with when raised):
 *    one to each frontier province, most valuable first, up to
 *    `ORBAT.frontierShare` of the army; the rest garrison the most populous
 *    provinces, one each;
 *    squadrons and SAM batteries sit at air bases — the most populous
 *    provinces, three squadrons to a base;
 *    ships at the most populous coastal provinces, ten to a port.
 *
 *  ponytail: ballistic and cruise batteries, drones and recon assets are
 *  defined (config/units) but not yet fielded — WAR_MODEL slice 7.
 */
import { START_CARRIERS } from '@/config/nuclear';
import { nameArmy } from '@/config/unitNames';
import { MIX } from '@/config/unitJobs';
import { modelByCode } from '@/config/models';
import { TECHS } from '@/config/research';
import { TERRAIN_CLASS } from '@/config/combat';
import { START_FORCE } from '@/config/govern';
import { ARMIES } from '@/config/zoneWar';
import { armySize, raisedPower } from '@/sim/unitChannel';
import { importedPower } from '@/sim/armsChannel';
import { ORBAT, INVENTORY, BOMBERS, UNIT_TYPES, MISSILE_FORCES, DRONE_OPERATORS, DRONE_SHARE, type UnitType } from '@/config/units';
import { CARRIER_FLEETS, CARRIERS, FLEET_CARRIER, carrierClass, carriersOf } from '@/config/carriers';
import { MILITARY, genQuality } from '@/config/military';
import { isSovereign } from '@/sim/sovereignty';
import { forcesOf } from '@/sim/military';
import { provinceCoastal } from '@/sim/geography';
import { hasShores, shoreCell } from '@/sim/waterZones';
import { iceKind } from '@/sim/seaways';
import { equalEarth } from '@/map/data/sphere';
import { LANDING_SHIPS, NAVAL_CITIES, NO_HARBOUR } from '@/config/navalCities';
import type { Province } from '@/types';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { neighbours } from '@/sim/graph';
import { isRival } from '@/sim/diplomacy';
import { freshRecord, domainOfType, type Unit } from '@/sim/units';
import { startBorn } from '@/sim/competence';
import { unit as seeded } from '@/sim/people';
import { INSTALLATIONS, type InstallationKind } from '@/config/installations';

export interface Installation {
  id: string;
  nation: string;
  province: number;
  kind: InstallationKind;
  /** Seeded level, before any airfield or port tiers the player builds. */
  level: number;
  /** The zone it stands on, when the player chose one. */
  zone?: number;
  /** A civil airport (store/baseRoom): a home for one squadron, and nothing is raised there. */
  civil?: true;
  /** On another country's land (that country's id): only the tenant uses it, and nothing is raised there (S7b). */
  lease?: string;
  /** Levels built in the campaign (the seeded ones are already inside the nation's figures), when the last was finished, and what they cost. config/developments */
  added?: number;
  since?: number;
  paid?: number;
}

/** The installations a starting force already occupies: an air base where
 *  squadrons sit (a level per wing), a naval base where ships sit (a level
 *  per group), and academies in the most populous provinces, one per
 *  `brigadesPerAcademy` brigades. */
export function seedInstallations(nation: string, units: readonly Unit[]): Installation[] {
  const I = INSTALLATIONS;
  const count = (kind: 'air' | 'naval') => {
    const m = new Map<number, number>();
    for (const u of units) if (domainOfType(u.type) === kind) m.set(u.location, (m.get(u.location) ?? 0) + 1);
    return m;
  };
  const out: Installation[] = [];
  const add = (province: number, kind: InstallationKind, level: number) =>
    out.push({ id: `${nation}:${kind}:${province}`, nation, province, kind, level: Math.min(I.maxLevel, Math.max(1, level)) });
  for (const [pid, n] of [...count('air')].sort((a, b) => a[0] - b[0])) add(pid, 'AIR_BASE', Math.ceil(n / I.squadronsPerLevel));
  for (const [pid, n] of [...count('naval')].sort((a, b) => a[0] - b[0])) add(pid, 'NAVAL_YARD', Math.ceil(n / I.hullsPerLevel));
  const brigades = units.filter((u) => domainOfType(u.type) === 'land');
  const academies = Math.max(brigades.length ? 1 : 0, Math.ceil(brigades.length / I.brigadesPerAcademy));
  const seen = new Set<number>();
  for (const u of brigades) {
    if (seen.size >= academies) break;
    if (seen.has(u.location)) continue;
    seen.add(u.location);
    add(u.location, 'ACADEMY', 1);
  }
  return out;
}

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
  // the army of the first day: what it bought or raised since is not counted again, or every new brigade would ask for the next
  const f = forcesOf(id), first = Math.max(0, f.land - (importedPower(id)?.land ?? 0) - (raisedPower(id)?.land ?? 0));
  const men = (f.personnel * MILITARY.landManpowerShare) / ORBAT.brigadeSlice, brigades = Math.round(Math.max(men, (ARMIES.set[id] ?? 0) * armySize(id), (ARMIES.least * Math.sqrt(first / armySize(id)) * armySize(id)) / genQuality(f.generation) / (men > 0.5 ? 1 : 2)));
  const inv = INVENTORY[id];
  const coastal = f.naval > 0;
  const k = armySize(id);
  if (inv) return { brigades, aircraft: Math.round(inv.aircraft * k), surface: coastal ? Math.round(inv.surface * k) : 0, subs: coastal ? Math.round(inv.subs * k) : 0, carriers: coastal ? carriersOf(id) : 0 };
  const cal = usCalibration();
  const q = genQuality(f.generation);
  const d = MILITARY.domains;
  const aircraft = Math.round((f.stock * d.air) / (cal.perAircraft * q));
  const hulls = coastal ? (f.stock * d.naval) / (cal.perHull * q) : 0;
  // The US fleet's own surface-to-submarine balance.
  const subShare = INVENTORY.USA.subs / (INVENTORY.USA.surface + INVENTORY.USA.subs);
  return { brigades, aircraft, surface: Math.round(hulls * (1 - subShare)), subs: Math.round(hulls * subShare), carriers: coastal ? carriersOf(id) : 0 };
}

/** `id`'s land provinces next to ground owned by any of `facing`, most
 *  valuable first (then id). */
export function facingFrontier(id: string, facing: readonly string[]): number[] {
  if (!facing.length) return [];
  const world = useWorldStore.getState();
  const foes = new Set(facing);
  const out: number[] = [];
  for (const pid of provincesOf(id)) {
    const p = world.provinces.get(pid);
    if (!p || p.isSea) continue;
    for (const nb of neighbours(pid)) {
      const o = world.provinces.get(nb)?.nationId;
      if (o && foes.has(o)) {
        out.push(pid);
        break;
      }
    }
  }
  const value = (pid: number) => world.provinces.get(pid)?.data.value ?? 0;
  return out.sort((a, b) => value(b) - value(a) || a - b);
}

/** Who `id` stands guard against in peacetime: its rivals on the record
 *  (config/blocs.json) that share a land border with it. */
export function rivalsOf(id: string): string[] {
  const out: string[] = [];
  useWorldStore.getState().nations.forEach((_n, other) => {
    if (other !== id && isRival(id, other)) out.push(other);
  });
  return out.sort();
}

/** Where a navy lies: its real naval cities first (config/navalCities), then its other towns on the open sea by size. Never up a river, nor behind the ice while there is another. */
export function navalPorts(id: string, provs: readonly Province[]): Province[] {
  const coast = provs.filter((p) => !NO_HARBOUR.has(p.id) && (hasShores() ? shoreCell(p.id) !== undefined : provinceCoastal(p))), free = coast.filter((p) => !hasShores() || iceKind(shoreCell(p.id)!) === 0), out: Province[] = [];
  for (const [lng, lat] of NAVAL_CITIES[id] ?? []) {
    const [x, y] = equalEarth((lng * Math.PI) / 180, (lat * Math.PI) / 180), near = (free.length ? free : coast).reduce<Province | null>((b, p) => (!b || Math.hypot(p.centroid[0] - x, p.centroid[1] - y) < Math.hypot(b.centroid[0] - x, b.centroid[1] - y) ? p : b), null);
    if (near && !out.includes(near)) out.push(near);
  }
  for (const p of [...free, ...coast]) if (!out.includes(p)) out.push(p);
  return out;
}

/** Does a country have mountains to fight in, and a coast to land from? */
const MIX_GROUND = (provs: readonly Province[]) => ({ mountains: provs.filter((p) => TERRAIN_CLASS[p.data.terrain] === 'MOUNTAIN').length >= Math.max(1, provs.length * 0.08), coast: provs.some(provinceCoastal) });
export const groundsOf = (id: string) => { const world = useWorldStore.getState(); return MIX_GROUND(provincesOf(id).map((p) => world.provinces.get(p)!).filter((p) => p && !p.isSea)); };
/** The whole order of battle for `id`, as it stands at `formed`, its
 *  covering force facing `facing` (default: its rivals). */
export function buildOrbat(id: string, formed = 0, facing: readonly string[] = rivalsOf(id)): Unit[] {
  const c = countsOf(id);
  const plan: [UnitType, number][] = [];
  const cap = (n: number) => Math.min(ORBAT.cap, n);

  // Land.
  // (every sovereign state has soldiers to begin with, however small: S12, the owner's decision 6)
  const least = isSovereign(id) ? Math.max(START_FORCE.least, Math.min(START_FORCE.most, Math.round((useWorldStore.getState().basePopulation.get(id) ?? 0) / START_FORCE.perPeople))) : 0;
  plan.push(...apportion(Math.max(least, cap(c.brigades)), ORBAT.landMix));
  // Air: bombers first where a bomber fleet exists, the rest by role.
  const bomberSq = Math.round((BOMBERS[id] ?? 0) / ORBAT.squadron);
  const combatSq = Math.max(0, Math.round(c.aircraft / ORBAT.squadron) - bomberSq);
  if (bomberSq > 0) plan.push(['BOMBER', bomberSq]);
  if (carriersOf(id) && forcesOf(id).naval > 0) { const decks = (CARRIER_FLEETS[id] ?? []).reduce((n, [code, k]) => n + (CARRIERS[code].takes.includes('FIGHTER') ? 0 : k), 0); if (decks) plan.push(['HELICOPTER', decks]); }
  if (combatSq > 0) plan.push(...apportion(cap(Math.max(ORBAT.minimum, combatSq)), ORBAT.airMix));
  // Naval: carriers, the surface fleet (a third destroyers for a modern navy),
  // submarines.
  if (c.carriers) plan.push(['CARRIER', c.carriers]);
  const fleet = (CARRIER_FLEETS[id] ?? []).flatMap(([code, n]) => Array<string>(n).fill(code));
  if (c.surface) {
    const dd = forcesOf(id).generation >= 4.3 ? Math.round(c.surface / 3) : 0;
    if (dd) plan.push(['DESTROYER', dd]);
    const lift = Math.min(LANDING_SHIPS[id] ?? 0, Math.max(0, c.surface - dd - 1));
    if (lift) plan.push(['AMPHIBIOUS', lift]);
    plan.push(['FRIGATE', cap(c.surface - dd - lift)]);
  }
  if (c.subs) plan.push(['SUBMARINE', cap(c.subs)]);
  // Air defence, in proportion to the air arm.
  const sqTotal = bomberSq + combatSq;
  const samLong = sqTotal > 0 ? Math.max(ORBAT.minimum, Math.round(sqTotal * ORBAT.samPerSquadron)) : 0;
  if (samLong) {
    plan.push(['SAM_LONG', cap(samLong)]);
    plan.push(['SAM_MEDIUM', cap(samLong * ORBAT.mediumPerLong)]);
  }
  // Missile batteries where they are known to exist; drones for the
  // operators (config/units).
  const mf = MISSILE_FORCES[id];
  if (mf?.ballistic) plan.push(['BALLISTIC', mf.ballistic]);
  if (mf?.cruise) plan.push(['CRUISE', mf.cruise]);
  if (DRONE_OPERATORS.has(id) && sqTotal > 0) {
    const drones = Math.max(2, Math.round(sqTotal * DRONE_SHARE));
    plan.push(['DRONE_STRIKE', drones]);
  }

  // Bases.
  const world = useWorldStore.getState();
  const provs = provincesOf(id)
    .map((pid) => world.provinces.get(pid)!)
    .filter((p) => p && !p.isSea)
    .sort((a, b) => (b.data.population ?? 0) - (a.data.population ?? 0) || a.id - b.id);
  if (provs.length === 0) return [];
  const ports = navalPorts(id, provs);
  const I = INSTALLATIONS;
  // each base opens with a place free, so the first aircraft or ship can be raised at once (S12)
  const perBase = I.berths - START_FORCE.freePlaces;
  const airBase = (i: number) => provs[Math.floor(i / perBase) % provs.length].id;
  const port = (i: number) => (ports.length ? ports[Math.floor(i / perBase) % ports.length] : provs[0]).id;

  // Land: the covering force on the borders it faces, then the garrisons.
  const brigades = plan.filter(([t]) => UNIT_TYPES[t].domain === 'land').reduce((n, [, k]) => n + k, 0);
  const cover = facingFrontier(id, facing).slice(0, Math.floor(brigades * ORBAT.frontierShare));
  const landAt = (i: number) => (i < cover.length ? cover[i] : provs[(i - cover.length) % provs.length].id);

  const units: Unit[] = [], generation = forcesOf(id).generation;
  let land = 0;
  let air = 0;
  let sam = 0;
  let sea = 0;
  const squadrons = plan.filter(([t]) => UNIT_TYPES[t].domain === 'air').reduce((n, [, k]) => n + k, 0);
  const bases = Math.max(1, Math.ceil(squadrons / perBase));
  const own = provs.length ? MIX_GROUND(provs) : { mountains: false, coast: false }, knows = (code: string) => { const t = TECHS.find((x) => x.id === modelByCode.get(code)?.tech); return !t || (t.gen !== undefined && generation >= t.gen); };
  for (const [type, n] of plan) {
    // the special kinds stand among the others from the first day, for whoever already knows how to make them
    const mix = (MIX[type] ?? []).filter((x) => knows(x.code) && (!x.where || own[x.where])), special: (string | undefined)[] = []; for (const x of mix) for (let q = Math.floor(n * x.share); q > 0; q--) special.push(x.code);
    const domain = UNIT_TYPES[type].domain;
    for (let k = 1; k <= n; k++) {
      let location: number;
      if (domain === 'land') location = landAt(land++);
      else if (domain === 'naval') location = port(sea++);
      else if (domain === 'air') location = airBase(air++);
      // Air defence guards the air bases, spread across them.
      else location = airBase((sam++ % bases) * perBase);
      units.push({
        id: `${id}:${type}:${k}`,
        nation: id,
        type,
        ...(special.length && (k * special.length) % n < special.length ? { model: special[Math.floor((k * special.length) / n) - 1] ?? special[0] } : {}),
        ...(type === 'CARRIER' && fleet[k - 1] !== FLEET_CARRIER ? { model: fleet[k - 1] } : {}),
        ...(type === 'SUBMARINE' && k <= (START_CARRIERS[id]?.subs ?? 0) ? { model: 'SUB-02' } : {}), // those that carry its warheads
        number: k,
        location,
        strength: 1,
        ...(domain === 'land' ? { gen: Math.round(generation * 100) / 100 } : {}),
        born: startBorn({ type }, generation, seeded('age', id, type, k), formed),
        record: freshRecord(formed),
        awards: [],
      });
    }
  }
  // their decks are full on the first day, as far as half the fighters stay at home: carrier fighters, one strike squadron in four, helicopters where the deck takes nothing else
  const spare = (t: UnitType) => units.filter((u) => u.type === t && !u.carrier), jets = [...spare('FIGHTER')].reverse(), hits = [...spare('STRIKE')].reverse(), helis = spare('HELICOPTER'), keep = Math.ceil(jets.length / 2);
  const ships = units.filter((u) => u.type === 'CARRIER');
  for (let i = 0; i < 4; i++) for (const cv of ships) {
    const cls = carrierClass(cv.model); if (i >= cls.places) continue;
    const u = !cls.takes.includes('FIGHTER') ? helis.shift() : (i === 3 ? hits.shift() : undefined) ?? (jets.length > keep ? jets.shift() : undefined);
    if (u) { u.carrier = cv.id; u.location = cv.location; }
  }
  return nameArmy(id, units);
}

/** No province holds more than `cap` land units of one nation at the start: the extras stand in the nearest ground of the nation's own with room
 *  (so a war opens with fronts of four, not one pile). A nation with too few provinces keeps what does not fit where it is. */
export function spreadStacks(units: Unit[], own: ReadonlySet<number>, cap: number): Unit[] {
  const land = units.filter((u) => UNIT_TYPES[u.type].domain === 'land');
  const count = new Map<number, number>();
  for (const u of land) count.set(u.location, (count.get(u.location) ?? 0) + 1);
  const moved = new Map<string, number>();
  for (const u of [...land].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if ((count.get(u.location) ?? 0) <= cap) continue;
    // breadth-first over the nation's own provinces
    const seen = new Set<number>([u.location]);
    let ring = [u.location], found: number | undefined;
    for (let depth = 0; depth < 6 && found === undefined; depth++) {
      const next: number[] = [];
      for (const p of ring) for (const nb of neighbours(p)) {
        if (seen.has(nb) || !own.has(nb)) continue;
        seen.add(nb); next.push(nb);
        if (found === undefined && (count.get(nb) ?? 0) < cap) found = nb;
      }
      ring = next;
    }
    if (found === undefined) continue;
    count.set(u.location, (count.get(u.location) ?? 0) - 1);
    count.set(found, (count.get(found) ?? 0) + 1);
    moved.set(u.id, found);
  }
  return units.map((u) => (moved.has(u.id) ? { ...u, location: moved.get(u.id)!, zone: undefined } : u));
}
