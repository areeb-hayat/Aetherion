/** Our bases on the map (army base, air base, naval yard). A click opens recruiting there; no other step. */
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { leasesAt } from '@/sim/leaseChannel';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { INSTALLATION_LABEL, type InstallationKind } from '@/config/installations';
import { LOD } from '@/config/mapArt';
import { Icon, type IconName } from '@/ui/icons';
import { z } from '@/config/tokens';
import { RecruitHere } from '@/features/district/RecruitHere';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore } from '@/store/uiStore';

export const useBasePanel = create<{ pid: number | null; kind: InstallationKind | null }>(() => ({ pid: null, kind: null }));

/** Recruiting at our base here, taking the right-hand side; `kind` = only what that base raises. */
export function openBase(pid: number, kind: InstallationKind | null = null) {
  useUnitMarkerStore.setState({ selectedUnit: null, group: [] });
  useUIStore.setState({ selectedProvinceId: null });
  useBasePanel.setState({ pid, kind });
}
const ICON: Record<InstallationKind, IconName> = { ACADEMY: 'army', AIR_BASE: 'plane', NAVAL_YARD: 'anchor' };

export function BaseMarkers() {
  useUnitStore((s) => s.rev);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const me = playerActor();
  const byPlace = new Map<number, InstallationKind[]>();
  for (const i of useUnitStore.getState().installations) if (i.nation === me && (i.lease ? controllerOf(i.province) === i.lease : controllerOf(i.province) === me)) byPlace.set(i.province, [...(byPlace.get(i.province) ?? []), i.kind]);
  const nodes = useRef(new Map<number, HTMLElement>());
  useEffect(() => onMapFrame(() => {
    const p = { x: 0, y: 0 }, shown = mapControl.altitude() <= LOD.mid;
    for (const [pid, el] of nodes.current) {
      const c = useWorldStore.getState().provinces.get(pid)?.centroid;
      if (!shown || !c || !mapControl.project(c[0], c[1], p)) { el.style.visibility = 'hidden'; continue; }
      el.style.visibility = ''; el.style.left = `${p.x}px`; el.style.top = `${p.y}px`;
    }
  }), []);
  return (
    <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapTheatres }}>
      {[...byPlace].map(([pid, kinds]) => (
        <button key={pid} data-testid="base-marker" title={`${kinds.map((k) => INSTALLATION_LABEL[k]).join(', ')}: ${leasesAt(pid).some((l) => l.owner === me) ? 'leased' : 'recruit'}`} style={{ visibility: 'hidden' }}
          onClick={() => (leasesAt(pid).some((l) => l.owner === me) ? useUIStore.getState().select(pid) : openBase(pid))} ref={(el) => { if (el) nodes.current.set(pid, el); else nodes.current.delete(pid); }}
          className="pointer-events-auto absolute flex -translate-x-1/2 translate-y-2 gap-0.5 border-th border-th-ink bg-th-action px-1 py-0.5 text-th-onAction shadow-th-card">
          {kinds.map((k) => <Icon key={k} name={ICON[k]} size={13} />)}
        </button>
      ))}
    </div>
  );
}

export function BasePanel() {
  const pid = useBasePanel((s) => s.pid);
  const kind = useBasePanel((s) => s.kind);
  const name = useWorldStore((s) => (pid === null ? undefined : s.provinces.get(pid)?.name));
  useEffect(() => {
    if (pid === null) return;
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape') { e.stopImmediatePropagation(); useBasePanel.setState({ pid: null }); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [pid]);
  // picking anything else takes the right-hand side back
  useEffect(() => useUnitMarkerStore.subscribe((s) => { if (s.selectedUnit) useBasePanel.setState({ pid: null }); }), []);
  useEffect(() => useUIStore.subscribe((s, prev) => { if (s.selectedProvinceId !== null && s.selectedProvinceId !== prev.selectedProvinceId) useBasePanel.setState({ pid: null }); }), []);
  if (pid === null) return null;
  return (
    <div data-hud data-testid="base-panel" className="pointer-events-auto absolute right-3 top-28 max-h-[70vh] w-80 overflow-y-auto border-th border-th-ink bg-th-panel p-2 text-th-ink shadow-th-card" style={{ zIndex: z.hud + 1 }}>
      <div className="mb-1 flex items-center gap-2"><b className="flex-1 truncate text-th-title">{kind ? INSTALLATION_LABEL[kind] : 'Recruit'}: {name}</b><button aria-label="Close" onClick={() => useBasePanel.setState({ pid: null })}>✕</button></div>
      <RecruitHere pid={pid} only={kind} />
    </div>
  );
}
