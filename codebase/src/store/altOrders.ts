/** Right click on the map (SPEC 3.2): at most four icon choices for what the picked unit could do THERE.
 *  Enemy ground: Assault / Probe / Bombard / Strike (whatever attackOptions allows, by kind). Own ground: March / Fall back. */
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import { previewOrder } from '@/store/clickStrike';
import { askSend } from '@/store/askOrder';
import { attackOptions, launchOption } from '@/store/attackOptions';
import { neighbours } from '@/sim/graph';
import { domainOfType, unitName } from '@/sim/units';
import { tell } from '@/features/units/orderMove';
import type { ActionIcon } from '@/ui/icons/actions';

export interface AltOrder { id: string; label: string; icon: ActionIcon; ok: boolean; why?: string; run: () => void }
const KIND_LABEL = { assault: 'Assault', raid: 'Probe', shell: 'Bombard', strike: 'Strike', engage: 'Engage' } as const;
const KIND_ICON: Record<string, ActionIcon> = { assault: 'attack', raid: 'move', shell: 'attack', strike: 'strike', engage: 'move' };

export function altOrders(unitId: string, pid: number): AltOrder[] {
  const st = useUnitStore.getState();
  const u = st.units.find((x) => x.id === unitId);
  if (!u || u.nation !== playerActor()) return [];
  const name = unitName(u);
  const out: AltOrder[] = [];
  // right-click on the unit's own arrow (any province of its path) or on its ground: cancel the order before End turn
  const path = u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL' ? u.order.path : [];
  if (u.order && (pid === u.location || path.includes(pid)) && u.order.kind !== 'FORMING') out.push({ id: 'cancel', label: 'Cancel', icon: 'cancel', ok: true, run: () => { if (u.order?.kind === 'MISSION') st.ground(u.id); else st.halt(u.id); tell(`${name}: order cancelled`, ''); } });
  const strikes = previewOrder(pid) === 'Strike' && !useWorldStore.getState().provinces.get(pid)?.isSea;
  if (strikes) out.push({ id: 'strike', label: 'Strike', icon: 'strike', ok: true, run: () => { askSend([u.id], pid); } });
  for (const o of attackOptions(unitId).filter((x) => x.kind !== 'strike' && x.kind !== 'shell').filter((x) => x.target === pid)) {
    if (out.some((a) => a.id === o.kind)) continue;
    out.push({ id: o.kind, label: KIND_LABEL[o.kind], icon: KIND_ICON[o.kind], ok: o.ok, why: o.reason ?? o.says, run: () => { const r = launchOption(u, o); tell(r.ok ? `${KIND_LABEL[o.kind]}: ${o.targetName}` : (r.reason ?? 'Not possible'), r.ok ? o.says : '', r.ok ? 'INFO' : 'HIGH'); } });
  }
  const p = useWorldStore.getState().provinces.get(pid);
  if (p && controllerOf(pid) === playerActor() && pid !== u.location && domainOfType(u.type) === 'land') {
    const r = st.routeTo(u.id, pid);
    out.push({ id: 'march', label: 'March', icon: 'move', ok: !!r.route, why: r.reason, run: () => { const m = st.move(u.id, pid); tell(m.ok ? `${name} marches to ${p.name}` : (m.reason ?? 'Not possible'), '', m.ok ? 'INFO' : 'HIGH'); } });
    if (neighbours(u.location).includes(pid)) out.push({ id: 'fallback', label: 'Fall back', icon: 'halt', ok: true, run: () => { const m = st.move(u.id, pid); tell(m.ok ? `${name} falls back to ${p.name}` : (m.reason ?? 'Not possible'), '', m.ok ? 'INFO' : 'HIGH'); } });
  }
  return out.slice(0, 4);
}
