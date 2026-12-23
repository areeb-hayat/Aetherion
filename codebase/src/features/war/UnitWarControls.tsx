/** Per-brigade war controls (P-004/P-011): stance, raid, shell, recall, and the five meters.
 *  Everything it shows comes from unitWar(); orders go through useUnitStore. */
import { useState } from 'react';
import { Button, Meter } from '@/ui/kit';
import { unitWar } from '@/store/warViews';
import { useUnitStore } from '@/store/unitStore';
import { useUIStore } from '@/store/uiStore';
import type { Unit } from '@/sim/units';

export function UnitWarControls({ u }: { u: Unit }) {
  useUnitStore((s) => s.rev);
  const [msg, setMsg] = useState<string | null>(null);
  const store = useUnitStore.getState();
  const v = unitWar(u);
  const busy = u.order?.kind === 'RAID' || u.order?.kind === 'FIRE';
  const say = (r: { ok: boolean; reason?: string }) => setMsg(r.ok ? null : r.reason ?? 'Not possible');
  /** The map is asked for the district; the order runs on the one clicked. */
  const ask = (label: string, run: (pid: number) => { ok: boolean; reason?: string }) => useUIStore.getState().setPick({ label, go: (pid) => {
    const r = run(pid);
    say(r);
    if (r.ok) useUIStore.getState().setPick(null);
  } });

  return (
    <div className="mt-1 space-y-1 rounded-th border border-th-hair bg-th-header p-2">
      <div className="flex items-center gap-2 text-th-label">
        <span className="text-th-muted">Stance</span>
        <select
          value={v.posture}
          onChange={(e) => say(store.setPosture(u.id, e.target.value as typeof v.posture))}
          title={v.postureReason}
          className="min-w-0 flex-1 rounded-th-chip rounded-th border border-th-hair bg-th-panel px-1 py-1 text-th-ink"
        >
          {v.postures.map((p) => (
            <option key={p.id} value={p.id} disabled={!p.allowed} title={p.reason}>{p.label}</option>
          ))}
        </select>
      </div>
      <p className="text-th-label leading-snug text-th-muted">{v.postureReason}</p>
      <Meter label="Strength" value={v.strength} tone="good" />
      <Meter label="Experience" value={v.experience} tone="info" />
      <Meter label="In order" value={v.cohesion} tone="info" />
      <Meter label="Dug in" value={v.dugIn} tone="neutral" />
      <Meter label="Tired" value={v.fatigue} tone={v.fatigue > 0.6 ? 'war' : 'neutral'} />
      <div className="flex flex-wrap items-center gap-1 pt-1">
        <span className="text-th-label text-th-muted">{v.orderText}</span>
        {v.raidLabel && !busy && <Button onClick={() => ask(`Click the enemy province: ${v.raidLabel}`, (pid) => store.raid(u.id, pid))}>{v.raidLabel}</Button>}
        {v.canShell && u.order?.kind !== 'FIRE' && <Button onClick={() => ask('Click the province to shell', (pid) => store.fire(u.id, pid))}>Shell</Button>}
        {busy && <Button kind="danger" onClick={() => { store.standDown(u.id); setMsg(null); }}>{u.order?.kind === 'RAID' ? 'Recall' : 'Cease fire'}</Button>}
      </div>
      {msg && <p className="text-th-label text-th-war">{msg}</p>}
    </div>
  );
}
