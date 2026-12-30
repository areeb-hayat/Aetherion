/** One building, by itself: its picture, how it stands, what it brings each turn, and what can be done with it. A factory's whole work is here: what it makes, how many are ordered, how long each takes.
 *  (Owner, 2026-12-27: "when i make a missile factory, i can make however many missiles in it".) */
import { HealthBar } from '@/ui/HealthBar';
import { HEALTH } from '@/config/health';
import { shownKind } from '@/config/buildings';
import { useState } from 'react';
import { order } from '@/store/undo';
import { useCamps } from '@/store/campState';
import { openPage } from '@/store/pages';
import { Button, Meter } from '@/ui/kit';
import { turnWord } from '@/lib/turnText';
import { Shot, shotOfBuilding, shotOfNamed } from '@/features/living/Shot';
import { Works } from '@/features/district/BuildingsSection';
import { showPlace } from '@/store/askOrder';
import { Mend } from '@/features/district/Broken';
import { cancelSite, developmentsAt, speedUp, useBuildingStore } from '@/store/buildings';
import { Paused } from '@/features/money/Money';
import { useSimStore } from '@/store/simStore';
import { powerSays } from '@/sim/powerChannel';
import { playerActor } from '@/store/diplomacyStore';
import { earnerOf } from '@/store/zoneHold';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { signOfKind } from '@/config/signs';
import { Painted } from '@/ui/icons/Painted';
import { CardFrame } from './CardFrame';

const close = () => useUIStore.setState({ thing: null });
const STANDS = { intact: 'At work', building: 'Being built', repairing: 'Under repair', pillaged: 'Badly damaged: it stands still until it is repaired' } as const, HURT = 'Damaged, but still at work';

export function WorksCard({ pid, id }: { pid: number; id: string }) {
  useBuildingStore((s) => s.sites); useBuildingStore((s) => s.hurt); useSimStore((s) => Math.floor(s.gameHours / 24));
  const [msg, setMsg] = useState(''), d = developmentsAt(pid).find((x) => x.id === id), place = useWorldStore.getState().provinces.get(pid)?.name ?? '';
  const slow = d?.code && d.state === 'intact' && earnerOf(pid, d.zone ?? undefined) === playerActor() ? powerSays(playerActor()!, d.code) : null;
  const report = (r: { ok: boolean; reason?: string }) => setMsg(r.ok ? '' : r.reason ?? 'Not possible');
  if (!d) return <CardFrame title={place} onClose={close}><p className="text-th-row">It no longer stands there.</p></CardFrame>;
  return (
    <CardFrame title={d.level ? `${shownKind(d.kind)}, level ${d.level}` : shownKind(d.kind)} icon={<Painted name={signOfKind(d.kind, d.code) ?? 'build'} size={32} />} onClose={close}>
      <div className="flex gap-3" data-testid="works-card">
        <Shot src={d.code ? shotOfBuilding(d.code) : shotOfNamed(d.kind)} className="h-24 w-32 shrink-0" />
        <div className="min-w-0 text-th-row">
          <button data-noorder onClick={() => showPlace(pid)} className="bg-transparent p-0 font-semibold hover:underline">{place}</button>
          <p className={d.state === 'pillaged' ? 'text-th-war' : ''}>{d.state === 'pillaged' && d.gone ? 'Destroyed: it has to be built again' : d.state === 'pillaged' && (d.health ?? 0) >= HEALTH.stops ? HURT : STANDS[d.state]}{d.daysLeft !== undefined ? `, ${turnWord(d.daysLeft)} left` : ''}</p>
          {(d.health ?? 1) < 1 && !d.gone && <HealthBar value={d.health ?? 0} />}{d.state === 'building' && <><Meter value={d.progress} /><Paused id={d.id} /></>}{d.state === 'intact' && <Paused id={d.id} />}{slow && <button data-noorder data-testid="works-power" onClick={() => useUIStore.getState().openSubject({ kind: 'grid', id: 'grid' })} className="bg-transparent p-0 text-left font-semibold text-th-war hover:underline">{slow}</button>}
        </div>
      </div>
      {d.state === 'building' && earnerOf(pid, d.zone ?? undefined) === playerActor() && <div className="mt-2 flex gap-2"><Button kind="primary" className="flex-1" onClick={() => report(order(`Speed up ${shownKind(d.kind).toLowerCase()} in ${place}`, () => speedUp(id)))}>Speed up</Button><Button className="flex-1" onClick={() => report(order(`Stop ${shownKind(d.kind).toLowerCase()} in ${place}`, () => cancelSite(id)))}>Stop, half back</Button></div>}
      {useCamps.getState().camps[id] && <Button className="mt-2 w-full" onClick={() => openPage({ kind: 'camps', at: id })}>How it is run</Button>}
      <Mend pid={pid} id={id} />
      {msg && <p role="status" className="mt-1 text-th-label text-th-war">{msg}</p>}
      <Works d={d} pid={pid} onSay={setMsg} />
    </CardFrame>
  );
}
