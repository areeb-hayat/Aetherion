/**
 * What one model does that the others of its type do not (docs/SPEC_DOMINATION.md 7.2: every unit has one job nobody else does as well).
 * A unit's TYPE says how it fights (config/combat ROLES, air AIR_ROLE, naval NAVAL_ROLE); a row here changes that for one model, and gives it what only it can do. All of it is our picks.
 */
import { ORBAT } from '@/config/units';
import { ROLES, type TerrainClass } from '@/config/combat';
import { AIR_ROLE } from '@/config/air';
import { NAVAL_ROLE } from '@/config/naval';
import type { UnitType } from '@/config/units';

type Land = { attack: number; defence: number; antiArmour: number; hard: number };
type Air = { airToAir: number; airToGround: number };
type Sea = { antiShip: number; antiSub: number; antiAir: number };
export interface Job {
  /** The one thing it does better than anything else, for its card. */
  best: string;
  /** What a brigade or squadron of it is called, in place of the name of its type. */
  name?: string;
  land?: Partial<Land>; air?: Partial<Air>; sea?: Partial<Sea>;
  /** Its fire on a class of ground, times this. */
  on?: Partial<Record<TerrainClass, number>>;
  /** Crosses a river without a bridge in the same turn. */
  fords?: true;
  /** Builds the bridge for everybody of ours who stands with it, clears mines, and mends what is broken. */
  engineers?: true;
  /** Snow and heights hardly slow it, and it does not freeze (config/seasons SNOW.climbers). */
  climbs?: true;
  /** Comes ashore without losing force on the beach. */
  ashore?: true;
  /** Sees one province further than others. */
  scout?: true;
  /** Counts as this many aircraft to every site that shoots at it; and this share of it is gone after each attack, because it does not come back. */
  swarm?: { craft: number; spent: number };
  /** Brigades it carries over the sea, if not what its type does. */
  lift?: number;
}

export const JOBS: Readonly<Record<string, Job>> = {
  'ARM-04': { name: '{n} Light Armoured Brigade', best: 'Crosses rivers without a bridge and sees two provinces ahead.', land: { attack: 1.1, defence: 0.7, antiArmour: 0.6, hard: 0.6 }, fords: true, scout: true },
  'ARM-05': { name: '{n} Heavy Armoured Brigade', best: 'Breaks into towns, where other tanks are weak.', land: { attack: 1.5, defence: 1.1, antiArmour: 0.9 }, on: { URBAN: 1.7, MOUNTAIN: 0.8, JUNGLE: 0.8 } },
  'ARM-06': { name: '{n} Tank Destroyer Brigade', best: 'Kills tanks two to one, above all from the defence. Weak against soldiers on foot.', land: { attack: 0.5, defence: 0.7, antiArmour: 2.6, hard: 0.7 } },
  'VEH-01': { name: '{n} Fighting Vehicle Brigade', best: 'Fights beside the tanks and carries its soldiers through fire.', land: { attack: 1.15, defence: 1.05, antiArmour: 0.95, hard: 0.7 } },
  'INF-07': { name: '{n} Motorised Brigade', best: 'Infantry that keeps up with the tanks: four zones a turn.', land: { attack: 0.8, defence: 1.1, antiArmour: 0.6 } },
  'INF-08': { name: '{n} Mountain Brigade', best: 'At home in the mountains: it fights half as hard again there, and snow hardly slows it.', on: { MOUNTAIN: 1.5, JUNGLE: 1.15, OPEN: 0.9, DESERT: 0.85 }, climbs: true },
  'INF-09': { name: '{n} Marine Brigade', best: 'Lands on a hostile beach at full force, and crosses rivers as it comes to them.', land: { attack: 0.95 }, fords: true, ashore: true },
  'INF-10': { name: '{n} Engineer Brigade', best: 'Bridges rivers for everybody with it, lays and clears mines twice as fast, and mends what is broken.', land: { attack: 0.4, defence: 0.8, antiArmour: 0.4 }, fords: true, engineers: true },
  'AIR-04': { name: 'No. {#} Interceptor Squadron', best: 'Best of its age against aircraft. Carries nothing for the ground.', air: { airToAir: 1.45, airToGround: 0 } },
  'ATK-03': { name: 'No. {#} Stealth Strike Squadron', best: 'Strikes the ground before radar sees it.', air: { airToAir: 0.3, airToGround: 1.2 } },
  'ATK-04': { name: 'No. {#} Gunship Squadron', best: 'Circles over a battle and shoots at soldiers for hours. Only where the sky is ours: it cannot run or hide.', air: { airToAir: 0, airToGround: 1.3 } },
  'DRN-01': { best: 'Stays up all day and hunts one tank after another, with no pilot to lose.' },
  'DRN-03': { best: 'Hundreds at once: air defences run out of shots before it runs out of drones. A third of it is spent each time.', swarm: { craft: 5, spent: 0.33 } },
  'NAV-12': { best: 'Hits as hard as a frigate for a third of the price, close to home. One hit sinks it.', sea: { antiShip: 1.6, antiSub: 0, antiAir: 0.2 } },
  'NAV-13': { best: 'The shield of a whole fleet against aircraft and missiles, and a salvo for the coast.', sea: { antiShip: 1.1, antiSub: 0.4, antiAir: 1.7 } },
  'NAV-07': { best: 'Carries one brigade to a beach, for a quarter of what the big ship costs.', lift: 1 },
};
type Who = { type: UnitType; model?: string };
export const jobOf = (u: { model?: string }): Job | undefined => (u.model ? JOBS[u.model] : undefined);

/** One row for each type and model, made once: these are asked for thousands of times a day. */
const merged = <T extends object>(base: Partial<Record<UnitType, T>>, of: (j: Job) => Partial<T> | undefined) => {
  const m = new Map<string, T | undefined>();
  return (u: Who): T | undefined => {
    const own = u.model ? JOBS[u.model] : undefined; if (!own) return base[u.type];
    const k = `${u.type}${u.model}`; if (m.has(k)) return m.get(k);
    const b = base[u.type], x = of(own), r = b && x ? { ...b, ...x } : b; m.set(k, r); return r;
  };
};
export const roleOf = merged<NonNullable<(typeof ROLES)['INFANTRY']>>(ROLES, (j) => j.land);
export const airRoleOf = merged(AIR_ROLE, (j) => j.air);
export const seaRoleOf = merged(NAVAL_ROLE, (j) => j.sea);

/** What a country keeps of each kind, where more than one model does it: shares of the type; whatever it cannot field falls to the best it can. `where`: only for a country with that ground. */
/** Aircraft in one squadron at full strength: a swarm brings far more of them. */
export const craftIn = (u: { type: UnitType; model?: string }) => ORBAT.squadron * (jobOf(u)?.swarm?.craft ?? 1);
export const MIX: Partial<Record<UnitType, readonly { code: string; share: number; where?: 'mountains' | 'coast' }[]>> = {
  INFANTRY: [{ code: 'INF-07', share: 0.18 }, { code: 'INF-08', share: 0.18, where: 'mountains' }, { code: 'INF-09', share: 0.1, where: 'coast' }, { code: 'INF-10', share: 0.1 }],
  MECHANISED: [{ code: 'VEH-01', share: 0.55 }],
  ARMOURED: [{ code: 'ARM-04', share: 0.12 }, { code: 'ARM-05', share: 0.08 }, { code: 'ARM-06', share: 0.15 }],
  FIGHTER: [{ code: 'AIR-04', share: 0.3 }, { code: 'AIR-03', share: 0.2 }], STRIKE: [{ code: 'ATK-03', share: 0.2 }, { code: 'ATK-04', share: 0.08 }],
  DRONE_STRIKE: [{ code: 'DRN-03', share: 0.35 }],
  FRIGATE: [{ code: 'NAV-12', share: 0.2 }, { code: 'NAV-04', share: 0.2 }], DESTROYER: [{ code: 'NAV-13', share: 0.2 }], AMPHIBIOUS: [{ code: 'NAV-07', share: 0.6 }],
};
