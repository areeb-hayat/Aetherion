/**
 * ============================================================================
 *  AETHERION — THE HOLD  (WAR_MODEL slice 12a; pure)
 * ============================================================================
 *  How long a district takes to take, how dug-in a unit is, how tired, and how
 *  well a force's arms work together. Everything is a function of its inputs:
 *  no dice, no module state, so a replayed campaign marches the same way and
 *  the panel can forecast what it is about to ask the player to risk.
 */
import { HOLD, DIG, FATIGUE, ARMS, ARM_ORDER, POSTURES, MINES, AIR_COVER, type Arm, type Posture } from '@/config/hardWar';

/* -- the clock on a district ------------------------------------------------------------- */

export interface HoldInput {
  areaKm2: number;
  /** People per km². */
  density: number;
  /** The density at which a district counts as urban (config/combat). */
  urbanLine: number;
  fortTier: number;
  /** The ground's defence score (1 = open ground). */
  groundDefence: number;
  mines: number;
  capital: boolean;
  /** Province unrest, 0..100. */
  unrest: number;
  /** Infrastructure tier of the district, 0..5. */
  roadTier: number;
  /** Brigades of the taker standing in it. */
  garrison: number;
  /** The taker is the district's own owner (or its co-belligerent). */
  liberation: boolean;
  /** The district's people, and its nation's development 0..1 (P-016). */
  population?: number;
  development?: number;
  /** Brigade-equivalents of local force (militia, police) standing, 0 if none. */
  local?: number;
  /** Navigable river reaches the district lies on (queue F). */
  river?: number;
  /** Its urban centre's resistance (sim/centre centreResistance; P-050). */
  centre?: number;
}

/** What the people, the works and the ground add to a district's resistance. */
export function resistanceOf(i: HoldInput): { total: number; parts: { urban: number; works: number; ground: number; mines: number; capital: number; unrest: number; city: number; local: number; river: number; centre: number } } {
  const dens = Math.sqrt(Math.min(1, Math.max(0, i.density / i.urbanLine)));
  const urban = HOLD.urban * dens * (1 + HOLD.devUrban * Math.max(0, Math.min(1, i.development ?? 0)));
  const city = HOLD.city * dens * dens * Math.min(1, Math.max(0, (i.population ?? 0) / HOLD.bigCityPop));
  const local = HOLD.local * Math.sqrt(Math.max(0, i.local ?? 0));
  const river = HOLD.river * Math.max(0, i.river ?? 0);
  const centre = Math.max(0, i.centre ?? 0);
  const works = HOLD.fort * i.fortTier;
  const ground = HOLD.ground * Math.max(0, i.groundDefence - 1);
  const mines = HOLD.mines * i.mines;
  const capital = i.capital ? HOLD.capital : 0;
  const unrest = HOLD.unrest * Math.max(0, Math.min(100, i.unrest));
  const size = Math.pow(Math.max(0.05, i.areaKm2 / HOLD.refAreaKm2), HOLD.sizeExp);
  const total = (1 + urban + works + ground + mines + capital + unrest + city + local + river + centre) * size;
  return { total, parts: { urban, works, ground, mines, capital, unrest, city, local, river, centre } };
}

/** Days for `garrison` brigades to take the district, uncontested. */
export function captureDays(i: HoldInput): number {
  const r = resistanceOf(i).total;
  const crew = Math.pow(Math.max(1, i.garrison), HOLD.garrisonExp);
  const roads = 1 - HOLD.roadRelief * Math.max(0, Math.min(5, i.roadTier));
  let d = (HOLD.baseDays * r * roads) / crew;
  if (i.liberation) d *= HOLD.liberationEase;
  return Math.max(HOLD.minDays, Math.min(HOLD.maxDays, d));
}

export interface Grip {
  /** Who is taking it. */
  by: string;
  /** 0..1: at 1 the district changes hands. What is missing of the town's health (store/townHealth). */
  p: number;
  at?: number;
}

/** One day of the clock. `taking`: the taker's brigades stand in it with no
 *  defender; `holderBack`: the rightful holder's brigades are in it too (or
 *  just came back). Returns the new grip, or null when it has run out. */
export function stepGrip(prev: Grip | undefined, by: string, taking: boolean, holderBack: boolean, days: number, /** Fire fell on it lately: nobody mends it. */ hot = false): { grip: Grip | null; fell: boolean } {
  if (taking && !holderBack) {
    // what another has broken of the town is broken for this one too
    const p = (prev?.p ?? 0) + 1 / Math.max(HOLD.minDays, days);
    return p >= 1 - 1e-9 ? { grip: null, fell: true } : { grip: { by, p }, fell: false };
  }
  if (!prev) return { grip: null, fell: false };
  if (hot) return { grip: prev, fell: false };
  const p = prev.p - HOLD.fadePerDay * (holderBack ? HOLD.contestedUnwind : 1);
  return p <= 0 ? { grip: null, fell: false } : { grip: { by: prev.by, p }, fell: false };
}

/* -- dig-in and fatigue ------------------------------------------------------------------- */

/** 0..DIG.max. `building`: the ground's score for holding a work (-1..+1). */
export function digIn(stood: number, posture: Posture | undefined, building: number): number {
  const rate = (POSTURES[posture ?? 'HOLD'].digRate) * Math.max(0.2, 1 + DIG.groundReach * building);
  const d = Math.min(DIG.capDays, Math.max(0, stood)) * rate;
  return DIG.max * (1 - Math.exp(-d / DIG.tauDays));
}

/** Days a unit has stood in place, as of `now` (capped at what digging can use). */
export const stoodDays = (u: { stoodSince?: number; record: { formed: number } }, now: number): number =>
  Math.max(0, Math.min(DIG.capDays, (now - (u.stoodSince ?? u.record.formed)) / 24));

/** A unit's fatigue now: what it was, less the rest since. */
export const fatigueNow = (u: { fatigue?: number; fatigueAt?: number }, now: number): number =>
  u.fatigue ? Math.max(0, u.fatigue - (FATIGUE.rest * (now - (u.fatigueAt ?? now))) / 24) : 0;

/** The fields to spread onto a unit that has just fought (`delta` more tired). */
export const wearOn = (u: { fatigue?: number; fatigueAt?: number }, delta: number, now: number): { fatigue: number; fatigueAt: number } => ({
  fatigue: Math.max(0, Math.min(1, fatigueNow(u, now) + delta)),
  fatigueAt: now,
});

/** Fire multiplier from fatigue 0..1. */
export const tiredness = (fatigue: number | undefined): number => 1 - FATIGUE.fireLoss * Math.max(0, Math.min(1, fatigue ?? 0));

/** Tomorrow's fatigue. */
export function restedOrWorn(f: number | undefined, role: 'attack' | 'defend' | 'rest', posture: Posture | undefined): number {
  const cur = f ?? 0;
  const p = POSTURES[posture ?? 'HOLD'];
  const next = role === 'rest' ? cur - FATIGUE.rest : cur + (role === 'attack' ? FATIGUE.attack : FATIGUE.defend) * p.fatigue;
  return Math.max(0, Math.min(1, next));
}

/* -- combined arms --------------------------------------------------------------------------- */

/** A side's mix, as shares of its line power (0..1 each) plus the two arms
 *  that are about the sky. */
export type Mix = Record<Arm, number>;

export function coverage(mix: Mix, role: 'attacker' | 'defender'): { value: number; missing: Arm[] } {
  const spec = ARMS[role];
  let sum = 0;
  let total = 0;
  const missing: { arm: Arm; gap: number }[] = [];
  for (const a of ARM_ORDER) {
    const s = spec[a];
    const have = Math.max(0, Math.min(1, mix[a] / s.need));
    sum += s.weight * have;
    total += s.weight;
    if (have < 0.5) missing.push({ arm: a, gap: s.weight * (1 - have) });
  }
  missing.sort((x, y) => y.gap - x.gap || (x.arm < y.arm ? -1 : 1));
  return { value: total > 0 ? sum / total : 0, missing: missing.map((m) => m.arm) };
}

/** The fire multiplier for a mix. */
export const synergy = (mix: Mix, role: 'attacker' | 'defender'): number => ARMS.min + (ARMS.max - ARMS.min) * coverage(mix, role).value;

/** Plain words for what a side lacks, strongest gap first. */
export function lacking(mix: Mix, role: 'attacker' | 'defender'): string[] {
  return coverage(mix, role).missing.map((a) => ARMS[role][a].label);
}

/* -- the sky over it ------------------------------------------------------------------------------ */

/** The bonus a side has from air superiority (−1..+1 balance of the two
 *  sides' patrol strength) and the enemy's SAM denial. */
export function airBonus(own: number, enemy: number, enemySam: boolean): number {
  const t = own + enemy;
  if (t <= 0) return 0;
  const sup = Math.max(0, (own - enemy) / t);
  return AIR_COVER.max * sup * (enemySam ? 1 - AIR_COVER.samDenial : 1);
}

/** What laying the next tier of obstacles in a district costs. */
export const workCost = (areaKm2: number, tier: number): number => MINES.baseCost * Math.pow(1.6, tier) * Math.pow(Math.max(0.2, areaKm2 / HOLD.refAreaKm2), 0.5);

/* -- self-check -------------------------------------------------------------------------------------- */

export function holdSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => {
    if (!c) throw new Error(`hold self-check failed: ${w}`);
  };
  const base: HoldInput = { areaKm2: HOLD.refAreaKm2, density: 20, urbanLine: 1500, fortTier: 0, groundDefence: 1, mines: 0, capital: false, unrest: 0, roadTier: 0, garrison: 1, liberation: false };
  const empty = captureDays(base);
  ok(empty >= HOLD.minDays && empty <= HOLD.baseDays * 1.5, `an ordinary district takes a few days (${empty.toFixed(1)})`);
  const city = captureDays({ ...base, density: 3000 });
  const fort = captureDays({ ...base, fortTier: 4 });
  const hill = captureDays({ ...base, groundDefence: 1.8 });
  const mined = captureDays({ ...base, mines: 3 });
  const cap = captureDays({ ...base, capital: true, density: 3000 });
  ok(city > empty * 2 && fort > empty * 2 && hill > empty * 1.5 && mined > empty, 'a city, a fortress, a mountain and a minefield each take longer');
  ok(cap > city * 1.5 && cap <= HOLD.maxDays, `a capital is a siege (${cap.toFixed(0)} days)`);
  ok(captureDays({ ...base, garrison: 9 }) < empty && captureDays({ ...base, roadTier: 5 }) < empty, 'more brigades and better roads take it faster');
  ok(captureDays({ ...base, liberation: true }) < empty, 'and retaking your own ground is quicker');
  // The clock.
  let g: Grip | undefined;
  let day = 0;
  for (; day < 100; day++) {
    const r = stepGrip(g, 'A', true, false, 4);
    if (r.fell) break;
    g = r.grip ?? undefined;
  }
  ok(day === 3, `a four-day district falls on the fourth day of holding it (${day + 1})`);
  const half = stepGrip({ by: 'A', p: 0.5 }, 'A', false, false, 4).grip!;
  const back = stepGrip({ by: 'A', p: 0.5 }, 'A', false, true, 4).grip!;
  ok(half.p < 0.5 && back.p < half.p, 'the clock runs back when the taker leaves, faster when the holder returns');
  ok(stepGrip({ by: 'A', p: 0.05 }, 'A', false, true, 4).grip === null, 'and runs out');
  // Dig-in.
  ok(digIn(0, 'HOLD', 0) === 0 && digIn(10, 'HOLD', 0) > 0 && digIn(60, 'HOLD', 0) <= DIG.max, 'dig-in grows with days stood and is capped');
  ok(digIn(5, 'ENTRENCH', 0) > digIn(5, 'HOLD', 0) && digIn(5, 'HOLD', 1) > digIn(5, 'HOLD', -1), 'digging in is faster when ordered and on ground that holds a work');
  ok(tiredness(1) < tiredness(0) && tiredness(0) === 1, 'tired troops fire less');
  ok(restedOrWorn(0.5, 'rest', 'HOLD') < 0.5 && restedOrWorn(0.5, 'attack', 'HOLD') > 0.5 && restedOrWorn(0, 'attack', 'ASSAULT') > restedOrWorn(0, 'attack', 'HOLD'), 'rest restores, attacking tires, an assault tires twice as much');
  // Arms.
  const mono: Mix = { screen: 0, punch: 1, fires: 0, air: 0, shield: 0 };
  const full: Mix = { screen: 0.3, punch: 0.35, fires: 0.15, air: 1, shield: 1 };
  ok(synergy(mono, 'attacker') < 1 && synergy(full, 'attacker') >= ARMS.max - 1e-9, 'an all-armour column is clumsy; a full set of arms fires at the ceiling');
  ok(lacking(mono, 'attacker')[0] !== undefined && lacking(full, 'attacker').length === 0, 'and the gaps are named in plain words');
  ok(airBonus(3, 1, false) > airBonus(3, 1, true) && airBonus(1, 3, false) === 0, 'air superiority helps, an enemy SAM belt halves it, inferiority gives nothing');
  ok(workCost(HOLD.refAreaKm2, 1) > workCost(HOLD.refAreaKm2, 0), 'each tier of obstacles costs more than the last');
  return true;
}
