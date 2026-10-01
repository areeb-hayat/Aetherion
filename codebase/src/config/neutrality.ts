/**
 * ============================================================================
 *  AETHERION — NEUTRAL NATIONS & PEACEMAKERS  (GDD Ch.07)
 * ============================================================================
 *  "Not every nation takes sides." The states that have declared it — by
 *  treaty, by constitution, or before the UN — and the stance each holds.
 *  Data about the world, not a rule: every other state decides war by war.
 *
 *    ARMED       "Maintains strong military; refuses to join any war."
 *    STRICT      "No arms sales, no intelligence sharing, no coalition
 *                 membership."
 *    BENEVOLENT  "Provides humanitarian aid ... Earns 'Protected Status' —
 *                 attacking you is diplomatically catastrophic for the
 *                 attacker." Costa Rica abolished its army in 1948 and
 *                 declared "perpetual, active and unarmed" neutrality in 1983.
 *
 *  What all three share: they never join a war (sim/coalition), and they are
 *  the first a pair of belligerents turns to for a host (sim/peace) — Geneva
 *  and Vienna are where talks happen. ACTIVE MEDIATOR is not a stance here but
 *  a role any neutral takes when it hosts: it stakes its name on the outcome.
 *
 *  ponytail: strict neutrality's transit revenue and armed neutrality's
 *  budget drain are not modelled; nor are the chapter's mediator actions
 *  (confidence-building proposals, draft frameworks) — Ch.28's tracks are
 *  what a mediator's table settles.
 */
import { PEACE } from '@/config/peace';

export type NeutralStance = 'ARMED' | 'STRICT' | 'BENEVOLENT';

export const NEUTRALS: Record<string, NeutralStance> = {
  CHE: 'ARMED', // since 1815, the Congress of Vienna
  AUT: 'ARMED', // the Declaration of Neutrality, 1955 — constitutional
  IRL: 'STRICT', // military neutrality, outside every alliance
  MLT: 'STRICT', // constitutional neutrality, 1987
  TKM: 'STRICT', // permanent neutrality, recognised by the UN in 1995
  CRI: 'BENEVOLENT', // no army since 1948; unarmed neutrality, 1983
};

export const isDeclaredNeutral = (id: string): boolean => id in NEUTRALS;

export const MEDIATION = {
  /** What hosting a peace that is signed earns the host with every capital —
   *  "huge prestige gain". The world prices a collapse it watched at
   *  `PEACE.ceasefire.collapseStanding`; a success it watched is worth the
   *  same, the other way. */
  success: -PEACE.ceasefire.collapseStanding,
  /** "If mediation fails, may absorb blame from both sides": the same price,
   *  charged by the two belligerents only. */
  blame: PEACE.ceasefire.collapseStanding,
};
