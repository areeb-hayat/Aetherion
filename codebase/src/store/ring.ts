/** The command ring (SPEC_INTERACTION 3.1): what a picked unit can be told, as at most six icon buttons.
 *  Pure data over the existing orders: nothing here invents a new rule. A button may open a fan of choices (attack targets). */
import { reach } from '@/store/reach';
import { useUnitStore, usableBases } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import { strikesByClick, AIMS, useAim } from '@/store/clickStrike';
import { hostedOn, wingCapacity, deploy, recall } from '@/store/carriers';
import { laySeaMines } from '@/store/warfare';
import { SEA_MINES } from '@/config/warfare';
import { POSTURES } from '@/config/hardWar';
import { RADIUS_KM } from '@/config/air';
import { RAISED_AT } from '@/config/installations';
import { domainOfType, unitName, type Unit } from '@/sim/units';
import { askPlace, tell } from '@/features/units/orderMove';
import type { ActionIcon } from '@/ui/icons/actions';

export interface FanItem { id: string; label: string; tone?: 'good' | 'fair' | 'bad'; run: () => void }
export interface RingOrder { id: string; label: string; icon: ActionIcon; enabled: boolean; why?: string; run?: () => void; fan?: () => FanItem[] }

const pname = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';

/** At most four, in a fixed order, so keys 1 to 4 always mean the same thing for the same kind of unit. */
export function ringOrders(u: Unit): RingOrder[] {
  if (u.nation !== playerActor()) return [];
  const st = useUnitStore.getState();
  const domain = domainOfType(u.type);
  const name = unitName(u);
  const out: RingOrder[] = [];
  const moving = u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL';

  // moving and attacking are not buttons: with the unit picked the map lights where it can go or strike, and one click on a lit province is the order

  if (strikesByClick(u.type)) out.push({ id: 'aim', label: 'Aim', icon: 'aim', enabled: true, fan: () => AIMS.map((a) => ({ id: a, label: `${a === 'AUTO' ? 'Everything' : a === 'ARTILLERY' ? 'Their artillery' : 'Their armour'}${useAim.getState().aim === a ? ' (now)' : ''}`, run: () => useAim.setState({ aim: a }) })) });
  if (domain === 'land') {
    out.push({ id: 'fortify', label: 'Posture', icon: 'posture', enabled: !moving, why: moving ? 'On the march' : undefined, fan: () => (['HOLD', 'ELASTIC', 'ENTRENCH'] as const).map((p) => ({ id: p, label: POSTURES[p].label + ((u.posture ?? 'HOLD') === p ? ' (now)' : ''), run: () => { const r = st.setPosture(u.id, p); tell(r.ok ? `${name}: ${POSTURES[p].label}` : (r.reason ?? 'Not possible'), '', r.ok ? 'INFO' : 'HIGH'); } })) });
  } else if (domain === 'naval') {
    const yards = usableBases(u.nation, RAISED_AT.naval);
    const home = yards.some((b) => b.province === u.home) ? u.home : yards[0]?.province;
    out.push({ id: 'port', label: 'Port', icon: 'port', enabled: home !== undefined && home !== u.location, run: () => { if (home !== undefined) { const r = st.sail(u.id, home); tell(r.ok ? `${name} returning to port` : (r.reason ?? 'Not possible'), '', r.ok ? 'INFO' : 'HIGH'); } } });
    if (SEA_MINES.layers.includes(u.type)) out.push({ id: 'mines', label: 'Mines', icon: 'mines', enabled: !!useWorldStore.getState().provinces.get(u.location)?.isSea, run: () => { const r = laySeaMines(u.id); tell(r.ok ? 'Minefield laid' : (r.reason ?? 'Not possible'), '', r.ok ? 'INFO' : 'HIGH'); } });
  } else {
    if (RADIUS_KM[u.type] !== undefined) {
      out.push({ id: 'patrol', label: 'Patrol', icon: 'patrol', enabled: true, run: () => askPlace('Click the province to patrol', (pid) => st.fly(u.id, 'PATROL', pid), (pid) => `${name} patrolling ${pname(pid)}`, new Set(reach(u.id)?.provinces ?? [])) });
    }
    if (u.type !== 'HELICOPTER' && RADIUS_KM[u.type] !== undefined) {
      const carriers = st.units.filter((c) => c.type === 'CARRIER' && c.nation === u.nation && c.strength > 0 && c.id !== u.carrier && hostedOn(st.units, c.id).length < wingCapacity(c));
      if (u.carrier) out.push({ id: 'home', label: 'Base', icon: 'base', enabled: true, run: () => { const r = recall(u.id); if (!r.ok) tell(r.reason ?? 'Not possible', '', 'HIGH'); } });
      else if (carriers.length) out.push({ id: 'deck', label: 'Carrier', icon: 'carrier', enabled: true, fan: () => carriers.slice(0, 7).map((c) => ({ id: c.id, label: unitName(c), run: () => { const r = deploy(u.id, c.id); tell(r.ok ? `${name} on ${unitName(c)}` : (r.reason ?? 'Not possible'), '', r.ok ? 'INFO' : 'HIGH'); } })) });
    }
  }
  if (moving) out.push({ id: 'halt', label: 'Halt', icon: 'halt', enabled: true, run: () => { st.halt(u.id); tell(`${name} halted`, ''); } });
  if (u.order?.kind === 'MISSION') out.push({ id: 'off', label: 'Call off', icon: 'cancel', enabled: true, run: () => { st.ground(u.id); tell(`${name} called off`, ''); } });
  return out.slice(0, 4);
}

/** Key 1..6: run that button, or open its fan. Returns the fan to show, null when it ran or nothing is there. */
export function pressRing(u: Unit, n: number): { fan: FanItem[] | null; id: string } | null {
  const o = ringOrders(u)[n - 1];
  if (!o || !o.enabled) return null;
  if (o.fan) return { fan: o.fan(), id: o.id };
  o.run?.();
  return { fan: null, id: o.id };
}
