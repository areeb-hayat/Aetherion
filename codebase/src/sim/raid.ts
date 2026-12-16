/**
 * ============================================================================
 *  AETHERION — RAIDS AND FIRE MISSIONS  (WAR_MODEL slice 12c; pure)
 * ============================================================================
 *  A raid does not take ground: it hits what an army lives on — its depots, its
 *  guns, its air defence — and goes home. Whether it pays is arithmetic the
 *  panel can show: the blow against the guard, helped by ground that hides it
 *  and by being unseen, hurt by fortifications and a garrison that is awake.
 */
import { RAID, RAID_TYPES, FIRE } from '@/config/hardWar';
import { ROLES } from '@/config/combat';
import { DEV_SLOTS } from '@/config/infrastructure';
import type { UnitType } from '@/config/units';

export interface Body {
  id: string;
  type: UnitType;
  power: number;
}

export interface RaidResult {
  /** 0..1: how much of the contest the raid wins. */
  ratio: number;
  /** Share of strength each raider loses. */
  raiderLoss: number;
  /** Share of the district's soft units (guns, batteries, depots) destroyed. */
  softLoss: number;
  /** Days the district's supply is disrupted. */
  disruptDays: number;
}

export function resolveRaid(raiders: readonly Body[], garrison: readonly Body[], concealment: number, unseen: boolean, fortTier: number): RaidResult {
  const blow = raiders.reduce((n, r) => {
    const d = RAID_TYPES[r.type];
    if (!d) return n;
    return n + r.power * d.strike * (1 + d.stealth * Math.max(0, concealment) * (unseen ? 1 : 0.25));
  }, 0);
  const fort = 1 + (DEV_SLOTS.fortification.effect.defensePerTier ?? 0) * fortTier;
  const guard = garrison.reduce((n, g) => n + g.power * (ROLES[g.type]?.defence ?? 0.5), 0) * fort;
  const ratio = garrison.length === 0 ? RAID.emptyRatio : blow / Math.max(1e-9, blow + guard);
  return {
    ratio,
    raiderLoss: Math.min(RAID.maxLoss, RAID.floorLoss + (RAID.maxLoss - RAID.floorLoss) * Math.pow(1 - ratio, 1.5)),
    softLoss: RAID.softMax * ratio,
    disruptDays: RAID.disruptDays * ratio,
  };
}

/** Share of strength shelled units lose in a day from `firePower` of guns
 *  against `enemyPower` of targets, softened by how dug in they are (0..1). */
export const shellingLoss = (firePower: number, enemyPower: number, dug: number): number =>
  enemyPower > 0 ? Math.min(FIRE.maxLoss, (FIRE.lossPerPower * firePower) / enemyPower) * (1 - Math.min(0.8, dug)) : 0;

/** What counter-battery takes off a battery that has been located. */
export const counterBatteryLoss = (theirFire: number, ownPower: number): number =>
  ownPower > 0 ? Math.min(FIRE.maxLoss, (FIRE.counterBattery * theirFire) / ownPower) : 0;

export function raidSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => {
    if (!c) throw new Error(`raid self-check failed: ${w}`);
  };
  const sf: Body = { id: 's', type: 'SPECIAL_FORCES', power: 1 };
  const guard: Body[] = [{ id: 'g', type: 'INFANTRY', power: 1 }];
  const hidden = resolveRaid([sf], guard, 0.8, true, 0);
  const open = resolveRaid([sf], guard, 0, false, 0);
  ok(hidden.ratio > open.ratio && hidden.raiderLoss < open.raiderLoss, 'hidden ground and surprise make a raid pay');
  ok(resolveRaid([sf], guard, 0.8, true, 5).ratio < hidden.ratio, 'fortifications blunt it');
  const empty = resolveRaid([sf], [], 0, false, 0);
  ok(empty.raiderLoss < 0.05 && empty.disruptDays > 15, 'an unguarded depot is the easiest target there is');
  const hopeless = resolveRaid([sf], Array.from({ length: 8 }, (_, i) => ({ id: `g${i}`, type: 'INFANTRY' as const, power: 1 })), 0, false, 3);
  ok(hopeless.raiderLoss > 0.4, 'and a raid into a strong garrison in the open is destroyed');
  ok(shellingLoss(1, 1, 0.5) < shellingLoss(1, 1, 0), 'dug-in troops are shelled less');
  return true;
}
