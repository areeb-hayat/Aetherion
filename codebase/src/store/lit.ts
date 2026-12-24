/**
 * "Smart" ordering: with a unit picked, only the provinces that can take an order from it keep their colour; the rest of the map goes
 * grey (map/core/OverlayController reads this). Nothing to hit, or nowhere to go: the whole map is grey. No lists to choose from.
 */
import { create } from 'zustand';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { leasesAt } from '@/sim/leaseChannel';
import { useUnitStore, mapEnemies, controllerOf, usableBases, movesFor } from '@/store/unitStore';
import { weSee } from '@/store/sight';
import { useWorldStore } from '@/store/worldStore';
import { useUIStore } from '@/store/uiStore';
import { playerActor } from '@/store/diplomacyStore';
import { reach } from '@/store/reach';
import { launcherById } from '@/store/silos';
import { useWarfare } from '@/store/warfare';
import { strikesByClick } from '@/store/clickStrike';
import { strikerWhyNot, zonesFor } from '@/store/zoneStrike';
import { assaultPlan } from '@/store/assault';
import { domainOfType } from '@/sim/units';
import { plotCourse } from '@/sim/naval';
import { distanceKm } from '@/sim/movement';
import { neighbours } from '@/sim/graph';

export const useLit = create<{ ok: ReadonlySet<number> | null; rev: number }>(() => ({ ok: null, rev: 0 }));

const hasFoe = (pid: number, me: string) => mapEnemies(controllerOf(pid), me) || useUnitStore.getState().units.some((x) => x.location === pid && x.strength > 0 && mapEnemies(x.nation, me) && weSee(x, me)) || leasesAt(pid).some((l) => mapEnemies(l.owner, me));

/** The provinces this unit can be ordered to right now: strike targets, marches and assaults, sea courses, bases. */
export function placesFor(unitId: string): Set<number> {
  const me = playerActor();
  const st = useUnitStore.getState();
  const u = launcherById(unitId);
  const out = new Set<number>();
  if (!u || u.nation !== me) return out;
  const world = useWorldStore.getState().provinces;
  const dom = domainOfType(u.type);
  if (strikesByClick(u.type)) {
    const r = reach(unitId);
    if (r && !strikerWhyNot(u)) {
      for (const pid of r.provinces) if (hasFoe(pid, me)) out.add(pid);
      for (const e of st.units) if (e.strength > 0 && mapEnemies(me, e.nation) && weSee(e, me) && world.get(e.location)?.isSea && distanceKm(u.location, e.location) <= r.extendedKm) out.add(e.location);
    }
    return out;
  }
  // guns: the enemy's ground in their reach, and marching as any brigade
  if (u.type === 'ARTILLERY' && !strikerWhyNot(u)) for (const pid of [u.location, ...neighbours(u.location), ...(reach(unitId)?.provinces ?? [])]) if (hasFoe(pid, me) && zonesFor(u, pid).length) out.add(pid);
  if (dom === 'land') {
    if (u.type === 'SUPPORT') return out;
    const seen = new Set<number>([u.location]);
    let ring = [u.location];
    for (let hop = 0; hop < 8 && ring.length; hop++) {
      const next: number[] = [];
      for (const a of ring) for (const b of neighbours(a)) {
        if (seen.has(b)) continue;
        seen.add(b);
        const p = world.get(b);
        if (!p || p.isSea) continue;
        if (controllerOf(b) === me) { next.push(b); if (st.routeTo(u.id, b).route) out.add(b); } else if (hop === 0 && hasFoe(b, me) && assaultPlan([u.id], b).ok) out.add(b);
      }
      ring = next;
    }
    return out;
  }
  if (dom === 'naval') {
    const cands: number[] = [];
    for (const p of world.values()) if (p.isSea && p.id !== u.location) cands.push(p.id);
    cands.sort((a, b) => distanceKm(u.location, a) - distanceKm(u.location, b));
    for (const pid of cands.slice(0, 220)) if (plotCourse(u, pid)) out.add(pid);
    for (const i of usableBases(me, 'NAVAL_YARD')) if (i.province !== u.location && plotCourse(u, i.province)) out.add(i.province);
    return out;
  }
  if (dom === 'air') for (const m of movesFor(u.id)) if (!m.reason) out.add(m.province);
  return out;
}

let last = '';
/** Keep `useLit` in step with the picked unit (call once). */
export function startLit(): () => void {
  const sync = () => {
    const mk = useUnitMarkerStore.getState();
    const sel = mk.selectedUnit ?? mk.group[0] ?? null;
    const pick = useUIStore.getState().pick;
    const sig = `${sel}|${useUnitStore.getState().rev}|${pick ? pick.label : ''}|${sel?.startsWith('silo:') ? launcherById(sel)?.missile : ''}`;
    if (sig === last) return;
    last = sig;
    const ok = pick?.valid ?? (sel ? placesFor(sel) : null);
    if (!ok && !useLit.getState().ok) return; // nothing picked before or now: the map keeps its colours
    useLit.setState((s) => ({ ok, rev: s.rev + 1 }));
  };
  const a = useUnitMarkerStore.subscribe(sync), b = useUnitStore.subscribe(sync), c = useUIStore.subscribe((s, p) => { if (s.pick !== p.pick) sync(); }), d = useWarfare.subscribe((s, p) => { if (s.silos !== p.silos) sync(); });
  sync();
  return () => { a(); b(); c(); d(); };
}
