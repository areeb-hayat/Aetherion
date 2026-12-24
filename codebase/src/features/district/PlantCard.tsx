/** A plant (what it makes, how many a turn, what that takes) and a missile silo (what is loaded, where it is aimed), inside the province card. store/plants and store/silos do the work. */
import { amountOf } from '@/lib/amount';
import { useState } from 'react';
import { Button } from '@/ui/kit';
import { money } from '@/lib/format';
import { MissilePicker } from '@/features/units/MissilePicker';
import { addLine, madeButton, plantView, setDesign, setKeep, usePlants } from '@/store/plants';
import { callOff, launcherById, reloadTurns } from '@/store/silos';
import { useDeals } from '@/store/dealState';
import { useStockpiles } from '@/store/stockpiles';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useWarfare } from '@/store/warfare';
import { useWorldStore } from '@/store/worldStore';

const n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('en-US');
const Row = ({ a, b }: { a: string; b: string }) => <li className="flex justify-between gap-2"><span>{a}</span><b>{b}</b></li>;

export function PlantCard({ id }: { id: string }) {
  usePlants((s) => s.lines); useDeals((s) => s.arms); useStockpiles((s) => s.rev); useWarfare((s) => s.stocks);
  const [msg, setMsg] = useState(''), [pick, setPick] = useState(false);
  const v = plantView(id);
  if (!v) return null;
  const ready = madeButton(v.design);
  const step = v.unit?.size ?? 50, some = !v.unit ? '50' : v.unit.size === 1 ? 'one' : `a ${v.unit.word}`;
  const did = (r: { ok: boolean; reason?: string }) => { setMsg(r.ok ? '' : r.reason ?? 'Not possible'); if (r.ok) setPick(false); };
  if (v.level === 0) return (
    <div className="mt-1 border-b border-th-hair py-3 text-th-label" data-testid="plant-card">
      <p role="status" className="text-th-muted">{v.growing ? `Growing into an arms plant: ${v.growing}.` : v.says}</p>
      {!v.growing && <Button className="mt-1" title="It goes on making ammunition, and makes weapons for the infantry as well" onClick={() => did(addLine(id))}>Grow it into an arms plant {money(v.growCost)}</Button>}
      {msg && <p role="alert" className="text-th-war">{msg}</p>}
    </div>
  );
  return (
    <div className="mt-1 border-b border-th-hair py-3 text-th-label" data-testid="plant-card">
      <p className="text-th-row font-semibold">{v.name}</p>
      <p role="status" className="text-th-muted">{v.says}</p>
      <ul className="mt-1">
        <Row a="Made a turn" b={v.perTurn > 0 && v.perTurn < 0.4 ? `one in ${Math.round(1 / v.perTurn)} turns` : n1(v.perTurn)} />
        <Row a="We hold" b={`${v.held.toLocaleString('en-US')} of ${v.keep.toLocaleString('en-US')} wanted`} />
        {v.owed > 0 && <Row a="Owed on orders" b={v.owed.toLocaleString('en-US')} />}
        <Row a="Lines" b={v.growing ? `${v.level}, one more in ${v.growing}` : `${v.level} of ${v.most}`} />
        <Row a="Cost a turn at full work" b={money(v.cost)} />
        {v.uses.map((x) => <Row key={x.label} a={x.label} b={`${amountOf(x.id, x.perTurn)} a turn`} />)}
      </ul>
      <div className="mt-1 flex flex-wrap gap-1">
        {ready && <Button kind="primary" title={ready.hint} onClick={() => setMsg(ready.run())}>{ready.label}</Button>}
        <Button onClick={() => setPick(!pick)}>{pick ? 'Keep making this' : 'Make something else'}</Button>
        <Button onClick={() => setKeep(id, Math.max(0, v.keep - step))} title="Hold fewer before it rests">Want {some} fewer</Button>
        <Button onClick={() => setKeep(id, v.keep + step)} title="Hold more before it rests">Want {some} more</Button>
        {!v.growing && v.level < v.most && <Button onClick={() => did(addLine(id))}>Add a line {money(v.growCost)}</Button>}
      </div>
      {pick && (
        <div className="mt-1">
          <p>Setting up a new design takes {v.tool.turns} turns and {money(v.tool.cost)}.</p>
          {v.designs.filter((d) => d.id !== v.design).map((d) => (
            <button key={d.id} disabled={!!d.why} onClick={() => did(setDesign(id, d.id))} className="flex min-h-8 w-full flex-col justify-center border-b border-th-hair text-left text-th-row disabled:text-th-muted enabled:hover:bg-th-header">
              {d.name}{d.why && <span className="text-th-label">{d.why}</span>}
            </button>
          ))}
        </div>
      )}
      {ready && <p className="text-th-muted">{ready.hint}.</p>}
      {msg && <p role="alert" className="text-th-war">{msg}</p>}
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
      {aimed && !target && <p>Click an enemy province inside the ring.</p>}
    </div>
  );
}
