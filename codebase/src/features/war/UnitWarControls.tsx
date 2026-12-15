/** Per-brigade war controls (P-004/P-011): stance, raid, shell, recall, and the five meters.
 *  Everything it shows comes from unitWar(); orders go through useUnitStore. */
import { useState } from 'react';
import { Button, Meter, Tooltip } from '@/ui/kit';
import { unitWar } from '@/store/warViews';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import type { Unit } from '@/sim/units';

export function UnitWarControls({ u }: { u: Unit }) {
  useUnitStore((s) => s.rev);
  const selected = useUIStore((s) => s.selectedProvinceId);
  const [msg, setMsg] = useState<string | null>(null);
  const store = useUnitStore.getState();
  const me = playerActor();
  const v = unitWar(u);
  const target = selected !== null ? useWorldStore.getState().provinces.get(selected) : undefined;
  const hostile = !!target && !target.isSea && !!me && controllerOf(target.id) !== me && useDiplomacyStore.getState().pairMods(me, controllerOf(target.id)).atWar;
  const busy = u.order?.kind === 'RAID' || u.order?.kind === 'FIRE';
  const say = (r: { ok: boolean; reason?: string }) => setMsg(r.ok ? null : r.reason ?? 'Not possible');
  const noTarget = 'Select an enemy district on the map first';

  return (
    <div className="mt-1 space-y-1 rounded-th border border-th-hair bg-th-header p-1.5">
      <div className="flex items-center gap-1.5 text-th-label">
        <span className="text-th-muted">Stance</span>
        <select
          value={v.posture}
          onChange={(e) => say(store.setPosture(u.id, e.target.value as typeof v.posture))}
          title={v.postureReason}
          className="min-w-0 flex-1 rounded-th-chip border border-th-ink bg-th-panel px-1 py-0.5 text-th-ink"
        >
          {v.postures.map((p) => (
            <option key={p.id} value={p.id} disabled={!p.allowed} title={p.reason}>{p.label}</option>
          ))}
        </select>
      </div>
      <p className="text-th-label leading-snug text-th-muted">{v.postureReason}</p>
      <Meter label="Strength" value={v.strength} tone="good" />
      <Meter label="Experience" value={v.experience} tone="info" />
      <Meter label="Cohesion" value={v.cohesion} tone="info" />
      <Meter label="Dug in" value={v.dugIn} tone="neutral" />
      <Meter label="Fatigue" value={v.fatigue} tone={v.fatigue > 0.6 ? 'war' : 'neutral'} />
      <div className="flex flex-wrap items-center gap-1 pt-0.5">
        <span className="text-th-label text-th-muted">{v.orderText}</span>
        {v.raidLabel && !busy && (
          <Tooltip tip={hostile ? `${v.raidLabel} into ${target!.name}` : noTarget}>
            <Button disabled={!hostile} onClick={() => say(store.raid(u.id, selected!))}>{v.raidLabel}</Button>
          </Tooltip>
        )}
        {v.canShell && u.order?.kind !== 'FIRE' && (
          <Tooltip tip={target ? `Shell ${target.name}` : noTarget}>
            <Button disabled={!target} onClick={() => say(store.fire(u.id, selected!))}>Shell</Button>
          </Tooltip>
        )}
        {busy && <Button kind="danger" onClick={() => { store.standDown(u.id); setMsg(null); }}>{u.order?.kind === 'RAID' ? 'Recall' : 'Cease fire'}</Button>}
      </div>
      {msg && <p className="text-th-label text-th-war">{msg}</p>}
    </div>
  );
}
