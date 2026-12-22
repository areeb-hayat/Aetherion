/** What a launcher has loaded: every type it takes, how many we hold and how far each goes (store/silos). The ring on the map follows the pick. */
import { useState } from 'react';
import { MISSILES } from '@/config/armsDictionary';
import type { Unit } from '@/sim/units';
import { isSilo, loads, loadSilo } from '@/store/silos';
import { provincesReached } from '@/store/shields';
import { useUnitStore } from '@/store/unitStore';
import { useWarfare } from '@/store/warfare';

export function MissilePicker({ u }: { u: Unit }) {
  useWarfare((s) => s.stocks);
  const [msg, setMsg] = useState('');
  const list = loads(u).filter((x) => x.held > 0 || x.on);
  if (!list.length) return null;
  return (
    <div data-testid="missile-picker">
      <p className="text-th-label font-semibold">Fires</p>
      {list.map((x) => (
        <button key={x.id} aria-pressed={x.on} onClick={() => { const r = isSilo(u) ? loadSilo(u.id, x.id) : useUnitStore.getState().load(u.id, x.id); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}
          className={`flex min-h-8 w-full items-baseline justify-between gap-2 border-b border-th-hair px-1 text-left text-th-row ${x.on ? 'bg-th-action text-th-onAction' : 'hover:bg-th-header'}`}>
          <span className="min-w-0 flex-1">{MISSILES[x.id].short}{MISSILES[x.id].land ? '' : ', ships only'}</span>
          <span className="font-mono text-th-label tabular-nums">{x.held.toLocaleString('en-US')} held · {provincesReached(u.location, x.km)} in reach</span>
        </button>
      ))}
      {msg && <p role="alert" className="text-th-label text-th-war">{msg}</p>}
    </div>
  );
}
