/** The zone picked on the map: what stands there and what can be done with it. */
import { useState } from 'react';
import { Button, Meter } from '@/ui/kit';
import { developmentsAt, repair, useBuildingStore } from '@/store/buildings';
import { useUnitStore } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore } from '@/store/uiStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { zonesOf } from '@/sim/zones';
import { unitName } from '@/sim/units';
import { TERRAIN_NAMES } from '@/config/terrain';
import { money } from '@/lib/format';

export function ZoneCard({ pid, zone, onBuild }: { pid: number; zone: number; onBuild: () => void }) {
  useBuildingStore((s) => s.sites);
  useUnitStore((s) => s.rev);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const [msg, setMsg] = useState('');
  const all = zonesOf(pid);
  const n = all.findIndex((z) => z.id === zone);
  if (n < 0) return null;
  const z = all[n];
  const here = developmentsAt(pid).filter((d) => d.zone === zone);
  const units = useUnitStore.getState().units.filter((u) => u.location === pid && u.zone === zone && u.strength > 0);
  const tags = [TERRAIN_NAMES[z.t]?.toLowerCase(), z.g.includes('urban') && 'city', z.g.includes('coast') && 'coast', z.g.includes('river') && 'river'].filter(Boolean).join(', ');
  return (
    <div className="mb-2 rounded-th border-th border-th-ink bg-th-header p-1.5">
      <div className="text-th-row"><b>Zone {n + 1}</b> <span className="text-th-muted">{tags}</span></div>
      {here.map((d) => (
        <div key={d.id} className="mt-1">
          <div className="flex items-center gap-1.5 text-th-row">
            <span className="min-w-0 flex-1 truncate" title={d.says}>{d.kind}</span>
            {d.state !== 'intact' && <span className="text-th-label text-th-muted">{d.state}{d.daysLeft !== undefined ? `, ${d.daysLeft} days left` : ''}</span>}
            {d.state === 'pillaged' && <Button onClick={() => { const r = repair(d.id); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>Repair {money(d.repairCost ?? 0)}</Button>}
          </div>
          {(d.state === 'building' || d.state === 'repairing') && <Meter value={d.progress} />}
        </div>
      ))}
      {units.map((u) => (
        <Button key={u.id} className="mt-1 w-full" onClick={() => useUnitMarkerStore.getState().selectUnit(u.id)}>{unitName(u)}</Button>
      ))}
      {!here.length && !z.g.includes('urban') && playerActor() && (
        <Button kind="primary" className="mt-1 w-full" onClick={() => { useUIStore.getState().setPick(null); onBuild(); }}>Build here</Button>
      )}
      {!here.length && z.g.includes('urban') && <p className="text-th-label text-th-muted">The city. Nothing else is built here.</p>}
      {msg && <p className="text-th-label text-th-war">{msg}</p>}
    </div>
  );
}
