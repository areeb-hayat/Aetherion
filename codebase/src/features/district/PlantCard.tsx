/** A plant (what it makes, how many a turn, what that takes) and a missile silo (what is loaded, where it is aimed), inside the province card. store/plants and store/silos do the work. */
import { useState } from 'react';
import { Button, Meter } from '@/ui/kit';
import { money } from '@/lib/format';
import { MissilePicker } from '@/features/units/MissilePicker';
import { STAGES as NUKE_STAGES } from '@/config/nuclear';
import { useNuclearStore } from '@/store/nuclearStore';
import { atomPace, atomPlaces, atomWaits } from '@/store/atom';
import { showPath } from '@/store/askOrder';
import { Paused } from '@/features/money/Money';
import { forcesOf } from '@/sim/military';
import { yearsWord } from '@/lib/turnText';
import { TURNS_A_YEAR } from '@/store/dealCase';
import { playerActor } from '@/store/diplomacyStore';
import { plantView, usePlants } from '@/store/plants';
import { doing, restOf } from '@/store/factoryBoard';
import { openFactory } from '@/store/factoryOpen';
import '@/features/factory/factory.css';
import { callOff, launcherById, reloadTurns } from '@/store/silos';
import { useStockpiles } from '@/store/stockpiles';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useWarfare } from '@/store/warfare';
import { useWorldStore } from '@/store/worldStore';

/** A factory on its building's card: what it does now, and the way to its board (features/factory). */
export function PlantCard({ id }: { id: string }) {
  usePlants((s) => s.lines); usePlants((s) => s.studies); useStockpiles((s) => s.rev);
  const v = plantView(id); if (!v) return null;
  const now = doing(id), rest = restOf(id);
  return (
    <div className="mt-1 border-b border-th-hair py-3 text-th-label" data-testid="plant-card">
      <p className="text-th-row font-semibold">{now.word}{now.what ? `: ${now.what}` : ''}</p>
      {v.bar && v.level > 0 && <><Meter value={v.bar.share} /><p>{v.bar.done} of {v.bar.all} turns done</p></>}
      {rest && <p role="status" className="text-th-muted">{rest.says}</p>}
      <Paused id={`line:${id}`} />{v.growing && <Paused id={`grow:${id}`} />}<Paused id={`tool:${id}`} />
      <button data-noorder data-plain data-testid="open-factory" className="fac-go mt-2 w-full" onClick={() => openFactory(id)}>Open the factory</button>
    </div>
  );
}

/** A nuclear power station of ours: where the way to a nuclear weapon begins. */
export function StationCard() {
  const me = playerActor(), p = useNuclearStore((s) => (me ? s.programmes[me] : undefined)), [msg, setMsg] = useState('');
  useNuclearStore((s) => s.rev);
  if (!me || (!p && forcesOf(me).warheads > 0)) return null;
  const nuc = useNuclearStore.getState(), can = nuc.canStart(), n = p ? atomPace(me, p.stage) : 0, at = p ? atomPlaces(me, p.stage) : 0, waits = p && !p.halted ? atomWaits(me, p.stage) : null;
  return (
    <div className="mt-1 border-b border-th-hair py-3 text-th-label" data-testid="station-card">
      {!p ? <>
        <p>Its scientists can work out a nuclear weapon. Spies will find it out in time: expect sanctions and threats.</p>
        <Button className="mt-1" disabled={!can.ok} title={can.reason} onClick={() => { const r = nuc.start(); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>Work on a nuclear weapon {money(nuc.costPerYear(me) / TURNS_A_YEAR)} a turn</Button>
        {!can.ok && <p className="text-th-muted">{can.reason}</p>}
      </> : p.stage <= 2 ? <>
        <p className="flex justify-between gap-2 text-th-row"><b>{NUKE_STAGES[p.stage].label}</b><span>{p.halted ? 'halted' : n ? `${yearsWord(((1 - p.progress) * NUKE_STAGES[p.stage].years) / n)} left` : 'stands still'}</span></p>
        <Meter value={p.progress} />
        <p>{NUKE_STAGES[p.stage].about} {waits ?? (at > 1 ? `${at} of our stations work on it.` : 'A second station would make it twice as fast.')}</p>
        <Button className="mt-1" onClick={() => nuc.setHalted(!p.halted)}>{p.halted ? 'Go on' : 'Halt the work'}</Button>
      </> : <p>The scientists are done. The work goes on in a missile factory.</p>}
      {msg && <p role="alert" className="text-th-war">{msg}</p>}
      <Button className="mt-1" onClick={() => showPath('NUKE')}>Every step to the bomb</Button>
    </div>
  );
}

export function SiloCard({ site }: { site: string }) {
  useWarfare((s) => s.silos);
  const id = `silo:${site}`, u = launcherById(id), aimed = useUnitMarkerStore((s) => s.selectedUnit) === id;
  if (!u) return <p className="mt-1 text-th-label text-th-war">Out of action.</p>;
  const target = u.order?.kind === 'MISSION' ? useWorldStore.getState().provinces.get(u.order.target)?.name : undefined, wait = reloadTurns(id);
  return (
    <div className="mt-1 border-b border-th-hair py-3 text-th-label" data-testid="silo-card">
      <p role="status" className="text-th-row font-semibold">{target ? `Aimed at ${target}` : wait > 0 ? `Reloading: ${wait} turn${wait === 1 ? '' : 's'}` : 'Ready to fire'}</p>
      {!target && <MissilePicker u={u} />}
      <div className="mt-1">
        {target ? <Button onClick={() => callOff(id)}>Call it off</Button>
          : <Button disabled={wait > 0} onClick={() => useUnitMarkerStore.getState().selectUnit(aimed ? null : id)}>{aimed ? 'Stop aiming' : 'Aim'}</Button>}
      </div>
      {aimed && !target && <p>Click a gold zone: the bar says what would happen before it fires.</p>}
    </div>
  );
}
