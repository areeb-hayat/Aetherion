/**
 * Why did that happen? (docs/SPEC_REALISM.md 18.8) A figure of the top bar that moved a lot in a week says why in one line, and the line opens the cause. The causes are
 * the ones the game reckons with: money and stock as they were booked, support and unrest part by part, prestige from its own log. It reads everything and changes nothing.
 */
import { STOCK_IDS, type StockId } from '@/config/stockpiles';
import { amountOf } from '@/lib/amount';
import { signedMoney } from '@/lib/format';
import { angerCauses } from '@/sim/pops';
import { popFactsFor } from '@/sim/popsView';
import { legitimacyParts } from '@/sim/regime';
import { provincesOf } from '@/store/worldStore';
import { useAccount } from '@/store/accountState';
import { playerActor } from '@/store/diplomacyStore';
import { nationMilitancy } from '@/store/politicsStore';
import { usePrestige } from '@/store/prestige';
import { useRegimeStore } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';
import { stockView } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';

/** How much is a lot: money as a share of the treasury and at least this much; points out of 100; a share of the people, of the soldiers, of a stock. */
export const MOVED = { money: 0.05, moneyLeast: 2e7, points: 2, people: 0.01, soldiers: 0.03, stock: 0.15 };

export interface Causes { unrest: Record<string, number>; support: Record<string, number>; lastFame: unknown; land: number; units: number; stock: Partial<Record<StockId, { had: number; net: number }>> }
const asMap = (l: readonly { label: string; points: number }[]) => Object.fromEntries(l.map((x) => [x.label, x.points]));

/** What stands behind the figures as a turn is ended. */
export function causesNow(): Causes | null {
  const me = playerActor(); if (!me) return null;
  const h = useSimStore.getState().gameHours, stock: Causes['stock'] = {};
  for (const r of stockView(me)) stock[r.id] = { had: r.stock, net: r.made - r.used - r.sold };
  return {
    unrest: asMap(angerCauses(popFactsFor(me, h), nationMilitancy(me, h))), support: asMap(legitimacyParts(useRegimeStore.getState().factsFor(me, h))), lastFame: usePrestige.getState().log[0],
    land: provincesOf(me).length, units: useUnitStore.getState().units.filter((u) => u.nation === me && u.strength > 0).length, stock,
  };
}

/** The part that moved most the way the figure went. */
function mostMoved(before: Record<string, number>, now: Record<string, number>, way: number): string | undefined {
  let best: string | undefined, most = 0.2;
  for (const k of new Set([...Object.keys(before), ...Object.keys(now)])) { const d = ((now[k] ?? 0) - (before[k] ?? 0)) * way; if (d > most) { most = d; best = k; } }
  return best;
}

/** One line for each figure that moved a lot since `before`; a figure that went its usual way is left out. `money`: what moved the treasury, as the turn account has it. */
export function whyMoved(before: Causes, week: Partial<Record<string, number>>, money: { before: number; lines: readonly { label: string; amount: number }[] }): Partial<Record<string, string>> {
  const now = causesNow(), out: Partial<Record<string, string>> = {}; if (!now) return out;
  const m = week.money ?? 0, big = Math.max(MOVED.moneyLeast, Math.abs(money.before) * MOVED.money);
  if (Math.abs(m) >= big) { const l = money.lines.find((x) => x.amount * m > 0); if (l) out.money = `${l.label}: ${signedMoney(l.amount)}`; }
  const s = week.support ?? 0; if (Math.abs(s) >= MOVED.points) { const c = mostMoved(before.support, now.support, Math.sign(s)); if (c) out.support = c; }
  const u = week.unrest ?? 0; if (Math.abs(u) >= MOVED.points) { const c = mostMoved(before.unrest, now.unrest, Math.sign(u)); if (c) out.unrest = c; }
  const f = week.prestige ?? 0;
  if (Math.abs(f) >= MOVED.points) {
    const log = usePrestige.getState().log, i = log.findIndex((e) => e === before.lastFame), fresh = (i < 0 ? log : log.slice(0, i)).filter((e) => e.delta * f > 0).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    if (fresh[0]) out.prestige = fresh[0].why;
  }
  const land = now.land - before.land, units = now.units - before.units, me = playerActor()!, all = useUnitStore.getState();
  const p = week.people ?? 0; if (land && Math.abs(p) >= 50) out.people = land > 0 ? `${land === 1 ? 'A province' : `${land} provinces`} came to us` : `${land === -1 ? 'A province' : `${-land} provinces`} left us`;
  const men = week.soldiers ?? 0, had = Math.max(1, all.units.filter((x) => x.nation === me).length);
  if (Math.abs(units) / had >= MOVED.soldiers && units * men > 0) out.soldiers = units > 0 ? `${units === 1 ? 'A new unit' : `${units} new units`}` : `${units === -1 ? 'A unit' : `${-units} units`} lost or sent home`;
  const goods = useAccount.getState().goods ?? {};
  for (const id of STOCK_IDS) {
    const a = before.stock[id], b = now.stock[id]; if (!a || !b) continue;
    const d = b.had - a.had, odd = d - a.net, why = Object.entries(goods[id] ?? {}).filter(([, n]) => n * odd > 0).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0];
    if (why && Math.abs(odd) >= Math.max(1e-6, a.had * MOVED.stock)) out[id] = `${why[0]}: ${why[1] < 0 ? '−' : '+'}${amountOf(id, Math.abs(why[1]))}`;
  }
  return out;
}
export const whyOf = (id: string): string | undefined => useAccount.getState().why?.[id];
