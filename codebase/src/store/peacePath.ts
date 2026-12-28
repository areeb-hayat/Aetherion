/** The way out of an old hatred (docs/SPEC_CLEAR_PLAY.md 9b): five steps, each needs the one before, and what it lifts stays lifted. Others walk it with each other by the same rules. */
import { bindsToFight } from '@/config/diplomacy';
import { PATH, PATH_RULES as R } from '@/config/quarrel';
import { money as cash } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { spendTreasury } from '@/engine/engineSingleton';
import { dirKey, oldHatred, pairKey, rivalPairs } from '@/sim/diplomacy';
import { addOpinionTerm, fearOf } from '@/sim/fearChannel';
import { effectiveForeignPolicyNation, isSovereign } from '@/sim/sovereignty';
import { getNationStat } from '@/features/menu/nationStats';
import { gainPrestige, PRESTIGE } from '@/store/prestige';
import { aiPay, aiReceive } from '@/store/aiTreasury';
import { temperOf } from '@/store/aiTemper';
import { goodwill, trustMoved } from '@/store/bonds';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { canPay, lacksInfluence, payInfluence } from '@/store/influence';
import { liftedOf, pathOf, setPath, useQuarrels, type Path } from '@/store/quarrelState';
import { ease, stepOf } from '@/store/quarrel';
import { useSimStore } from '@/store/simStore';
import { setTrade } from '@/store/tradeState';
import { tradedFor, tradeWarmth } from '@/store/tradeBond';
import { useWorldStore } from '@/store/worldStore';

const D = () => useDiplomacyStore.getState(), hours = () => useSimStore.getState().gameHours, me = () => playerActor() ?? '';
const TURN_H = 168, nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
const free = (n: string) => isSovereign(n) && effectiveForeignPolicyNation(n) === n;
/** Two countries that history set against each other: only they need the path. */
export const oldEnemies = (a: string, b: string): boolean => a !== b && -oldHatred(a, b) >= R.least;
export const stageOf = (a: string, b: string): number => pathOf(a, b)?.stage ?? 0;
addOpinionTerm((a, b) => { if (!Object.keys(useQuarrels.getState().paths).length) return 0; const l = liftedOf(a, b); return l > 0 ? (-oldHatred(a, b) * l) / 100 : 0; }, 'What we have put behind us');

export interface Settle { kind: 'line' | 'money' | 'land'; sum?: number; pid?: number }
/** A leader who never will, and why. */
export function never(n: string): boolean { const t = temperOf(n); return t.bold >= R.never.bold && t.warm <= R.never.warm; }
/** How willing `n` is to take the next step with `them`. */
export function willing(n: string, them: string, how?: Settle): number {
  const W = R.will, t = temperOf(n);
  return W.warm * (t.warm - 0.5) + W.bold * (t.bold - 0.5) + W.regard * D().opinionOf(n, them) + W.trust * trustMoved(n, them) + W.goodwill * goodwill(n, them) + W.trade * tradeWarmth(n, them) + W.fear * fearOf(n, them)
    + (how?.kind === 'line' ? R.line : how?.kind === 'land' ? R.land : how?.kind === 'money' ? Math.min(R.money.most, R.money.most * Math.sqrt((how.sum ?? 0) / Math.max(1, R.money.share * (getNationStat(n)?.gdp ?? 1)))) + R.line : 0);
}
/** What they would settle for in money: the least that is enough, or null if no sum is. */
export function settlePrice(n: string, them: string): number | null {
  const gap = PATH[3].need - willing(n, them) - R.line; if (gap <= 0) return 0; if (gap > R.money.most) return null;
  return Math.ceil(((gap / R.money.most) ** 2 * R.money.share * (getNationStat(n)?.gdp ?? 0)) / 1e6) * 1e6;
}
/** Why the next step cannot be taken now, or null. `next` counts from 1. */
export function pathBlock(a: string, b: string, next = stageOf(a, b) + 1): string | null {
  const p = pathOf(a, b), s = stepOf(a, b), row = PATH[next - 1], turn = Math.floor(hours() / TURN_H);
  if (!row) return 'The path is walked to its end';
  if (s === 4) return 'Not while we are at war'; if (s === 3) return 'Not in a Crisis: calm the quarrel first';
  const kept = p ? (hours() - p.since) / TURN_H : 0;
  if (row.after && next < 5 && kept < row.after - 1e-9) return `The step before must be kept another ${turnsText(Math.ceil(row.after - kept))}`;
  if (next === 4 && tradedFor(a, b) < R.trade) return `We must have traded for a year: another ${turnsText(R.trade - tradedFor(a, b))}`;
  if (next === 5) { const quiet = Math.floor((hours() - Math.max(p?.since ?? 0, p?.quiet ?? 0)) / TURN_H); if (quiet < row.after) return `A year of quiet: another ${turnsText(row.after - quiet)}`; }
  if ((D().cooldowns[`path:${pairKey(a, b)}`] ?? -1) > turn) return `Asked not long ago: again in ${turnsText(D().cooldowns[`path:${pairKey(a, b)}`] - turn)}`;
  return null;
}
export interface Verdict { yes: boolean; never: boolean; score: number; need: number }
export function verdict(n: string, them: string, how?: Settle): Verdict {
  const next = stageOf(n, them) + 1, need = PATH[next - 1]?.need ?? 99, score = willing(n, them, how), no = never(n);
  return { yes: !no && score >= need, never: no, score, need };
}

/** The step itself, once both are willing. */
function take(a: string, b: string, how?: Settle): void {
  const next = stageOf(a, b) + 1, was: Path = pathOf(a, b) ?? { stage: 0, since: 0, lifts: [0, 0, 0, 0, 0], quiet: -1e9 }, lifts = [...was.lifts]; lifts[next - 1] = PATH[next - 1].lifts;
  const s = D(), has = s.pairMods(a, b).treaties, us = me();
  if (next === 2 && !has.includes('NAP') && !bindsToFight(has)) s.aiAct(a, b, 'non_aggression');
  if (next === 3) {
    for (const [x, y] of [[a, b], [b, a]] as const) {
      for (const [k, act] of [['EMBARGO', 'lift_embargo'], ['SANCTIONS', 'lift_sanctions']] as const) if ((D().sanctions[dirKey(x, y)] ?? []).includes(k)) D().aiAct(x, y, act);
      setTrade((t) => { const drop = <V,>(r: Record<string, V>) => { const o = { ...r }; delete o[dirKey(x, y)]; return o; }; return { borders: drop(t.borders), skies: drop(t.skies), controls: drop(t.controls) }; });
    }
    if (!D().pairMods(a, b).treaties.includes('TRADE')) D().aiAct(a, b, 'trade_agreement');
  }
  if (next === 4) {
    if (how?.kind === 'money' && how.sum) { if (a === us) spendTreasury(how.sum, 'peace'); else aiPay(a, how.sum); if (b === us) spendTreasury(-how.sum, 'peace'); else aiReceive(b, how.sum); }
    if (how?.kind === 'land' && how.pid !== undefined) given.land(a, b, [how.pid]);
    for (const [x, y] of [[a, b], [b, a]] as const) D().dropCasusBelli(x, y);
  }
  setPath(a, b, { ...was, stage: next, since: hours(), lifts });
  if (stepOf(a, b) > 0) ease(a, b, true);
  if (a === us || b === us) gainPrestige(PRESTIGE.gain.treaty, `made peace with ${nm(a === us ? b : a)}, step by step`);
  given.news(a, b, next);
}
/** Set by store/statecraft when it loads: land changing hands by treaty, and the news. */
export const given: { land: (from: string, to: string, pids: number[]) => void; news: (a: string, b: string, step: number) => void; ask: (from: string, to: string, step: number) => void } = { land: () => {}, news: () => {}, ask: () => {} };
const rest = (a: string, b: string, turns: number): void => useDiplomacyStore.setState((s) => ({ cooldowns: { ...s.cooldowns, [`path:${pairKey(a, b)}`]: Math.floor(hours() / TURN_H) + turns } }));

/** We propose the next step. They answer at once. */
export function propose(them: string, how?: Settle): { ok: boolean; says: string } {
  const us = me(), next = stageOf(us, them) + 1, row = PATH[next - 1], block = pathBlock(us, them), poor = row ? lacksInfluence(us, row.price) : null;
  if (block ?? poor) return { ok: false, says: (block ?? poor)! };
  if (next === 4 && how?.kind === 'money' && useSimStore.getState().treasury < (how.sum ?? 0)) return { ok: false, says: `We do not have ${cash(how.sum ?? 0)}` };
  payInfluence(us, row.price, { why: `${row.label}: ${nm(them)}`, at: hours() });
  const v = verdict(them, us, how);
  if (!v.yes) { rest(us, them, 6); return { ok: false, says: v.never ? 'This government never will' : 'Not yet. They must like and trust us more' }; }
  take(us, them, how);
  return { ok: true, says: `${row.label}: done. ${row.does}` };
}
/** We say yes to a step they proposed. */
export function agree(from: string): void { const us = me(); if (!pathBlock(from, us)) take(from, us, stageOf(from, us) === 3 ? { kind: 'line' } : undefined); }

/** A promise broken: two steps back; a war: back to the start, and half of what was lifted is gone. What a deed throws back is asked by store/statecraft. */
export function thrownBack(a: string, b: string, war: boolean): void {
  const p = pathOf(a, b); if (!p || (!p.stage && !war)) return;
  setPath(a, b, { ...p, stage: war ? 0 : Math.max(0, p.stage - 2), since: hours(), quiet: hours(), lifts: war ? p.lifts.map((v) => v / 2) : p.lifts });
}
const BREAKS = new Set(['sanctions', 'embargo', 'close_border', 'sever_ties']);
export function pathDeed(by: string, them: string, verb: string): void { if (BREAKS.has(verb)) thrownBack(by, them, false); }

/** Once a turn: the others walk it too, a few pairs at a time; and now and then an old enemy of ours makes the first move. */
export function pathTurn(h: number): void {
  const turn = Math.floor(h / TURN_H), us = me();
  for (const [i, [a, b]] of rivalPairs().entries()) {
    if (i % R.tries !== turn % R.tries || !free(a) || !free(b) || pathBlock(a, b)) continue;
    const next = stageOf(a, b) + 1, row = PATH[next - 1];
    if (a === us || b === us) {
      const them = a === us ? b : a, last = useQuarrels.getState().asked;
      if (turn - last < R.ask || !verdict(them, us, next === 4 ? { kind: 'line' } : undefined).yes || !canPay(them, row.price)) continue;
      useQuarrels.setState({ asked: turn }); payInfluence(them, row.price); given.ask(them, us, next);
      continue;
    }
    // whoever is the warmer asks, and pays
    const [x, y] = temperOf(a).warm >= temperOf(b).warm ? [a, b] : [b, a], hows: (Settle | undefined)[] = next === 4 ? [{ kind: 'line' }, { kind: 'money', sum: settlePrice(y, x) ?? 0 }] : [undefined];
    if (!canPay(x, row.price) || !verdict(x, y, next === 4 ? { kind: 'line' } : undefined).yes) continue;
    const how = hows.find((w) => verdict(y, x, w).yes); if (next === 4 && !how) continue; if (next !== 4 && !verdict(y, x).yes) continue;
    payInfluence(x, row.price); take(x, y, how);
  }
}
