/** One building, by itself: its picture, how it stands, what it brings each turn, and what can be done with it. A factory's whole work is here: what it makes, how many are ordered, how long each takes.
 *  (Owner, 2026-12-27: "when i make a missile factory, i can make however many missiles in it".) */
import { useState } from 'react';
import { Button, Meter } from '@/ui/kit';
import { money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { Shot, shotOfBuilding, shotOfNamed } from '@/features/living/Shot';
import { Works } from '@/features/district/BuildingsSection';
import { showPlace } from '@/store/askOrder';
import { developmentsAt, repair, useBuildingStore } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { realDays } from '@/sim/stockChannel';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { CardFrame } from './CardFrame';

const close = () => useUIStore.setState({ thing: null });
const STANDS = { intact: 'At work', building: 'Being built', repairing: 'Under repair', pillaged: 'Damaged: it gives nothing until it is repaired' } as const;

export function WorksCard({ pid, id, choose }: { pid: number; id: string; choose?: boolean }) {
  useBuildingStore((s) => s.sites); useBuildingStore((s) => s.hurt); useSimStore((s) => Math.floor(s.gameHours / 24));
  const [msg, setMsg] = useState(''), d = developmentsAt(pid).find((x) => x.id === id), place = useWorldStore.getState().provinces.get(pid)?.name ?? '', me = playerActor() ?? '';
  if (!d) return <CardFrame title={place} onClose={close}><p className="text-th-row">It no longer stands there.</p></CardFrame>;
  return (
    <CardFrame title={d.level ? `${d.kind}, level ${d.level}` : d.kind} onClose={close}>
      <div className="flex gap-3" data-testid="works-card">
        <Shot src={d.code ? shotOfBuilding(d.code) : shotOfNamed(d.kind)} className="h-24 w-32 shrink-0" />
        <div className="min-w-0 text-th-row">
          <button data-noorder onClick={() => showPlace(pid)} className="bg-transparent p-0 font-semibold hover:underline">{place}</button>
          <p className={d.state === 'pillaged' ? 'text-th-war' : ''}>{d.state === 'pillaged' && d.gone ? 'Destroyed: it has to be built again' : STANDS[d.state]}{d.daysLeft !== undefined ? `, ${turnWord(realDays(me, d.daysLeft))} left` : ''}</p>
          {(d.state === 'building' || d.state === 'repairing') && <Meter value={d.progress} />}
          {d.state === 'pillaged' && <Button className="mt-1" title={d.repairDays === undefined ? undefined : turnWord(d.repairDays)} onClick={() => { const r = repair(d.id); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>{d.gone ? 'Build it again' : 'Repair'} {money(d.repairCost ?? 0)}</Button>}
        </div>
      </div>
      {msg && <p role="status" className="mt-1 text-th-label text-th-war">{msg}</p>}
      <Works d={d} pid={pid} onSay={setMsg} choose={choose} />
    </CardFrame>
  );
}
