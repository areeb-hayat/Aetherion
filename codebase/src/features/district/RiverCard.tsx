/** A stretch of navigable river: whose bank it is, the port that serves it and
 *  the ships on it, each one a click away. */
import { Button } from '@/ui/kit';
import { useWorldStore } from '@/store/worldStore';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useRiverPorts, riverPortView } from '@/store/riverPorts';
import { waterZone } from '@/sim/waterZones';
import { unitName } from '@/sim/units';

export function RiverCard({ pid }: { pid: number }) {
  useUnitStore((s) => s.rev);
  useRiverPorts((s) => s.built);
  const z = waterZone(pid);
  if (!z) return null;
  const bank = useWorldStore.getState().provinces.get(z.p);
  const port = riverPortView(z.p);
  const ships = useUnitStore.getState().units.filter((u) => u.location === pid && u.strength > 0);
  return (
    <div className="space-y-1.5 text-th-row">
      <p>{z.km} km of river that ships can sail.</p>
      <div className="flex items-center gap-1.5 rounded-th bg-th-header px-2 py-1">
        <span className="min-w-0 flex-1">
          Bank: <b>{bank?.name ?? '?'}</b>
          {port && <span className="block text-th-label text-th-muted">River port: {port.tier ? `tier ${port.tier}` : 'none'}</span>}
        </span>
        <Button kind="primary" onClick={() => useUIStore.getState().select(z.p)}>Open</Button>
      </div>
      {ships.length === 0 && <p className="text-th-label text-th-muted">No ships here. To send one: pick it, press Move, then click this water.</p>}
      {ships.map((u) => <Button key={u.id} className="w-full" onClick={() => useUnitMarkerStore.getState().selectUnit(u.id)}>{unitName(u)}</Button>)}
    </div>
  );
}
