/** Units kept in reserve (docs/SPEC_DOMINATION.md 7.4): the men go home, the weapons are greased and locked away. It costs little, takes no place on a base, and is back in four turns. */
import { UNIT_STATE } from '@/config/combatDictionary';
import { isActive, unitName, type Unit } from '@/sim/units';
import { busy } from '@/store/aging';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';

type Result = { ok: boolean; reason?: string };
const TURN_H = 168, FOR_EVER = 1e12;
export const RESERVE_TURNS = UNIT_STATE.reserve.turns;
export const rests = (u: Pick<Unit, 'order'>): boolean => u.order?.kind === 'FORMING' && !!u.order.rest;
export const reserveWhyNot = (u: Unit): string | null => busy(u);
const put = (id: string, next: (u: Unit) => Unit) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? next(u) : u)), rev: s.rev + 1 }));
export function toReserve(id: string): Result {
  const u = useUnitStore.getState().units.find((x) => x.id === id), why = u ? busy(u) : 'It is gone'; if (!u || why) return { ok: false, reason: why! };
  put(id, (x) => ({ ...x, strength: 0, zone: undefined, posture: undefined, order: { kind: 'FORMING', until: FOR_EVER, since: useSimStore.getState().gameHours, refit: true, back: x.strength, rest: true } }));
  return { ok: true };
}
/** Called up again: it stands where it was laid up when its men are back. */
export function callUp(id: string): Result {
  const u = useUnitStore.getState().units.find((x) => x.id === id); if (!u || !rests(u)) return { ok: false, reason: 'It is not in reserve' };
  const t = useSimStore.getState().gameHours; put(id, (x) => ({ ...x, order: { kind: 'FORMING', until: t + RESERVE_TURNS * TURN_H, since: t, refit: true, back: x.order?.kind === 'FORMING' ? x.order.back : 1 } }));
  return { ok: true };
}
export const reservesOf = (nation: string): Unit[] => useUnitStore.getState().units.filter((u) => u.nation === nation && !isActive(u) && rests(u)).sort((a, b) => (unitName(a) < unitName(b) ? -1 : 1));
