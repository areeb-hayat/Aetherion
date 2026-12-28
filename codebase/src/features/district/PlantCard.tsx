/** A plant (what it makes, how many a turn, what that takes) and a missile silo (what is loaded, where it is aimed), inside the province card. store/plants and store/silos do the work. */
import { amountOf } from '@/lib/amount';
import { useState } from 'react';
import { Button, Meter } from '@/ui/kit';
import { money } from '@/lib/format';
import { MissilePicker } from '@/features/units/MissilePicker';
import { purposeOf } from '@/config/purpose';
import { STAGES as NUKE_STAGES } from '@/config/nuclear';
import { useNuclearStore } from '@/store/nuclearStore';
import { atomPace, atomPlaces, atomWaits } from '@/store/atom';
import { showPath } from '@/store/askOrder';
import { Paused } from '@/features/money/Money';
import { forcesOf } from '@/sim/military';
import { yearsWord } from '@/lib/turnText';
import { TURNS_A_YEAR } from '@/store/dealCase';
import { playerActor } from '@/store/diplomacyStore';
import { addLine, madeButton, orderMissiles, plantView, setBomb, setDesign, setKeep, setStudy, usePlants } from '@/store/plants';
import { callOff, launcherById, reloadTurns } from '@/store/silos';
import { useDeals } from '@/store/dealState';
import { useStockpiles } from '@/store/stockpiles';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useWarfare } from '@/store/warfare';
import { useWorldStore } from '@/store/worldStore';

const n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('en-US');
const Row = ({ a, b }: { a: string; b: string }) => <li className="flex justify-between gap-2"><span>{a}</span><b>{b}</b></li>;

export function PlantCard({ id, choose = false }: { id: string; /** It opens on what else it could make. */ choose?: boolean }) {
  usePlants((s) => s.lines); usePlants((s) => s.studies); usePlants((s) => s.made); useDeals((s) => s.arms); useStockpiles((s) => s.rev); useWarfare((s) => s.stocks);
  const [msg, setMsg] = useState(''), [pick, setPick] = useState(choose), [study, setStudyOpen] = useState(false), [home, setHome] = useState(false);
  const v = plantView(id);
  if (!v) return null;
  const ready = madeButton(v.design);
  const step = v.unit?.size ?? 50, some = !v.unit ? '50' : v.unit.size === 1 ? 'one' : `a ${v.unit.word}`;
  const did = (r: { ok: boolean; reason?: string }) => { setMsg(r.ok ? '' : r.reason ?? 'Not possible'); if (r.ok) { setPick(false); setStudyOpen(false); setHome(false); } };
  if (v.level === 0) return (
    <div className="mt-1 border-b border-th-hair py-3 text-th-label" data-testid="plant-card">
      <p role="status" className="text-th-muted">{v.growing ? `Growing into a weapons factory: ${v.growing}.` : v.says}</p>
      {!v.growing && <Button className="mt-1" title="It goes on making ammunition, and makes weapons for the infantry as well" onClick={() => did(addLine(id))}>Grow it into a weapons factory {money(v.growCost)}</Button>}
      {msg && <p role="alert" className="text-th-war">{msg}</p>}
    </div>
  );
  return (
    <div className="mt-1 border-b border-th-hair py-3 text-th-label" data-testid="plant-card">
      <p className="text-th-row font-semibold">{v.name}</p>
      <p className="text-th-label">{purposeOf(v.design)}</p>
      <p role="status" className="text-th-muted">{v.says}</p>
      <Paused id={`line:${id}`} />{v.growing && <Paused id={`grow:${id}`} />}<Paused id={`tool:${id}`} />
      {v.study && (
        <div className="mt-1 bg-th-header p-2" data-testid="plant-study">
          <p className="flex justify-between gap-2 text-th-row"><b>Working on: {v.study.name}</b><span className="shrink-0">{v.study.left} turn{v.study.left === 1 ? '' : 's'} left</span></p>
          <Meter value={v.study.done} />
          <p className="mt-1">{money(v.study.cost)} a turn{v.study.uses.length ? `, and ${v.study.uses.map((x) => `${amountOf(x.id, x.perTurn)} of ${x.label.toLowerCase()}`).join(', ')}` : ''}.{v.study.others > 0 ? ` ${v.study.others} more of our factories work${v.study.others === 1 ? 's' : ''} on it.` : ''}</p>
          <Button className="mt-1" title="What was done so far is kept" onClick={() => did(setStudy(id, null))}>Stop and make things again</Button>
        </div>
      )}
      {v.bomb && (
        <div className="mt-1 bg-th-header p-2" data-testid="plant-bomb">
          <p>{v.bomb.on ? (v.bomb.made ? 'It builds nuclear warheads, about one in ten turns.' : 'It fits our nuclear warhead to a missile. The army screen shows how far it is.') : v.bomb.made ? 'It can build nuclear warheads instead of missiles.' : 'Our nuclear warhead needs a missile to carry it. This factory can work on that.'}</p>
          <Button className="mt-1" onClick={() => did(setBomb(id, !v.bomb!.on))}>{v.bomb.on ? 'Go back to missiles' : v.bomb.made ? 'Build nuclear warheads' : 'Work on the nuclear warhead'}</Button>
        </div>
      )}
      {!v.study && !v.bomb?.on && <ul className="mt-1">
        <Row a="Made a turn" b={v.perTurn > 0 && v.perTurn < 0.4 ? `one in ${Math.round(1 / v.perTurn)} turns` : n1(v.perTurn)} />
        <Row a="We hold" b={v.order ? v.held.toLocaleString('en-US') : `${v.held.toLocaleString('en-US')} of ${v.keep.toLocaleString('en-US')} wanted`} />
        {v.owed > 0 && <Row a="Owed on orders" b={v.owed.toLocaleString('en-US')} />}
        <Row a="Lines" b={v.growing ? `${v.level}, one more in ${v.growing}` : `${v.level} of ${v.most}`} />
        <Row a="Cost a turn" b={money(v.cost)} />
        {v.uses.map((x) => <Row key={x.label} a={x.label} b={`${amountOf(x.id, x.perTurn)} a turn`} />)}
      </ul>}
      {v.order && !v.study && !v.bomb?.on && (
        <div className="mt-2 border-th border-th-line bg-th-header p-2" data-testid="missile-order">
          <p className="flex items-baseline justify-between gap-2 text-th-row"><b>{v.order.n === null ? 'Makes them without end' : v.order.n === 0 ? 'Nothing ordered' : `${v.order.done} of ${v.order.n} made`}</b><span className="shrink-0">{v.order.turns !== null && v.order.n ? `done in ${v.order.turns} turn${v.order.turns === 1 ? '' : 's'}` : v.perTurn > 0 ? `+${n1(v.perTurn)} a turn` : ''}</span></p>
          {v.order.n !== null && v.order.n > 0 && <Meter value={v.order.done / v.order.n} />}
          <div className="mt-2 flex flex-wrap gap-1">
            {[5, 20, 100].map((n) => <Button key={n} title={`${money(n * v.each)}`} onClick={() => orderMissiles(id, n)}>{v.order!.n ? `${n} more` : `Make ${n}`}</Button>)}
            {v.order.n !== null && <Button onClick={() => orderMissiles(id, null)}>Without end</Button>}
            {v.order.n !== 0 && <Button onClick={() => orderMissiles(id, 0)}>Stop</Button>}
          </div>
        </div>
      )}
      <div className="mt-1 flex flex-wrap gap-1">
        {v.waiting > 0 && v.homes.length > 1 && <Button onClick={() => setHome(!home)}>{home ? 'Close' : 'Choose their home'}</Button>}
        {!v.study && v.studies.length > 0 && <Button onClick={() => { setStudyOpen(!study); setPick(false); }} title="It makes nothing meanwhile. What it finds out, all our factories know">{study ? 'Close' : 'Work on something new'}</Button>}
        {ready && <Button kind="primary" title={ready.hint} onClick={() => setMsg(ready.run())}>{ready.label}</Button>}
        <Button onClick={() => setPick(!pick)}>{pick ? 'Keep making this' : 'Make something else'}</Button>
        {!v.order && <Button onClick={() => setKeep(id, Math.max(0, v.keep - step))} title="Hold fewer before it rests">Want {some} fewer</Button>}
        {!v.order && <Button onClick={() => setKeep(id, v.keep + step)} title="Hold more before it rests">Want {some} more</Button>}
        {!v.growing && v.level < v.most && <Button onClick={() => did(addLine(id))}>Add a line {money(v.growCost)}</Button>}
      </div>
      {home && (
        <div className="mt-1" data-testid="plant-homes">
          <p>Where shall they live?</p>
          {v.homes.slice(0, 8).map((h) => <button key={h.pid} onClick={() => did(h.run())} className="flex min-h-8 w-full items-center justify-between border-b border-th-hair text-left text-th-row hover:bg-th-header"><span>{h.name}</span><span className="text-th-label text-th-muted">{h.free} free</span></button>)}
        </div>
      )}
      {study && !v.study && (
        <div className="mt-1" data-testid="plant-studies">
          <p>It makes nothing meanwhile. What it finds out, all our factories know. Two at it are twice as fast.</p>
          {v.studies.map((x) => (
            <button key={x.id} disabled={!!x.why} onClick={() => did(setStudy(id, x.id))} className="flex min-h-8 w-full flex-col justify-center border-b border-th-hair py-1 text-left text-th-row disabled:text-th-muted enabled:hover:bg-th-header">
              <span className="flex justify-between gap-2"><span>{x.name}</span>{!x.why && <span className="shrink-0 text-th-label">{x.left} turns, {money(x.cost)} a turn</span>}</span><span className="text-th-label">{x.why ?? x.says}</span>
            </button>
          ))}
        </div>
      )}
      {pick && (
        <div className="mt-1">
          <p>Setting up a new design takes {v.tool.turns} turns and {money(v.tool.cost)}.</p>
          {v.designs.filter((d) => d.id !== v.design).map((d) => (
            <button key={d.id} disabled={!!d.why} onClick={() => did(setDesign(id, d.id))} className="flex min-h-8 w-full flex-col justify-center border-b border-th-hair text-left text-th-row disabled:text-th-muted enabled:hover:bg-th-header">
              <span className="flex justify-between gap-2"><span>{d.name}</span>{!d.why && <span className="shrink-0 text-th-label">{d.perTurn >= 1 ? `${n1(d.perTurn)} a turn` : `one in ${Math.round(1 / d.perTurn)} turns`}, {money(d.cost)} each</span>}</span><span className="text-th-label">{d.why ?? purposeOf(d.id)}{v.order && !d.why ? ` We hold ${d.held}.` : ''}</span>
            </button>
          ))}
        </div>
      )}
      {ready && <p className="text-th-muted">{ready.hint}.</p>}
      {msg && <p role="alert" className="text-th-war">{msg}</p>}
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
