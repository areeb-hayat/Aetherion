/**
 * Promises between nations (I3): the three a government can make, how each is
 * judged, and the AI making its own. The record and the reputation they move
 * are store/reputation.
 *
 *   peace   "we will not make war on you" for five years. Going to war breaks it.
 *   defend  "if you are attacked, we will come" for five years. Staying out two
 *           months after they are attacked breaks it.
 *   aid     money within a year. Unpaid at the date, it is broken.
 */
import { useReputation, makePledge, keepPledge, breakPledge, type Pledge } from '@/store/reputation';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { nationLedger } from '@/sim/nationLedger';
import { hasNoGovernment, isSovereign } from '@/sim/sovereignty';
import { neighbours } from '@/sim/graph';
import { provincesOf } from '@/store/worldStore';
import { gameDate, money } from '@/lib/format';

export type Promise_ = 'peace' | 'defend' | 'aid';
export const PROMISE = {
  years: 5,
  aidMonths: 12,
  /** Aid promised, share of the giver's yearly output. */
  aidShare: 0.0005,
  /** Days a defender has to join. */
  joinDays: 60,
  /** What the promise itself is worth in the other side's opinion, at once. */
  opinion: { peace: 6, defend: 10, aid: 6 },
};
const YEAR = 8766;
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const warBetween = (a: string, b: string) => Object.values(useDiplomacyStore.getState().wars).find((w) =>
  (w.attacker === a && (w.defender === b || w.defenderAllies.includes(b))) || (w.attacker === b && (w.defender === a || w.defenderAllies.includes(a)))
  || (w.defender === a && w.attackerAllies.includes(b)) || (w.defender === b && w.attackerAllies.includes(a)));

export function promiseText(kind: Promise_, by: string, to: string, amount?: number): string {
  return kind === 'peace' ? `${nm(by)} will not make war on ${nm(to)} for ${PROMISE.years} years`
    : kind === 'defend' ? `${nm(by)} will come to ${nm(to)}’s defence for ${PROMISE.years} years`
      : `${nm(by)} will send ${nm(to)} ${money(amount ?? 0)} within a year`;
}

/** Give `to` our word. */
export function promise(kind: Promise_, to: string, by = playerActor() ?? ''): { ok: boolean; reason?: string; pledge?: Pledge } {
  if (!by || by === to || !isSovereign(by) || !isSovereign(to) || hasNoGovernment(by) || hasNoGovernment(to)) return { ok: false, reason: 'Only between two free countries' };
  if (warBetween(by, to)) return { ok: false, reason: 'We are at war with them' };
  if (useReputation.getState().pledges.some((p) => p.by === by && p.to === to && p.kind === kind && p.state === 'pending')) return { ok: false, reason: 'We have given that word already' };
  const t = useSimStore.getState().gameHours;
  const amount = kind === 'aid' ? Math.max(1e6, Math.round((nationLedger(by)?.gdp ?? 0) * PROMISE.aidShare)) : undefined;
  const pledge = makePledge(by, to, kind, promiseText(kind, by, to, amount), t, t + (kind === 'aid' ? (YEAR * PROMISE.aidMonths) / 12 : YEAR * PROMISE.years), amount);
  useDiplomacyStore.getState().applyDelta(to, by, PROMISE.opinion[kind]);
  if (to === playerActor()) {
    useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(t), category: 'DIPLOMATIC', severity: 'MEDIUM', headline: `${nm(by)} gives us its word`, detail: `${pledge.text}.` });
  }
  return { ok: true, pledge };
}

/** Send the money we promised. */
export function payAid(id: string): { ok: boolean; reason?: string } {
  const p = useReputation.getState().pledges.find((x) => x.id === id);
  if (!p || p.kind !== 'aid' || p.state !== 'pending') return { ok: false, reason: 'Nothing to pay' };
  const me = playerActor();
  const amount = p.amount ?? 0;
  if (p.by === me) {
    if (useSimStore.getState().treasury < amount) return { ok: false, reason: `It costs ${money(amount)}, more than we have` };
    spendTreasury(amount, 'diplomacy');
  } else if (p.to === me) spendTreasury(-amount, 'diplomacy');
  keepPledge(id, useSimStore.getState().gameHours);
  return { ok: true };
}

/** Daily: break what has been broken, keep what has run its course. */
export function judgePledges(t: number): void {
  const d = useDiplomacyStore.getState();
  const me = playerActor();
  for (const p of useReputation.getState().pledges) {
    if (p.state !== 'pending') continue;
    const over = p.due !== undefined && t >= p.due;
    if (p.kind === 'peace') {
      // The one who attacks breaks it; being attacked releases the word.
      const w = warBetween(p.by, p.to);
      if (w) {
        if (w.attacker === p.by) breakPledge(p.id, t);
        else keepPledge(p.id, t);
      } else if (over) keepPledge(p.id, t);
    } else if (p.kind === 'defend') {
      const w = Object.values(d.wars).find((x) => x.defender === p.to);
      if (w && w.attacker === p.by) breakPledge(p.id, t);
      else if (w && t - w.since >= PROMISE.joinDays * 24) {
        if (w.defenderAllies.includes(p.by)) keepPledge(p.id, t);
        else breakPledge(p.id, t);
      } else if (over) keepPledge(p.id, t);
    } else if (p.kind === 'aid') {
      // An AI government pays when due unless war is eating its budget.
      const atWar = Object.values(d.wars).some((w) => w.attacker === p.by || w.defender === p.by);
      if (p.by !== me && !atWar && p.due !== undefined && t >= p.due - 720) payAid(p.id);
      else if (over) breakPledge(p.id, t);
    } else if (over) breakPledge(p.id, t);
  }
}

let lastMonth = -1;
/** Monthly: a few governments give their word — peace to a wary neighbour, a
 *  guarantee or money to a friend. */
export function tickPledges(t: number): void {
  judgePledges(t);
  const month = Math.floor(t / 720);
  if (month === lastMonth) return;
  const first = lastMonth < 0;
  lastMonth = month;
  if (first) return;
  const me = playerActor();
  const d = useDiplomacyStore.getState();
  const world = useWorldStore.getState();
  const states = [...world.nations.keys()].filter((n) => n !== me && isSovereign(n)).sort();
  if (!states.length) return;
  // Two governments a month, in turn.
  for (let k = 0; k < 2; k++) {
    const by = states[(month * 2 + k) % states.length];
    const near = new Set<string>();
    for (const pid of provincesOf(by)) {
      for (const q of neighbours(pid)) {
        const o = world.provinces.get(q)?.nationId;
        if (o && o !== by && isSovereign(o)) near.add(o);
      }
    }
    const list = [...near].sort((a, b) => d.opinionOf(by, b) - d.opinionOf(by, a) || (a < b ? -1 : 1));
    if (!list.length) continue;
    const friend = list[0], wary = list[list.length - 1];
    if (d.opinionOf(by, friend) >= 40) promise((nationLedger(by)?.gdp ?? 0) > 2 * (nationLedger(friend)?.gdp ?? 0) ? 'aid' : 'defend', friend, by);
    else if (d.opinionOf(by, wary) < 0) promise('peace', wary, by);
  }
}

export const resetPledges = () => { lastMonth = -1; };
