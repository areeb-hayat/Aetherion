/** Recruiting happens at a base: brigades at an army base (academy), squadrons,
 *  missiles, drones and satellites at an air base, ships at a naval yard. */
import { useState } from 'react';
import { Button, Tile } from '@/ui/kit';
import { IsoModel } from '@/features/units3d/iso';
import { assetByCode } from '@/features/units3d/catalog';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { recruitOptions } from '@/store/recruit';
import { RAISED_AT, INSTALLATION_LABEL } from '@/config/installations';
import type { Domain as UnitDomain } from '@/config/units';
import { money } from '@/lib/format';

export function RecruitHere({ pid }: { pid: number }) {
  useUnitStore((s) => s.rev);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const [msg, setMsg] = useState('');
  const store = useUnitStore.getState();
  const me = playerActor();
  if (!me) return null;
  const bases = store.installations.filter((i) => i.nation === me && i.province === pid);
  const all = recruitOptions(me);
  return (
    <div className="space-y-1.5">
      {bases.map((b) => {
        const options = all.filter((o) => RAISED_AT[o.domain as UnitDomain] === b.kind).sort((x, y) => Number(y.ok) - Number(x.ok));
        const forming = store.units.filter((u) => u.nation === me && u.location === pid && u.order?.kind === 'FORMING' && options.some((o) => o.type === u.type));
        return (
          <div key={b.id}>
            <p className="text-th-row"><b>{INSTALLATION_LABEL[b.kind]}</b> <span className="text-th-muted">{store.occupancy(b)} of {store.capacity(b)} places used</span></p>
            {forming.length > 0 && <p className="text-th-label text-th-muted">Forming now: {forming.length}. See Build, Construction.</p>}
            <div className="grid grid-cols-3 gap-1">
              {options.map((o) => {
                const parts = assetByCode.get(o.code)?.parts;
                return (
                  <Tile key={o.code} name={o.name} art={parts ? <IsoModel parts={parts} size={72} scale={0.6} /> : undefined}
                    meta={`${money(o.cost)} · ${Math.round(o.months)} mo`} locked={o.ok ? undefined : o.reason}
                    onClick={() => { const r = store.raise(o.type, pid, o.code); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }} />
                );
              })}
            </div>
          </div>
        );
      })}
      {msg && <p role="alert" className="text-th-label text-th-war">{msg}</p>}
      {!bases.some((b) => b.kind === 'ACADEMY') && (
        <Button className="w-full" onClick={() => { const r = store.buildAcademy(pid); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>
          Found an army base here ({money(store.academyCost(pid))})
        </Button>
      )}
    </div>
  );
}

/** Every base of ours, one click from recruiting at it. */
export function BaseList({ onOpen }: { onOpen: (pid: number) => void }) {
  useUnitStore((s) => s.rev);
  const store = useUnitStore.getState();
  const me = playerActor();
  const provinces = useWorldStore.getState().provinces;
  const bases = store.installations.filter((i) => i.nation === me && controllerOf(i.province) === me); // recruiting is at home only
  return (
    <>
      <p className="text-th-label text-th-muted">Units are recruited at bases. Pick one:</p>
      {(['ACADEMY', 'AIR_BASE', 'NAVAL_YARD'] as const).map((kind) => (
        <div key={kind} className="mt-1">
          <p className="text-th-label font-semibold">{INSTALLATION_LABEL[kind]}s</p>
          {bases.filter((b) => b.kind === kind).map((b) => (
            <button key={b.id} className="flex min-h-9 w-full items-center gap-2 border-b border-th-hair text-left text-th-row hover:bg-th-header" onClick={() => onOpen(b.province)}>
              <span className="min-w-0 flex-1 truncate">{provinces.get(b.province)?.name}</span>
              <span className="text-th-label text-th-muted">{store.occupancy(b)}/{store.capacity(b)}</span>
            </button>
          ))}
        </div>
      ))}
    </>
  );
}
