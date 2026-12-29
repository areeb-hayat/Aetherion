/** The order a click would give, on top of the note beside the cursor: pick a unit, point at a zone, read "March · in 3 turns" or "Assault · likely", what slows it and the oil it takes, and click. The way itself is drawn on the map (store/wayAhead). */
import { useEffect, useMemo } from 'react';
import { DRAWINGS } from '@/config/mapArt';
import { mapControl } from '@/map/mapControl';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { zoneAtScreen } from '@/store/askNuke';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import { useWayAhead, wayAhead } from '@/store/wayAhead';
import { previewOrder } from '@/store/clickStrike';
import { orderCost } from '@/store/stockpiles';
import { BagChips } from '@/features/hud/BagChips';

export function OrderHint({ pid }: { pid: number }) {
  const hint = useUIStore((s) => s.pick?.hint), asks = useUIStore((s) => s.pick !== null || s.confirm !== null), at = useUIStore((s) => s.pointer), rev = useUnitStore((s) => s.rev);
  const group = useUnitMarkerStore((s) => s.group), unit = useUnitMarkerStore((s) => s.selectedUnit), lead = unit ?? group[0], zone = mapControl.altitude() < DRAWINGS.zones ? zoneAtScreen(pid, at.x, at.y)?.id ?? null : null;
  const says = useMemo(() => (hint || !lead ? null : previewOrder(pid, zone)), [hint, lead, group, pid, zone, rev]);
  const way = useMemo(() => { const u = lead && !hint && says && !/^(Strike|Shell)/.test(says) ? useUnitStore.getState().units.find((x) => x.id === lead) : undefined; return u ? wayAhead(u, pid, zone) : null; }, [hint, lead, says, pid, zone, rev]);
  useEffect(() => { useWayAhead.setState({ way: asks ? null : way }); return () => useWayAhead.setState({ way: null }); }, [way, asks]);
  const line = hint ? hint(pid, zone) : says;
  if (!line) return null;
  return (
    <div data-testid="order-hint" className="border border-b-0 border-th-hair bg-th-action px-3 py-1 text-th-label font-semibold text-th-onAction shadow-th-card">
      <div className="flex items-center gap-2"><span className="whitespace-nowrap">{line}</span>{unit && <BagChips bag={orderCost(unit, pid)} />}</div>
      {way && way.slow.length > 0 && <div data-testid="way-slow" className="max-w-[260px]">Slowed by {way.slow.join(', ')}</div>}
    </div>
  );
}
