/**
 * Rescuing a failed state (play test: a nation in revolt could only be watched, or conquered).
 *
 * The player sends relief — grain, a loan, a few thousand police advisers — to a government in trouble: it costs
 * a share of the treasury, ends the weakest of its insurgencies, and its government remembers. Once per target per 90 days.
 * "In trouble" is concrete: at least one province in open revolt. A government at war with us is not helped.
 */
import { create } from 'zustand';
import { turnWord } from '@/lib/turnText';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { pairKey } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { gameDate, money } from '@/lib/format';

export const RELIEF = { treasuryShare: 0.015, minCost: 50e6, cooldownDays: 90, strikes: 3, strength: 35, opinion: 10, world: 2 };

export const useRelief = create<{ last: Record<string, number> }>()(
  persist(() => ({ last: {} }), { name: 'aetherion-relief', storage: deferredStorage() as never }),
);
export function resetRelief() { useRelief.setState({ last: {} }); }

const revoltsIn = (target: string) => {
  const world = useWorldStore.getState();
  return Object.entries(usePoliticsStore.getState().breakaways)
    .filter(([id]) => world.provinces.get(Number(id))?.nationId === target)
    .sort((a, b) => a[1].strength - b[1].strength);
};

export interface ReliefOption { ok: boolean; reason?: string; cost: number; revolts: number }
export function reliefOption(target: string): ReliefOption {
  const by = playerActor() ?? '';
  const cost = Math.max(RELIEF.minCost, useSimStore.getState().treasury * RELIEF.treasuryShare);
  const revolts = revoltsIn(target).length;
  const no = (reason: string) => ({ ok: false, reason, cost, revolts });
  if (!by || target === by) return no('Not ours to help');
  if (!isSovereign(target)) return no('Not a sovereign state');
  if (useDiplomacyStore.getState().wars[pairKey(by, target)]) return no('We are at war with them');
  if (!revolts) return no('They are not in trouble: no province is in revolt');
  const t = useSimStore.getState().gameHours, last = useRelief.getState().last[target];
  if (last !== undefined && t - last < RELIEF.cooldownDays * 24) return no(`Relief was sent ${turnWord(Math.ceil((t - last) / 24))} ago`);
  if (useSimStore.getState().treasury < cost) return no('The treasury cannot spare it');
  return { ok: true, cost, revolts };
}

/** Send relief: spend, weaken the weakest revolts, and be remembered. */
export function sendRelief(target: string): ReliefOption & { ended: number } {
  const o = reliefOption(target);
  if (!o.ok) return { ...o, ended: 0 };
  const by = playerActor() ?? '';
  const now = useSimStore.getState().gameHours;
  spendTreasury(o.cost, 'diplomacy');
  const st = usePoliticsStore.getState();
  const next = { ...st.breakaways };
  let ended = 0;
  for (const [k, b] of revoltsIn(target).slice(0, RELIEF.strikes)) {
    const strength = b.strength - RELIEF.strength;
    if (strength <= 0) { delete next[Number(k)]; ended++; } else next[Number(k)] = { ...b, strength };
  }
  usePoliticsStore.setState((s) => ({ breakaways: next, rev: s.rev + 1 }));
  const d = useDiplomacyStore.getState();
  d.applyDelta(target, by, RELIEF.opinion);
  d.worldReaction(by, RELIEF.world);
  useRelief.setState((s) => ({ last: { ...s.last, [target]: now } }));
  const name = useWorldStore.getState().nations.get(target)?.name ?? target;
  useNotificationStore.getState().push({
    id: crypto.randomUUID(), gameDate: gameDate(now), category: 'DIPLOMATIC', severity: 'INFO',
    headline: `Relief sent to ${name}`,
    detail: `${money(o.cost)} in aid. ${ended ? `${ended} revolt${ended > 1 ? 's' : ''} ended` : 'The revolts are weaker'}, and ${name} will remember who came.`,
  });
  return { ...o, ended };
}
