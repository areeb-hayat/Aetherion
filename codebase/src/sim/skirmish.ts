/**
 * ============================================================================
 *  AETHERION — FIGHTING IT OUT  (WAR_MODEL slice 12; pure)
 * ============================================================================
 *  One district's battle played forward day by day with the same rules the
 *  campaign uses (sim/combat, sim/hold): dig-in, fatigue, postures, combined
 *  arms, obstacles. It is the FORECAST the panel shows before the player
 *  commits ("this assault loses ~3 brigades and takes ~11 days"), the proof
 *  harness for "preparation beats numbers", and the source of a battle's
 *  strength-over-time chart. It never touches a store.
 */
import { COMBAT, ROLES, type TerrainClass } from '@/config/combat';
import { POSTURES, ELASTIC_OUTMATCH, ARM_OF, MINES, type Posture } from '@/config/hardWar';
import type { UnitType } from '@/config/units';
import { dayOfBattle, NO_GROUND, type Fighter, type Ground } from '@/sim/combat';
import { synergy, airBonus, digIn, tiredness, restedOrWorn, type Mix } from '@/sim/hold';

/** A side's mix of arms: shares of what it has on and beside the field. Shared
 *  with the campaign (store/landWar) so the forecast and the war cannot drift. */
export function mixOf(line: readonly Fighter[], guns: readonly Fighter[], air: number, shield: boolean): Mix {
  const mix: Mix = { screen: 0, punch: 0, fires: 0, air, shield: shield ? 1 : 0 };
  let total = 0;
  for (const f of [...line, ...guns]) {
    total += f.power;
    const arm = ARM_OF[f.type];
    if (arm) mix[arm] += f.power;
  }
  if (total > 0) for (const a of ['screen', 'punch', 'fires'] as const) mix[a] /= total;
  return mix;
}

export interface Force {
  id: string;
  type: UnitType;
  model?: string;
  /** Worth at full strength. */
  power: number;
  posture?: Posture;
  /** Days already dug in (defenders). */
  stood?: number;
}

export interface Scenario {
  attackers: readonly Force[];
  defenders: readonly Force[];
  terrain: TerrainClass;
  fortTier?: number;
  mines?: number;
  ground?: Ground;
  /** The ground's score for holding a work, −1..+1. */
  building?: number;
  /** Air patrol strength over the field, and an air-defence belt, per side. */
  attackerAir?: number;
  defenderAir?: number;
  attackerShield?: boolean;
  defenderShield?: boolean;
  /** Fire from artillery next door. */
  attackerGuns?: readonly Force[];
  defenderGuns?: readonly Force[];
  maxDays?: number;
}

export interface Outcome {
  /** Days fought; the day the first side was gone or broken off. */
  days: number;
  winner: 'attacker' | 'defender' | 'stalemate';
  attackerLeft: number;
  defenderLeft: number;
  /** Of each side's starting strength (in brigades' worth), per day. */
  curve: { attacker: number; defender: number }[];
}

export function fightOut(sc: Scenario): Outcome {
  const state = new Map<string, { f: Force; strength: number; fatigue: number; stood: number; gone: boolean; side: 'a' | 'd' }>();
  for (const f of sc.attackers) state.set(f.id, { f, strength: 1, fatigue: 0, stood: 0, gone: false, side: 'a' });
  for (const f of sc.defenders) state.set(f.id, { f, strength: 1, fatigue: 0, stood: f.stood ?? 0, gone: false, side: 'd' });
  const start = { a: sc.attackers.reduce((n, f) => n + f.power, 0), d: sc.defenders.reduce((n, f) => n + f.power, 0) };
  const live = (side: 'a' | 'd') => [...state.values()].filter((s) => s.side === side && !s.gone && s.strength > 0);
  const fighterOf = (s: ReturnType<typeof live>[number], defending: boolean): Fighter => ({
    id: s.f.id,
    type: s.f.type,
    model: s.f.model,
    power: s.f.power * s.strength,
    edge: tiredness(s.fatigue) * (defending ? 1 + digIn(s.stood, s.f.posture, sc.building ?? 0) : 1),
    posture: s.f.posture,
  });
  const gunsOf = (g: readonly Force[] | undefined): Fighter[] => (g ?? []).map((f) => ({ id: f.id, type: f.type, power: f.power }));
  // What a side still has — including units that broke off the fight intact.
  const left = (side: 'a' | 'd') => [...state.values()].filter((s) => s.side === side).reduce((n, s) => n + s.f.power * s.strength, 0);
  let mines = sc.mines ?? 0;
  const curve: Outcome['curve'] = [];
  const max = sc.maxDays ?? 365;
  let day = 0;
  for (; day < max; day++) {
    const A = live('a');
    const D = live('d');
    if (!A.length || !D.length) break;
    const attF = A.map((s) => fighterOf(s, false));
    const defF = D.map((s) => fighterOf(s, true));
    const attG = gunsOf(sc.attackerGuns);
    const defG = gunsOf(sc.defenderGuns);
    const airA = sc.attackerAir ?? 0;
    const airD = sc.defenderAir ?? 0;
    const sky = airA + airD;
    const res = dayOfBattle(attF, defF, sc.terrain, sc.fortTier ?? 0, attG, defG, 1, 1, sc.ground ?? NO_GROUND, {
      attackerFire: synergy(mixOf(attF, attG, sky > 0 ? airA / sky : 0, !!sc.attackerShield), 'attacker') * (1 + airBonus(airA, airD, !!sc.defenderShield)),
      defenderFire: synergy(mixOf(defF, defG, sky > 0 ? airD / sky : 0, !!sc.defenderShield), 'defender') * (1 + airBonus(airD, airA, !!sc.attackerShield)),
      mines,
    });
    const outmatched = res.attackerFire >= res.defenderFire * ELASTIC_OUTMATCH;
    const engaged = new Set([...res.engagedAttackers, ...res.engagedDefenders]);
    for (const s of state.values()) {
      if (s.gone) continue;
      const l = res.lossBy.get(s.f.id);
      if (l !== undefined) s.strength = Math.max(0, s.strength * (1 - l));
      const p = POSTURES[s.f.posture ?? 'HOLD'];
      // Broken or (elastic) outmatched: the unit breaks off the fight.
      if (s.strength <= p.withdrawAt || (outmatched && s.side === 'd' && s.f.posture === 'ELASTIC' && engaged.has(s.f.id))) s.gone = true;
      if (s.side === 'a') {
        s.stood = 0;
        s.fatigue = restedOrWorn(s.fatigue, engaged.has(s.f.id) ? 'attack' : 'rest', s.f.posture);
      } else {
        s.stood += 1;
        s.fatigue = restedOrWorn(s.fatigue, engaged.has(s.f.id) ? 'defend' : 'rest', s.f.posture);
      }
    }
    mines = Math.max(0, mines - MINES.clearPerDay);
    curve.push({ attacker: start.a > 0 ? left('a') / start.a : 0, defender: start.d > 0 ? left('d') / start.d : 0 });
  }
  const A = live('a');
  const D = live('d');
  const attackerLeft = start.a > 0 ? left('a') / start.a : 0;
  const defenderLeft = start.d > 0 ? left('d') / start.d : 0;
  const winner: Outcome['winner'] = !D.length && A.length ? 'attacker' : !A.length ? 'defender' : 'stalemate';
  return { days: day, winner, attackerLeft, defenderLeft, curve };
}

/* -- self-check ------------------------------------------------------------------------- */

export function skirmishSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => {
    if (!c) throw new Error(`skirmish self-check failed: ${w}`);
  };
  const f = (id: string, type: UnitType, power = 1, extra: Partial<Force> = {}): Force => ({ id, type, power, ...extra });
  const wave = (n: number, type: UnitType, tag = 'a') => Array.from({ length: n }, (_, i) => f(`${tag}${i}`, type));
  // Numbers still count: three times the force, no preparation, open ground.
  const open = fightOut({ attackers: wave(9, 'MECHANISED'), defenders: wave(3, 'MECHANISED', 'd'), terrain: 'OPEN' });
  ok(open.winner === 'attacker', 'with no preparation, three times the force wins in the open');
  ok(ROLES.INFANTRY !== undefined && COMBAT.dailyLoss > 0, 'roles exist');
  return true;
}
