/**
 * ============================================================================
 *  AETHERION — COUPS BY NAMED PEOPLE  (pin P-021 C1)
 * ============================================================================
 *  The regime model (store/regimeStore, GDD 21) decides WHEN a barracks is
 *  restless and a plot ripens. This module decides WHO plots, whether they
 *  win, and what becomes of the people:
 *    leader   the most dangerous of the generals and security chiefs: ambition,
 *             standing in the army, how many units he commands, how little
 *             loyalty he has, how hard he is.
 *    outcome  success odds rise with his army popularity and the units under
 *             him, fall with the government's popular standing. Win: he becomes
 *             head of state and the army sits behind him. Lose: he is executed
 *             or exiled, the officer corps is purged.
 *  Deterministic: the roll is a hash of the nation and the day, not a die.
 *  Not modelled (named ceiling): a civil-war split of the map (needs the war
 *  model to take a belligerent that is a set of provinces).
 */
import { COUP } from '@/config/coups';
import type { SlotId } from '@/config/people';
import { coupPressure, loyaltyOf, plotting } from '@/sim/regime';
import { unit } from '@/sim/people';
import { holderOf, usePeopleStore } from '@/store/peopleStore';
import { viewOf, type PersonView } from '@/store/peopleViews';
import { commandOf } from '@/store/command';
import { useUnitStore } from '@/store/unitStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';

export interface Plotter { view: PersonView; slot: SlotId; score: number; why: string[] }

export function plotters(nation: string): Plotter[] {
  const total = Math.max(1, useUnitStore.getState().units.filter((u) => u.nation === nation && u.strength > 0).length);
  return COUP.plotters.map((slot) => {
    const p = holderOf(nation, slot);
    const v = viewOf(p);
    const cmd = slot === 'chief' || slot.startsWith('general') ? commandOf(p.id) : null;
    const share = cmd ? Math.min(1, cmd.count / total) : 0;
    const score = COUP.w.ambition * p.stats.ambition + COUP.w.army * p.popArmy + COUP.w.disloyal * (1 - p.stats.loyalty) + COUP.w.ruthless * p.stats.ruthlessness + COUP.w.command * share
      + (slot === 'chief' ? COUP.chiefBonus : 0);
    const why: string[] = [];
    if (p.stats.ambition > 0.7) why.push('hungry for power');
    if (p.popArmy > 0.65) why.push('popular with the troops');
    if (share > 0.3) why.push(`commands ${Math.round(share * 100)}% of the army`);
    if (p.stats.loyalty < 0.35) why.push('owes the government little');
    if (p.stats.ruthlessness > 0.7) why.push('ruthless');
    return { view: v, slot, score, why };
  }).sort((a, b) => b.score - a.score || a.slot.localeCompare(b.slot));
}

/** Chance the plot succeeds when it ripens, 0..1. */
export function coupOdds(nation: string, leader?: Plotter): number {
  const l = leader ?? plotters(nation)[0];
  const head = holderOf(nation, 'head');
  const back = usePeopleStore.getState().backed[l.view.id];
  const backing = back && useSimStore.getState().gameHours < back.until ? back.pop : 0;
  const odds = backing + COUP.base + COUP.leaderWeight * (l.score - COUP.scoreMid) - COUP.headCharisma * (head.stats.charisma - 0.5) - COUP.headSecurity * (holderOf(nation, 'interior').stats.competence - 0.5);
  return Math.max(COUP.minOdds, Math.min(COUP.maxOdds, odds));
}

/** The ripe plot: does it win? (A hash of the nation and the day, so a replay agrees.) */
export function resolveCoup(nation: string, gameHours: number): { success: boolean; leader: Plotter; odds: number } {
  const leader = plotters(nation)[0];
  const odds = coupOdds(nation, leader);
  return { success: unit(nation, 'coup', Math.floor(gameHours / 24)) < odds, leader, odds };
}

export interface CoupView {
  nation: string;
  /** 0..1 pressure from the regime model; a plot starts at COUP threshold. */
  pressure: number;
  plotting: boolean;
  /** 0..1 how far a live plot has run (null when none, or hidden from us). */
  progress: number | null;
  leader: PersonView | null;
  odds: number;
  plotters: { name: string; role: string; score: number; why: string[] }[];
  /** Plain-words causes, strongest first. */
  drivers: string[];
  /** What would happen. */
  outcomes: string[];
}

export function coupView(nation: string): CoupView {
  const now = useSimStore.getState().gameHours;
  const facts = useRegimeStore.getState().factsFor(nation, now);
  const pressure = coupPressure(facts);
  const loy = loyaltyOf(facts);
  const pl = plotters(nation);
  const drivers: string[] = [];
  if (loy < 50) drivers.push(`The army's loyalty to the government is ${Math.round(loy)} out of 100`);
  if (facts.growth < 0) drivers.push(`The economy is shrinking (${(facts.growth * 100).toFixed(1)}% a year)`);
  if (facts.fiscalCrisis) drivers.push(nation === playerActor() && !useEconomyStore.getState().finance.stopped?.pay ? 'The treasury is below zero' : 'The treasury is empty: officers go unpaid');
  if (facts.atWar && facts.front < 0) drivers.push('The war is being lost');
  if (facts.provincesLost > 0) drivers.push('Ground has been lost at a peace table');
  if (pl[0] && pl[0].why.length) drivers.push(`${pl[0].view.name} (${pl[0].view.role}) is ${pl[0].why.join(', ')}`);
  const odds = coupOdds(nation, pl[0]);
  const visible = useRegimeStore.getState().plotVisible(nation);
  return {
    nation, pressure, plotting: plotting(pressure), progress: visible ? useRegimeStore.getState().plotProgress(nation, now) : null,
    leader: pl[0]?.view ?? null, odds,
    plotters: pl.slice(0, 4).map((x) => ({ name: x.view.name, role: x.view.role, score: x.score, why: x.why })),
    drivers,
    outcomes: [
      `If it succeeds (about ${Math.round(odds * 100)}%): ${pl[0]?.view.name ?? 'the plotter'} takes power, a junta rules, the old head is removed`,
      `If it fails: ${pl[0]?.view.name ?? 'the plotter'} is executed or exiled and the officer corps is purged, which costs the government unrest for years`,
    ],
  };
}

/** The coup has happened: the leader takes the top office. */
export function onCoupWon(nation: string, leader: Plotter, gameHours: number) {
  usePeopleStore.getState().seizePower(nation, leader.slot, gameHours);
}
/** The plot failed: the leader goes. */
export function onCoupFailed(nation: string, leader: Plotter, gameHours: number) {
  usePeopleStore.getState().vacate(nation, leader.slot, 'coupFailed', gameHours);
}
