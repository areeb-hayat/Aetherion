/** Our bases on the map (army base, air base, naval yard). A click opens recruiting there; no other step. */
import { UnitsHere } from '@/features/hud/Cards';
import { showPlace } from '@/store/askOrder';
import { Button } from '@/ui/kit';
import { useEffect, useRef } from 'react';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { leasesAt } from '@/sim/leaseChannel';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { INSTALLATION_LABEL, type InstallationKind } from '@/config/installations';
import { openBase, useBasePanel } from '@/store/basePanel';
import { CardFrame } from '@/features/hud/CardFrame';
import { LOD } from '@/config/mapArt';
import { Icon, type IconName } from '@/ui/icons';
import { z } from '@/config/tokens';
import { RecruitHere } from '@/features/district/RecruitHere';
import { useUIStore } from '@/store/uiStore';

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
          className="map-mark pointer-events-auto absolute flex h-7 -translate-x-1/2 translate-y-2 items-center gap-1 border-th border-th-ink bg-th-action px-1.5 text-th-onAction shadow-th-card">
          {kinds.map((k) => <Icon key={k} name={ICON[k]} size={15} />)}
        </button>
      ))}
    </div>
  );
}

export function BaseCard() {
  const { pid, kind } = useBasePanel();
  const name = useWorldStore((s) => (pid === null ? undefined : s.provinces.get(pid)?.name));
  if (pid === null) return null;
  return (
    <CardFrame title={`${kind ? INSTALLATION_LABEL[kind] : 'Recruit'}: ${name}`} icon={<Icon name={kind ? ICON[kind] : 'army'} size={18} />} onClose={() => useBasePanel.setState({ pid: null })}>
      <div data-testid="base-panel"><RecruitHere pid={pid} only={kind} /><UnitsHere pid={pid} /><Button className="mt-1.5 min-h-9 w-full" onClick={() => showPlace(pid)}>See the whole province</Button></div>
    </CardFrame>
  );
}
