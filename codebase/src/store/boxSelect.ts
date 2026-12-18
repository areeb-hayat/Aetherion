/** Which of our brigades a box dragged on the map picks up (their markers' screen positions come from the renderer). */
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { domainOfType } from '@/sim/units';
import { playerActor } from '@/store/diplomacyStore';

export interface Box { x0: number; y0: number; x1: number; y1: number }

/** Our active land brigades whose marker lies inside the box. */
export function brigadesIn(box: Box): string[] {
  const [xa, xb] = [Math.min(box.x0, box.x1), Math.max(box.x0, box.x1)];
  const [ya, yb] = [Math.min(box.y0, box.y1), Math.max(box.y0, box.y1)];
  const me = playerActor();
  const units = new Map(useUnitStore.getState().units.map((u) => [u.id, u]));
  const ids: string[] = [];
  for (const m of useUnitMarkerStore.getState().markers) {
    if (m.side !== 'own' || m.x < xa || m.x > xb || m.y < ya || m.y > yb) continue;
    for (const id of m.unitIds) { const u = units.get(id); if (u && u.nation === me && u.strength > 0 && domainOfType(u.type) === 'land' && !u.order?.kind?.startsWith('FORM')) ids.push(id); }
  }
  return ids;
}
