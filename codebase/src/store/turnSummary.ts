/** One turn summary (SPEC 11): what moved, what fought, what was built, what the treasury did: one notice with a place, not a text wall. */
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useNotificationStore } from '@/store/notificationStore';
import { playerActor } from '@/store/diplomacyStore';
import { money, gameDate } from '@/lib/format';
import { dealsNow } from '@/store/dealState';

export interface Snap { treasury: number; logHead: string | undefined; at: Record<string, number> }
export function snapshot(): Snap {
  const me = playerActor();
  const at: Record<string, number> = {};
  for (const u of useUnitStore.getState().units) if (u.nation === me && u.strength > 0) at[u.id] = u.location;
  return { treasury: useSimStore.getState().treasury, logHead: useNotificationStore.getState().log[0]?.id, at };
}

/** The facts of the turn since `before`. */
export function turnFacts(before: Snap) {
  const log = useNotificationStore.getState().log;
  const i = before.logHead ? log.findIndex((e) => e.id === before.logHead) : log.length;
  const fresh = i < 0 ? log : log.slice(0, i);
  const moved = useUnitStore.getState().units.filter((u) => before.at[u.id] !== undefined && before.at[u.id] !== u.location).length;
  const battles = fresh.filter((e) => /^(Victory|Defeat) at |^Battle for /.test(e.headline));
  const built = fresh.filter((e) => /\b(ready|completed|finished|is open|done)\b/i.test(e.headline)).length;
  return { moved, fought: battles.length, built, income: useSimStore.getState().treasury - before.treasury, pid: battles.find((e) => e.pid !== undefined)?.pid };
}

export function summarise(before: Snap, turn: number): void {
  const f = turnFacts(before);
  const owed = dealsNow();
  const bits = [f.moved ? `${f.moved} moved` : '', f.fought ? `${f.fought} battle${f.fought > 1 ? 's' : ''}` : '', f.built ? `${f.built} built` : '', `${f.income >= 0 ? '+' : '-'}${money(Math.abs(f.income))}`, owed.turnOut > 0 ? `${money(owed.turnOut)} of it paid on loans` : '', owed.turnIn > 0 ? `${money(owed.turnIn)} of it from loans we made` : ''].filter(Boolean);
  useNotificationStore.getState().push({ id: `turn-${turn}-${Date.now()}`, gameDate: gameDate(useSimStore.getState().gameHours), category: 'GLOBAL', severity: 'INFO', headline: `Turn ${turn}: ${bits.join(', ')}`, pid: f.pid });
}
