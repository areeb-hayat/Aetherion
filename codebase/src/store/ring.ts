/** The command ring (SPEC_INTERACTION 3.1): what a picked unit can be told, as at most six icon buttons.
 *  Pure data over the existing orders: nothing here invents a new rule. A button may open a fan of choices (attack targets). */
import { useUnitStore, usableBases } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import { attackOptions, launchOption } from '@/store/attackOptions';
import { strikesByClick, AIMS, useAim } from '@/store/clickStrike';
import { hostedOn, wingCapacity, deploy, recall } from '@/store/carriers';
import { laySeaMines } from '@/store/warfare';
import { SEA_MINES } from '@/config/warfare';
import { POSTURES } from '@/config/hardWar';
import { RADIUS_KM } from '@/config/air';
import { RAISED_AT } from '@/config/installations';
import { domainOfType, unitName, type Unit } from '@/sim/units';
import { askPlace, orderMove, tell } from '@/features/units/orderMove';
import type { IconName } from '@/ui/icons';

export interface FanItem { id: string; label: string; tone?: 'good' | 'fair' | 'bad'; run: () => void }
export interface RingOrder { id: string; label: string; icon: IconName; enabled: boolean; why?: string; run?: () => void; fan?: () => FanItem[] }

const pname = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
const TONE = { strong: 'good', fair: 'fair', thin: 'bad', hopeless: 'bad' } as const;

/** At most six, in a fixed order, so keys 1 to 6 always mean the same thing for the same kind of unit. */
export function ringOrders(u: Unit): RingOrder[] {
  if (u.nation !== playerActor()) return [];
  const st = useUnitStore.getState();
  const domain = domainOfType(u.type);
  const name = unitName(u);
  const out: RingOrder[] = [];
  const moving = u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL';

  out.push({ id: 'move', label: 'Move', icon: 'right', enabled: true, run: () => orderMove(u.id) });

  const opts = attackOptions(u.id).filter((o) => o.ok);
  out.push({
    id: 'attack', label: strikesByClick(u.type) ? 'Strike' : 'Attack', icon: 'war', enabled: opts.length > 0, why: opts.length ? undefined : 'Nothing in reach',
    fan: () => opts.slice(0, 7).map((o) => ({ id: `${o.kind}:${o.target}`, label: `${o.label} ${o.targetName}`, tone: o.odds ? TONE[o.odds] : undefined, run: () => { const r = launchOption(u, o); tell(r.ok ? `${o.label}: ${o.targetName}` : (r.reason ?? 'Not possible'), r.ok ? o.says : '', r.ok ? 'INFO' : 'HIGH'); } })),
  });

  if (strikesByClick(u.type)) out.push({ id: 'aim', label: 'Aim', icon: 'info', enabled: true, fan: () => AIMS.map((a) => ({ id: a, label: `${a === 'AUTO' ? 'Everything' : a === 'ARTILLERY' ? 'Their artillery' : 'Their armour'}${useAim.getState().aim === a ? ' (now)' : ''}`, run: () => useAim.setState({ aim: a }) })) });
  if (domain === 'land') {
    out.push({ id: 'fortify', label: 'Posture', icon: 'shield', enabled: !moving, why: moving ? 'On the march' : undefined, fan: () => (['HOLD', 'ELASTIC', 'ENTRENCH'] as const).map((p) => ({ id: p, label: POSTURES[p].label + ((u.posture ?? 'HOLD') === p ? ' (now)' : ''), run: () => { const r = st.setPosture(u.id, p); tell(r.ok ? `${name}: ${POSTURES[p].label}` : (r.reason ?? 'Not possible'), '', r.ok ? 'INFO' : 'HIGH'); } })) });
    out.push({ id: 'embark', label: 'Land', icon: 'world', enabled: !u.order, why: u.order ? 'Under orders' : undefined, run: () => askPlace('Click the coast to land on', (pid) => st.land(u.id, pid), (pid) => `${name} embarked for ${pname(pid)}`) });
  } else if (domain === 'naval') {
    const yards = usableBases(u.nation, RAISED_AT.naval);
    const home = yards.some((b) => b.province === u.home) ? u.home : yards[0]?.province;
    out.push({ id: 'port', label: 'Port', icon: 'town', enabled: home !== undefined && home !== u.location, run: () => { if (home !== undefined) { const r = st.sail(u.id, home); tell(r.ok ? `${name} returning to port` : (r.reason ?? 'Not possible'), '', r.ok ? 'INFO' : 'HIGH'); } } });
    if (SEA_MINES.layers.includes(u.type)) out.push({ id: 'mines', label: 'Mines', icon: 'minus', enabled: !!useWorldStore.getState().provinces.get(u.location)?.isSea, run: () => { const r = laySeaMines(u.id); tell(r.ok ? 'Minefield laid' : (r.reason ?? 'Not possible'), '', r.ok ? 'INFO' : 'HIGH'); } });
  } else {
    if (RADIUS_KM[u.type] !== undefined) {
      out.push({ id: 'patrol', label: 'Patrol', icon: 'info', enabled: true, run: () => askPlace('Click the province to patrol', (pid) => st.fly(u.id, 'PATROL', pid), (pid) => `${name} patrolling ${pname(pid)}`) });
      out.push({ id: 'escort', label: 'Escort', icon: 'shield', enabled: true, run: () => askPlace('Click where the strikes to escort go', (pid) => st.fly(u.id, 'ESCORT', pid), (pid) => `${name} escorting over ${pname(pid)}`) });
    }
    if (u.type !== 'HELICOPTER' && RADIUS_KM[u.type] !== undefined) {
      const carriers = st.units.filter((c) => c.type === 'CARRIER' && c.nation === u.nation && c.strength > 0 && c.id !== u.carrier && hostedOn(st.units, c.id).length < wingCapacity(c));
      if (u.carrier) out.push({ id: 'home', label: 'Base', icon: 'build', enabled: true, run: () => { const r = recall(u.id); if (!r.ok) tell(r.reason ?? 'Not possible', '', 'HIGH'); } });
      else if (carriers.length) out.push({ id: 'deck', label: 'Carrier', icon: 'nation', enabled: true, fan: () => carriers.slice(0, 7).map((c) => ({ id: c.id, label: unitName(c), run: () => { const r = deploy(u.id, c.id); tell(r.ok ? `${name} on ${unitName(c)}` : (r.reason ?? 'Not possible'), '', r.ok ? 'INFO' : 'HIGH'); } })) });
    }
  }
  if (moving) out.push({ id: 'halt', label: 'Halt', icon: 'pause', enabled: true, run: () => { st.halt(u.id); tell(`${name} halted`, ''); } });
  if (u.order?.kind === 'MISSION') out.push({ id: 'off', label: 'Call off', icon: 'close', enabled: true, run: () => { st.ground(u.id); tell(`${name} called off`, ''); } });
  return out.slice(0, 6);
}

/** Key 1..6: run that button, or open its fan. Returns the fan to show, null when it ran or nothing is there. */
export function pressRing(u: Unit, n: number): { fan: FanItem[] | null; id: string } | null {
  const o = ringOrders(u)[n - 1];
  if (!o || !o.enabled) return null;
  if (o.fan) return { fan: o.fan(), id: o.id };
  o.run?.();
  return { fan: null, id: o.id };
}
