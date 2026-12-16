/**
 * ============================================================================
 *  AETHERION — MILITARY INSTALLATIONS  (WAR_MODEL.md)
 * ============================================================================
 *  Where units are raised and where they live.
 *
 *    ACADEMY      raises land brigades — one at a time per level.
 *    AIR BASE     stations squadrons (and the air defence batteries that
 *                 guard them) and raises new squadrons. A squadron must
 *                 always be based at one with room for it.
 *    NAVAL YARD   builds and stations ships.
 *
 *  The game already prices two of the three. The airfield development slot
 *  "expands air-wing capacity" (config/infrastructure `airPerTier: 1`) and
 *  the port slot "provides naval basing capacity" (`navalPerTier: 1`): a tier
 *  is a WING (three squadrons, the US Air Force's own wing) or a GROUP of ten
 *  hulls (a destroyer squadron's order). The player builds capacity with
 *  those slots, at their existing cost and time. Every nation also starts
 *  with the bases its forces already occupy (seeded from the order of battle,
 *  and separate from the economy's development so it moves no economy).
 *
 *  An academy is military construction, priced as the game already prices
 *  military construction: the fortification slot's first tier.
 */
import type { UnitType } from '@/config/units';

export type InstallationKind = 'ACADEMY' | 'AIR_BASE' | 'NAVAL_YARD';

export const INSTALLATION_LABEL: Record<InstallationKind, string> = {
  ACADEMY: 'Military academy',
  AIR_BASE: 'Air base',
  NAVAL_YARD: 'Naval yard',
};

export const INSTALLATIONS = {
  /** Squadrons per air-base level — a wing. */
  squadronsPerLevel: 3,
  /** Hulls per naval-yard level — a group. */
  hullsPerLevel: 10,
  /** Brigades an academy level trains at once. */
  brigadesPerLevel: 1,
  /** Brigades one starting academy serves: the US Army's ~10 main
   *  training centres against its ~93 brigades in this model. */
  brigadesPerAcademy: 10,
  maxLevel: 5,
};

/** How long a new unit takes to stand up, months — the middle of GDD 9.1's
 *  delivery range for what it is built from: a brigade's tanks (6–18), a
 *  squadron's aircraft (12–36), a ship (24–60), a battery's air defence
 *  systems (6–24). */
export const RAISE_MONTHS: Partial<Record<UnitType, number>> = {
  INFANTRY: 12, MECHANISED: 12, ARMOURED: 12, ARTILLERY: 12, AIRBORNE: 12, SPECIAL_FORCES: 12,
  FIGHTER: 24, STRIKE: 24, BOMBER: 24, AEW: 24, TANKER: 24,
  CARRIER: 42, DESTROYER: 42, FRIGATE: 42, SUBMARINE: 42,
  SAM_LONG: 15, SAM_SHORT: 15,
  // The rest of the catalogue (P-041): vehicle and support brigades a year, aircraft two,
  // ships three and a half, launchers fifteen months, drones six, satellites two years.
  SUPPORT: 12, HELICOPTER: 18, TRANSPORT: 24, AMPHIBIOUS: 42, AUXILIARY: 30,
  BALLISTIC: 15, CRUISE: 15, COASTAL: 15, DRONE_ISR: 6, DRONE_STRIKE: 6,
  RECON_SAT: 24, COMSAT: 24, ASAT: 30,
};

/** Which installation raises which domain. */
export const RAISED_AT: Record<'land' | 'air' | 'naval' | 'missile' | 'drone' | 'recon', InstallationKind> = {
  land: 'ACADEMY',
  air: 'AIR_BASE',
  missile: 'AIR_BASE',
  naval: 'NAVAL_YARD',
  drone: 'AIR_BASE',
  recon: 'AIR_BASE',
};
