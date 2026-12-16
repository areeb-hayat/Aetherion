/** DEV ONLY (add ?fx to the address): play any effect on the selected province,
 *  or on our capital. */
import { useState } from 'react';
import { capitalProvinceOf } from '@/sim/territory';
import { useSessionStore } from '@/store/sessionStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Button } from '@/ui/kit';
import { FX_TYPES, useFxStore, type Fx } from './fxStore';
import { playFx } from './useFxFeed';

export function FxDevPanel() {
  const [outcome, setOutcome] = useState<Fx['outcome']>('hit');
  const selected = useUIStore((s) => s.selectedProvinceId);
  const me = useSessionStore((s) => s.playerNation) ?? '';
  const pid = selected ?? capitalProvinceOf(me);
  const province = pid == null ? undefined : useWorldStore.getState().provinces.get(pid);
  return (
    <div data-hud className="pointer-events-auto absolute right-3 top-16 z-50 flex w-40 flex-col gap-1 border-th border-th-ink bg-th-panel p-2 text-th-label text-th-ink">
      <b>Effects (dev)</b>
      <span className="text-th-muted">on {province?.name ?? 'nothing'}</span>
      <select value={outcome} onChange={(e) => setOutcome(e.target.value as Fx['outcome'])} className="border-th border-th-ink bg-th-panel">
        {['hit', 'miss', 'intercepted', 'repelled', 'taken'].map((o) => <option key={o}>{o}</option>)}
      </select>
      {FX_TYPES.map((t) => <Button key={t} onClick={() => pid != null && playFx(t, pid, me, province?.nationId === me ? (me === 'DEU' ? 'ITA' : 'DEU') : province?.nationId ?? me, outcome)}>{t}</Button>)}
      <Button onClick={() => useFxStore.getState().clear()}>Clear</Button>
    </div>
  );
}
