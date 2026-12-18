/**
 * ============================================================================
 *  AETHERION — UNITS  (WAR_MODEL.md; GDD Ch.16, Ch.18)
 * ============================================================================
 *  What a unit IS: a domain, a type, a share of its nation's power in that
 *  domain, a place on the map, and a history. The ORDER OF BATTLE (how many
 *  of each) is derived in sim/orbat from the force model and the data below.
 *
 *  Granularity (owner's decision): brigade · squadron · ship (flotilla for
 *  small craft) · battery · squadron/detachment · asset.
 */

export type Domain = 'land' | 'air' | 'naval' | 'missile' | 'drone' | 'recon';

export type UnitType =
  // land — brigades
  | 'INFANTRY' | 'MECHANISED' | 'ARMOURED' | 'ARTILLERY' | 'AIRBORNE' | 'SPECIAL_FORCES' | 'SUPPORT'
  // air — squadrons
  | 'FIGHTER' | 'STRIKE' | 'BOMBER' | 'AEW' | 'TANKER' | 'HELICOPTER' | 'TRANSPORT'
  // naval — ships
  | 'CARRIER' | 'DESTROYER' | 'FRIGATE' | 'SUBMARINE' | 'AMPHIBIOUS' | 'AUXILIARY'
  // missile — batteries
  | 'SAM_LONG' | 'SAM_SHORT' | 'BALLISTIC' | 'CRUISE' | 'COASTAL'
  // drone — squadrons
  | 'DRONE_ISR' | 'DRONE_STRIKE'
  // recon — assets
  | 'RECON_SAT' | 'SIGINT_AIRCRAFT' | 'RECON_TEAM' | 'COMSAT' | 'ASAT';

export interface UnitTypeDef {
  domain: Domain;
  label: string;
  /** Short NATO-style glyph for the map and lists — text, not art. */
  icon: string;
  /** Share of its domain's power one unit of this type carries, relative to
   *  the others in the same domain (a carrier is worth many frigates). */
  weight: number;
  /** How the generic name is formed: `{n}` is the ordinal ("12th"), `{#}` the
   *  plain number. */
  name: string;
}

export const UNIT_TYPES: Record<UnitType, UnitTypeDef> = {
  INFANTRY: { domain: 'land', label: 'Infantry brigade', icon: '⊠', weight: 1, name: '{n} Infantry Brigade' },
  MECHANISED: { domain: 'land', label: 'Mechanised brigade', icon: '⊠̸', weight: 1.4, name: '{n} Mechanised Brigade' },
  ARMOURED: { domain: 'land', label: 'Armoured brigade', icon: '⬭', weight: 1.8, name: '{n} Armoured Brigade' },
  ARTILLERY: { domain: 'land', label: 'Artillery brigade', icon: '●', weight: 1.2, name: '{n} Artillery Brigade' },
  AIRBORNE: { domain: 'land', label: 'Airborne brigade', icon: '⊠ᵛ', weight: 1.1, name: '{n} Airborne Brigade' },
  SPECIAL_FORCES: { domain: 'land', label: 'Special forces group', icon: 'SF', weight: 0.8, name: '{n} Special Forces Group' },
  SUPPORT: { domain: 'land', label: 'Support brigade', icon: '⊞', weight: 0.6, name: '{n} Support Brigade' },

  FIGHTER: { domain: 'air', label: 'Fighter squadron', icon: '✈F', weight: 1, name: 'No. {#} Fighter Squadron' },
  STRIKE: { domain: 'air', label: 'Strike squadron', icon: '✈A', weight: 1, name: 'No. {#} Strike Squadron' },
  BOMBER: { domain: 'air', label: 'Bomber squadron', icon: '✈B', weight: 2, name: 'No. {#} Bomber Squadron' },
  AEW: { domain: 'air', label: 'Airborne early warning squadron', icon: '✈E', weight: 0.5, name: 'No. {#} AEW Squadron' },
  TANKER: { domain: 'air', label: 'Aerial refuelling squadron', icon: '✈T', weight: 0.3, name: 'No. {#} Tanker Squadron' },
  HELICOPTER: { domain: 'air', label: 'Attack helicopter squadron', icon: '✈H', weight: 0.6, name: 'No. {#} Helicopter Squadron' },
  TRANSPORT: { domain: 'air', label: 'Air transport squadron', icon: '✈C', weight: 0.4, name: 'No. {#} Transport Squadron' },

  CARRIER: { domain: 'naval', label: 'Aircraft carrier', icon: 'CV', weight: 12, name: 'CV-{#}' },
  DESTROYER: { domain: 'naval', label: 'Destroyer', icon: 'DD', weight: 2, name: 'DDG-{#}' },
  FRIGATE: { domain: 'naval', label: 'Frigate', icon: 'FF', weight: 1, name: 'FFG-{#}' },
  SUBMARINE: { domain: 'naval', label: 'Attack submarine', icon: 'SS', weight: 2, name: 'SSK-{#}' },
  AMPHIBIOUS: { domain: 'naval', label: 'Amphibious ship', icon: 'LH', weight: 1.5, name: 'LHD-{#}' },
  AUXILIARY: { domain: 'naval', label: 'Fleet auxiliary', icon: 'AO', weight: 0.4, name: 'AOR-{#}' },

  SAM_LONG: { domain: 'missile', label: 'Long-range SAM battery', icon: '△L', weight: 1, name: '{n} Air Defence Battery' },
  SAM_SHORT: { domain: 'missile', label: 'Short-range SAM battery', icon: '△S', weight: 0.4, name: '{n} Point Defence Battery' },
  BALLISTIC: { domain: 'missile', label: 'Ballistic missile battery', icon: '▲B', weight: 1.5, name: '{n} Missile Battery' },
  CRUISE: { domain: 'missile', label: 'Cruise missile battery', icon: '▲C', weight: 1, name: '{n} Cruise Missile Battery' },
  COASTAL: { domain: 'missile', label: 'Coastal anti-ship battery', icon: '▲S', weight: 0.8, name: '{n} Coastal Battery' },

  DRONE_ISR: { domain: 'drone', label: 'Reconnaissance drone squadron', icon: '◇R', weight: 0.5, name: '{n} ISR Drone Squadron' },
  DRONE_STRIKE: { domain: 'drone', label: 'Strike drone squadron', icon: '◇S', weight: 1, name: '{n} Strike Drone Squadron' },

  RECON_SAT: { domain: 'recon', label: 'Reconnaissance satellite', icon: '◉', weight: 1, name: 'RECON-SAT {#}' },
  SIGINT_AIRCRAFT: { domain: 'recon', label: 'Signals intelligence aircraft', icon: '✈S', weight: 1, name: 'SIGINT Flight {#}' },
  RECON_TEAM: { domain: 'recon', label: 'Special reconnaissance team', icon: 'SR', weight: 1, name: '{n} Reconnaissance Team' },
  COMSAT: { domain: 'recon', label: 'Communications satellite', icon: '◎', weight: 1, name: 'COM-SAT {#}' },
  ASAT: { domain: 'recon', label: 'Anti-satellite platform', icon: '⊗', weight: 1, name: 'ASAT {#}' },
};

export const DOMAIN_ORDER: Domain[] = ['land', 'air', 'naval', 'missile', 'drone', 'recon'];
export const DOMAIN_LABEL: Record<Domain, string> = {
  land: 'Land', air: 'Air', naval: 'Naval', missile: 'Missile', drone: 'Drone', recon: 'Recon',
};

/* -- sizes ------------------------------------------------------------------- */

/** People a raised unit takes out of the workforce (our picks, rounded from real manning: an air squadron with its ground crew about
 *  a thousand, a surface ship's crew about two thousand with its yard share, a missile battery a few hundred). Land units use ORBAT.brigadeSlice.
 *  `workingShare`: the working-age share of a population (world average about 0.62); `pull`: how much of a conscripted worker's output is lost. */
export const MANPOWER = { air: 1_000, naval: 2_000, missile: 500, drone: 300, recon: 300, workingShare: 0.62, pull: 0.9, cap: 0.5 };

export const ORBAT = {
  /** Land personnel per brigade, counting its share of everything that keeps
   *  it in the field — the "brigade slice" (a ~4,000-strong brigade plus
   *  its divisional and corps support). ~10,000 puts the US at ~93 brigades
   *  against its ~31 brigade combat teams plus Marine regiments and fires,
   *  aviation and sustainment brigades, and India at ~102 against its ~38
   *  divisions' brigades. */
  brigadeSlice: 10_000,
  /** Manoeuvre-brigade mix — the US Army's 31 brigade combat teams (15
   *  infantry, 5 Stryker, 11 armoured), with one artillery brigade per four
   *  manoeuvre brigades (a division's fires), one airborne in ten infantry,
   *  and a special forces group per twenty. */
  landMix: { INFANTRY: 0.43, MECHANISED: 0.13, ARMOURED: 0.28, ARTILLERY: 0.12, AIRBORNE: 0.03, SPECIAL_FORCES: 0.01 } as Partial<Record<UnitType, number>>,
  /** Aircraft per squadron (12–24 in service; the middle). */
  squadron: 18,
  /** Of combat aircraft: what flies which role. Bombers only where a bomber
   *  fleet exists (BOMBERS); AEW one squadron per twenty. */
  airMix: { FIGHTER: 0.7, STRIKE: 0.25, AEW: 0.05 } as Partial<Record<UnitType, number>>,
  /** Long-range SAM batteries per combat squadron: the US Army's ~60 Patriot
   *  batteries against ~150 combat squadrons. Short-range: two per long. */
  samPerSquadron: 0.4,
  shortPerLong: 2,
  /** A force too small to make even one unit of a kind still fields one, if
   *  it fields that kind at all. */
  minimum: 1,
  /** At most this share of a nation's brigades stands on the borders it
   *  faces in peacetime — a covering force — and the rest in depth. The same
   *  half the war-time commander sends forward (config/combat COVER). */
  frontierShare: 0.5,
  /** No nation is drawn as more than this many units in one domain — beyond
   *  it a unit simply stands for more (performance, and legibility). */
  cap: 400,
};

/** Real equipment counts for the largest forces — IISS, The Military Balance
 *  2024 and Flight Global's World Air Forces 2024, approximate. Combat-capable
 *  aircraft, principal surface combatants (destroyers, cruisers, frigates),
 *  submarines (attack and patrol), and fleet carriers. Data about the world;
 *  everyone else is derived (sim/orbat). */
export interface Inventory {
  aircraft: number;
  surface: number;
  subs: number;
  carriers: number;
}
export const INVENTORY: Record<string, Inventory> = {
  USA: { aircraft: 2700, surface: 122, subs: 53, carriers: 11 },
  RUS: { aircraft: 1180, surface: 31, subs: 49, carriers: 1 },
  CHN: { aircraft: 2400, surface: 92, subs: 59, carriers: 2 },
  IND: { aircraft: 730, surface: 28, subs: 16, carriers: 2 },
  PAK: { aircraft: 410, surface: 9, subs: 8, carriers: 0 },
  GBR: { aircraft: 140, surface: 18, subs: 6, carriers: 2 },
  FRA: { aircraft: 225, surface: 22, subs: 5, carriers: 1 },
  DEU: { aircraft: 210, surface: 11, subs: 6, carriers: 0 },
  ITA: { aircraft: 190, surface: 18, subs: 8, carriers: 1 },
  ESP: { aircraft: 160, surface: 11, subs: 2, carriers: 1 },
  JPN: { aircraft: 330, surface: 50, subs: 22, carriers: 0 },
  KOR: { aircraft: 410, surface: 25, subs: 19, carriers: 0 },
  PRK: { aircraft: 545, surface: 2, subs: 71, carriers: 0 },
  TUR: { aircraft: 290, surface: 16, subs: 12, carriers: 0 },
  ISR: { aircraft: 340, surface: 7, subs: 5, carriers: 0 },
  EGY: { aircraft: 470, surface: 13, subs: 8, carriers: 0 },
  SAU: { aircraft: 300, surface: 7, subs: 0, carriers: 0 },
  IRN: { aircraft: 270, surface: 7, subs: 19, carriers: 0 },
  TWN: { aircraft: 450, surface: 26, subs: 4, carriers: 0 },
  GRC: { aircraft: 230, surface: 13, subs: 10, carriers: 0 },
  UKR: { aircraft: 120, surface: 1, subs: 0, carriers: 0 },
  POL: { aircraft: 90, surface: 2, subs: 1, carriers: 0 },
  AUS: { aircraft: 110, surface: 9, subs: 6, carriers: 0 },
  BRA: { aircraft: 100, surface: 7, subs: 6, carriers: 0 },
  IDN: { aircraft: 110, surface: 7, subs: 4, carriers: 0 },
  VNM: { aircraft: 75, surface: 11, subs: 6, carriers: 0 },
};

/** Strategic bomber fleets (the reference §2.2: B-2/B-52/B-1; Tu-95/Tu-160/
 *  Tu-22M3; China's H-6). Approximate airframes. */
/** Aerial refuelling aircraft, approximate airframes (IISS 2024; KC-135/46,
 *  Il-78, Y-20U, A330 MRTT, KC-30A, Voyager). Nobody else fields a squadron. */
export const TANKERS: Record<string, number> = { USA: 600, SAU: 20, RUS: 18, CHN: 30, FRA: 17, ISR: 11, GBR: 14, AUS: 7, TUR: 7, IND: 6, SGP: 11, ITA: 6, KOR: 4, JPN: 6 };

export const BOMBERS: Record<string, number> = { USA: 140, RUS: 130, CHN: 200 };

/* -- experience, awards, exercises ---------------------------------------------- */

/** WAR_MODEL.md "Units have histories". Experience is EARNED: computed from
 *  the service record, never set. The ceiling is Dupuy's: the combat
 *  effectiveness gap he measured between veteran and green formations
 *  (Numbers, Predictions and War) tops out around a quarter. */
export const EXPERIENCE = {
  /** Most a fully seasoned unit fights above a green one. */
  maxBonus: 0.25,
  /** Deeds to reach ~63% of full combat experience (1 − 1/e): engagements
   *  fought, won counted twice, a province taken as an engagement, ten
   *  aircraft downed or twenty interceptions as one. */
  combatScale: 10,
  /** Training alone tops out at half of what battle teaches: drills make a
   *  unit sharp, only battle makes it a veteran. */
  trainingCeiling: 0.5,
  /** Exercises to reach ~63% of the training ceiling; a joint one counts
   *  double — working with another army teaches what drilling alone cannot. */
  trainingScale: 6,
  /** Forgetting (slice 12, owner's brief: "units that fought twenty years ago
   *  shouldn't be that powerful now if no exercises"). A unit's experience is
   *  carried by the people in it, and people serve, retire and are replaced:
   *  with no fresh battle it halves every `combatHalfLifeYears` (a career
   *  of ~7 years is the half-life of a battalion's veterans), with no drill
   *  training halves every `trainingHalfLifeYears`. What does not fade is
   *  GLORY: the regiment's tradition, `glory` of the peak, which stays.
   *  Twenty quiet years leave a unit ~31% of what it had earned. */
  fade: { combatHalfLifeYears: 7, trainingHalfLifeYears: 2, glory: 0.2 },
  /** Cohesion — units that have fought or drilled TOGETHER work better. A
   *  per-unit figure 0..1 (never a table of pairs, so it cannot grow with the
   *  campaign): +`perDay` a day in a shared battle, +`jointExercise` for
   *  a joint exercise, fading with a half-life of `halfLifeYears`; worth up
   *  to `bonus` of effectiveness (inside the same Dupuy ceiling). */
  cohesion: { perDay: 0.04, jointExercise: 0.15, halfLifeYears: 3, bonus: 0.08 },
};

export interface ExerciseDef {
  days: number;
  /** Share of the unit's yearly running cost. */
  costShare: number;
}
/** A month out of the line, at a twelfth of the unit's year — what a month
 *  of anything costs it; the exercise IS the month. */
export const EXERCISE: ExerciseDef = { days: 30, costShare: 1 / 12 };

export type AwardId = 'CITATION' | 'AIR_SUPERIORITY' | 'SHIELD' | 'LIBERATION' | 'STEADFAST' | 'ALLIED_SERVICE';

export interface AwardDef {
  label: string;
  /** What the record must show. */
  criteria: string;
  earned: (r: ServiceRecord) => boolean;
}

export interface ServiceRecord {
  /** gameHours formed; 0 = in service when the campaign began. */
  formed: number;
  engagements: number;
  won: number;
  /** Enemy units destroyed. */
  kills: number;
  aircraftDowned: number;
  intercepts: number;
  provincesTaken: number;
  /** Provinces held against an attack. */
  provincesHeld: number;
  exercises: number;
  jointExercises: number;
  /** Strength lost and replaced, in units' worth (dilutes experience). */
  replaced: number;
  /** gameHours of its last fighting and last drill (slice 12): what experience
   *  fades from. Absent on a record that predates them = never faded. */
  lastCombat?: number;
  lastDrill?: number;
}

export const AWARDS: Record<AwardId, AwardDef> = {
  CITATION: { label: 'Distinguished Unit Citation', criteria: '3 engagements won', earned: (r) => r.won >= 3 },
  AIR_SUPERIORITY: { label: 'Air Superiority Streamer', criteria: '10 enemy aircraft downed', earned: (r) => r.aircraftDowned >= 10 },
  SHIELD: { label: 'Shield of the Nation', criteria: '20 missiles or aircraft intercepted', earned: (r) => r.intercepts >= 20 },
  LIBERATION: { label: 'Liberation Honour', criteria: '5 provinces taken', earned: (r) => r.provincesTaken >= 5 },
  STEADFAST: { label: 'Steadfast', criteria: '3 provinces held against attack', earned: (r) => r.provincesHeld >= 3 },
  ALLIED_SERVICE: { label: 'Allied Service Medal', criteria: '2 joint exercises with a partner', earned: (r) => r.jointExercises >= 2 },
};
export const AWARD_ORDER: AwardId[] = ['CITATION', 'AIR_SUPERIORITY', 'SHIELD', 'LIBERATION', 'STEADFAST', 'ALLIED_SERVICE'];

/** What an award is worth: morale, bounded. Each earned award conferred adds
 *  this much; there are six, so a unit decorated for everything fights
 *  0.12 above itself — inside Dupuy's quarter with the experience it took to
 *  earn them, never above it (sim/units caps the sum). */
export const AWARD_MORALE = 0.02;

/* -- movement (WAR_MODEL slice 2, GDD 18.1) ------------------------------------ */

/** Sustained march rate over days, km/day, on a province with no roads to
 *  speak of (infrastructure tier 0). Convoy planning rates with halts, rest
 *  and refuelling: a wheeled formation ~100, a tracked one ~70 (it moves on
 *  its own tracks or waits for transporters). Roads add the infrastructure
 *  slot's own `movePerTier` (config/infrastructure, +10% a tier). Air and
 *  naval units do not march (they rebase). */
export const MARCH_KM_PER_DAY: Partial<Record<UnitType, number>> = {
  INFANTRY: 100,
  MECHANISED: 90,
  ARMOURED: 70,
  ARTILLERY: 80,
  AIRBORNE: 100,
  SPECIAL_FORCES: 100,
  SUPPORT: 100,
};

/* How the ground slows or speeds a march lives in config/terrain (GDD 18.1's
 * speed rows are its anchors, proved by terrainSelfCheck). */
export const TRACKED = new Set<UnitType>(['ARMOURED', 'MECHANISED']);

/** Equal-Earth projected units to km: the projection is equal-area at R = 1,
 *  so one unit is one Earth radius on average. */
export const KM_PER_UNIT = 6371;

/* -- missiles and drones (slice 7a) -------------------------------------------- */

/** Ground-launched conventional missile batteries — brigades and battalions
 *  of theatre ballistic (Iskander, DF-15/16, Prithvi, Fateh, Hwasong-11,
 *  Hyunmoo) and cruise missiles (Iskander-K, CJ-10, BrahMos, Babur, Hoveyzeh).
 *  IISS, The Military Balance 2024, approximate. Data about the world; nobody
 *  else fields them. */
export const MISSILE_FORCES: Record<string, { ballistic: number; cruise: number }> = {
  CHN: { ballistic: 40, cruise: 10 },
  RUS: { ballistic: 12, cruise: 6 },
  IRN: { ballistic: 12, cruise: 4 },
  PRK: { ballistic: 12, cruise: 0 },
  IND: { ballistic: 8, cruise: 6 },
  PAK: { ballistic: 8, cruise: 3 },
  KOR: { ballistic: 4, cruise: 2 },
  USA: { ballistic: 4, cruise: 1 },
  ISR: { ballistic: 3, cruise: 1 },
  TWN: { ballistic: 3, cruise: 2 },
  SAU: { ballistic: 2, cruise: 0 },
  TUR: { ballistic: 2, cruise: 1 },
  UKR: { ballistic: 1, cruise: 1 },
  SYR: { ballistic: 2, cruise: 0 },
  EGY: { ballistic: 1, cruise: 0 },
};

/** States that field armed and reconnaissance drones in numbers (Bayraktar,
 *  MQ-9, Wing Loong, Hermes/Heron, Shahed and Mohajer, Orion) — IISS and
 *  public procurement records, approximate. Each fields drone squadrons at
 *  this share of its combat squadrons, half strike, half reconnaissance — a
 *  modelling choice until per-nation fleets are seeded. */
export const DRONE_OPERATORS = new Set([
  'USA', 'CHN', 'TUR', 'ISR', 'IRN', 'RUS', 'UKR', 'IND', 'PAK', 'ARE', 'SAU', 'AZE', 'MAR', 'EGY', 'GBR', 'FRA', 'ITA', 'POL', 'NGA', 'ETH',
]);
export const DRONE_SHARE = 0.15;
