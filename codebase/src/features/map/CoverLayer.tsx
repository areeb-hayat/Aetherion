/** What an air defence covers, zone by zone: gold where it is new, fainter where something of ours covers it already. */
import { useEffect } from 'react';
import { ZonePaint } from '@/features/map/ZonePaint';
import { showCover, useCoverShown } from '@/store/coverShown';
import { covering, samKm } from '@/store/shields';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { unitById, useUnitStore } from '@/store/unitStore';

export function CoverLayer() {
  const now = useCoverShown((s) => s.now), picked = useUnitMarkerStore((s) => s.selectedUnit), rev = useUnitStore((s) => s.rev);
  // a battery that is picked shows its own; on the march it covers nothing
  useEffect(() => {
    const u = picked ? unitById(useUnitStore.getState().units, picked) : undefined; if (!u || samKm(u) === undefined) return;
    if (covering(u) && u.zone !== undefined) showCover(u.zone, samKm(u)!, u.nation, u.id); else showCover(null);
    return () => showCover(null);
  }, [picked, rev]);
  if (!now) return null;
  return <ZonePaint always over id="cover" layers={[{ key: 'had', zones: now.had, fill: '#d9a23b', opacity: 0.25, line: '#d9a23b', width: 1 }, { key: 'fresh', zones: now.fresh, fill: '#d9a23b', opacity: 0.6, line: '#231d18', width: 1.5 }]} />;
}
