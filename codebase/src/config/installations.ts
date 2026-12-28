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
import { TURN_DAYS } from '@/config/stockpiles';

export type InstallationKind = 'ACADEMY' | 'AIR_BASE' | 'NAVAL_YARD';

export const INSTALLATION_LABEL: Record<InstallationKind, string> = {
  ACADEMY: 'Army base',
  AIR_BASE: 'Air base',
  NAVAL_YARD: 'Naval base',
};

export const INSTALLATIONS = {
  /** Units that can call one air base or naval base home, whatever its level (the owner's rule). A squadron is based there; a ship
   *  counts while it is in port, so sending it to sea frees the berth. More units need more bases. */
  berths: 3,
  /** Squadrons per air-base level — a wing (how starting forces are laid out). */
  squadronsPerLevel: 3,
  /** Hulls per naval-yard level (how starting forces are laid out). */
  hullsPerLevel: 3,
  /** Brigades an academy level trains at once. */
  brigadesPerLevel: 1,
  /** Brigades one starting academy serves: the US Army's ~10 main
   *  training centres against its ~93 brigades in this model. */
  brigadesPerAcademy: 10,
  maxLevel: 5,
};

/** Which system goes out with each kind of base (sim/damageChannel). */
export const WORKS_AS = { AIR_BASE: 'RUNWAY', NAVAL_YARD: 'PORT', ACADEMY: 'CAMP' } as const satisfies Record<InstallationKind, string>;
/** A base's health (store/baseHealth): at or under `outAt` nothing works there until it is repaired. Repairing costs this share of a new base, and takes these days, for one hurt to nothing. */
/** `again`: share of its health a base out of work keeps after another hit; at DAMAGE.destroyedAt hits nothing is left of it. */
export const BASE = { outAt: 0.5, again: 0.5, repairShare: 0.6, repairDays: { AIR_BASE: 28, NAVAL_YARD: 56, ACADEMY: 28 } as Record<InstallationKind, number> };

/** Moving a unit to another base (S7b, war spec 14): out of action the whole way. Aircraft fly there in hops of `ferry` times their combat radius,
 *  landing at bases of ours on the way; batteries and drones go in transport aircraft. A day to pack, then a day for every hop. */
export const REBASE = { ferry: 2, pack: 1, hop: 1 };

/** How long a new unit takes to stand up, in TURNS (weeks) — brief 3, step 4, our picks to tune with the bots. It was the middle of GDD 9.1's
 *  delivery range for what it is built from: a brigade's tanks (6–18), a
 *  squadron's aircraft (12–36), a ship (24–60), a battery's air defence
 *  systems (6–24). */
export const RAISE_TURNS: Partial<Record<UnitType, number>> = {
  INFANTRY: 2, SUPPORT: 2, DRONE_ISR: 2, DRONE_STRIKE: 2,
  AIRBORNE: 3, MECHANISED: 3, SPECIAL_FORCES: 3, ARTILLERY: 3, SAM_SHORT: 3,
  ARMOURED: 4, HELICOPTER: 4, TRANSPORT: 4, CRUISE: 4, COASTAL: 4,
  SAM_LONG: 5,
  FIGHTER: 6, STRIKE: 6, TANKER: 6, AEW: 6, SIGINT_AIRCRAFT: 6, BALLISTIC: 6, AUXILIARY: 6,
  BOMBER: 8, FRIGATE: 8, RECON_SAT: 8, COMSAT: 8,
  DESTROYER: 10, AMPHIBIOUS: 10, ASAT: 10,
  SUBMARINE: 12,
  CARRIER: 20,
};
/** The same in months, for the screens that still say months (a turn is a week). */
export const RAISE_MONTHS: Partial<Record<UnitType, number>> = Object.fromEntries(Object.entries(RAISE_TURNS).map(([k, v]) => [k, (v! * TURN_DAYS) / 30]));

/** Which installation raises which domain. */
export const RAISED_AT: Record<'land' | 'air' | 'naval' | 'missile' | 'drone' | 'recon', InstallationKind> = {
  land: 'ACADEMY',
  air: 'AIR_BASE',
  missile: 'AIR_BASE',
  naval: 'NAVAL_YARD',
  drone: 'AIR_BASE',
  recon: 'AIR_BASE',
};
