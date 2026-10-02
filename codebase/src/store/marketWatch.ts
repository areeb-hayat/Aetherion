/**
 * ============================================================================
 *  AETHERION — THE MARKET WATCHES THE WARS  (GDD 14.2)
 * ============================================================================
 *  Once a game-day, after the wars have been fought: every province whose
 *  output cannot reach the market — occupied, its grid, rail or port knocked
 *  out, or its coast blockaded — goes to sim/shock, and the price that comes
 *  back is published to sim/market for every ledger in the world. The
 *  player's books are rebuilt when a price has really moved, and the world
 *  desk reports a shock as it crosses `SHOCK.newsAt` and as it passes.
 */
import { SHOCK } from '@/config/market';
import { resourceById } from '@/config/resources';
import { computeShock, NO_SHOCK } from '@/sim/shock';
import { publishShock, currentShock } from '@/sim/market';
import { blockadedNow, knockedOutNow } from '@/sim/damageChannel';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';

const DAY = 24;
let lastDay = -1;

export function resetMarketWatch() {
  lastDay = -1;
  publishShock(NO_SHOCK);
}

/** Provinces whose output does not reach the market today. */
export function disruptedProvinces(): number[] {
  const world = useWorldStore.getState().provinces;
  const out: number[] = [];
  for (const [pidS, occ] of Object.entries(useUnitStore.getState().control)) {
    const pid = Number(pidS);
    if (world.get(pid)?.nationId !== occ) out.push(pid);
  }
  for (const pid of knockedOutNow()) out.push(pid);
  for (const pid of blockadedNow()) out.push(pid);
  return out.sort((a, b) => a - b);
}

/** A price move worth rebuilding a ledger for: half a percent. */
const MOVE = 0.005;

export function marketWatchDay(gameHours: number) {
  const day = Math.floor(gameHours / DAY);
  if (day === lastDay) return;
  lastDay = day;
  const before = currentShock();
  const next = computeShock(disruptedProvinces());
  if (next === before || (next.price.size === 0 && before.price.size === 0)) return;
  publishShock(next);

  let moved = false;
  for (const id of new Set([...before.price.keys(), ...next.price.keys()])) {
    const was = before.price.get(id) ?? 0;
    const now = next.price.get(id) ?? 0;
    if (Math.abs(now - was) >= MOVE) moved = true;
    const name = resourceById.get(id)?.name ?? id;
    const lost = (next.lost.get(id) ?? 0) * 100;
    if (was < SHOCK.newsAt && now >= SHOCK.newsAt) {
      news('HIGH', `${name} up ${Math.round(now * 100)}% on the war`, `${lost.toFixed(1)}% of the world's supply is behind the lines, blockaded or knocked out.`);
    } else if (was >= SHOCK.newsAt && now < SHOCK.newsAt) {
      news('LOW', `${name} eases as supply returns`, `The war premium is down to ${Math.round(now * 100)}%.`);
    }
  }
  if (moved && useEconomyStore.getState().ledger) useEconomyStore.getState().recompute();
}

function news(severity: 'HIGH' | 'LOW', headline: string, detail: string) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(useSimStore.getState().gameHours),
    category: 'ECONOMIC',
    severity,
    headline,
    detail,
  });
}
