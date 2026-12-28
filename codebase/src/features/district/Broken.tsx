/** What is damaged, and the one button that puts it right (SPEC_CLEAR_PLAY 7). The same row stands on the card of the zone, of the province, of the base and of the building, on the map's mark and in the list beside the works. */
import { useState } from 'react';
import { CardFrame } from '@/features/hud/CardFrame';
import { Find, Paused } from '@/features/money/Money';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { money } from '@/lib/format';
import { openTopic, showPlace } from '@/store/askOrder';
import { useBuildingStore } from '@/store/buildings';
import { brokenAll, brokenAt, brokenIn, mendMany, mendOne, mendSum, type Broken } from '@/store/damage';
import { useSimStore } from '@/store/simStore';
import { useStockpiles } from '@/store/stockpiles';
import { useUIStore } from '@/store/uiStore';
import { order } from '@/store/undo';
import { useUnitStore } from '@/store/unitStore';
import { afterSays, priceSays, useWorks, type Price } from '@/store/works';
import { turnsText } from '@/lib/turnText';
import { useWorldStore } from '@/store/worldStore';
import { Button, Meter } from '@/ui/kit';

/** Everything a repair hangs on: a change in any of it draws the card anew. */
const watch = () => { useBuildingStore((s) => s.hurt); useBuildingStore((s) => s.ground); useUnitStore((s) => s.rev); useSimStore((s) => Math.floor(s.gameHours / 24)); useSimStore((s) => s.treasury); useStockpiles((s) => s.rev); useWorks((s) => s.jobs); };
/** "$26.1M a turn, 3 turns" */
export const priceTag = (p: Price): string => (p.turns === 1 ? `${money(p.cost)}, one turn` : `${money(p.money)} a turn, ${turnsText(p.turns)}`);
const verb = (b: Broken) => (b.anew ? 'Build it again' : 'Repair');
/** What is short, if that is why it cannot begin: with the button that solves it. */
function Solve({ b }: { b: Broken }) {
  if (!b.reason) return null;
  const good = (Object.keys(b.price.bag) as StockId[]).find((id) => b.reason!.toLowerCase().includes(STOCKS[id].label.toLowerCase()));
  return <div className="mt-1 flex flex-wrap items-center gap-1"><span className="text-th-label text-th-war">{b.reason}</span>{good ? <Find id={good} /> : /treasury|more than we have|costs/i.test(b.reason) ? <Button data-noorder onClick={() => openTopic('nation.debt')}>Get money</Button> : null}</div>;
}

/** One damaged thing. `named`: its name is written too (left out on its own card); `tick`: it can be picked with others. */
export function MendRow({ b, named = true, tick }: { b: Broken; named?: boolean; tick?: { on: boolean; set: (on: boolean) => void } }) {
  const [msg, setMsg] = useState('');
  return (
    <div data-testid="mend-row" data-key={b.key} className="border-t border-th-hair py-2 first:border-t-0">
      <div className="flex items-center gap-2">
        {tick && <input type="checkbox" className="h-5 w-5 shrink-0 accent-th-ink" aria-label={`Repair ${b.name} in ${b.place}`} disabled={!!b.mending || !!b.reason} checked={tick.on && !b.mending && !b.reason} onChange={(e) => tick.set(e.target.checked)} />}
        <span className="min-w-0 flex-1 leading-tight">
          {named && <b className="block text-th-row">{b.name}</b>}
          <span className={`block text-th-label ${b.mending ? 'text-th-muted' : 'text-th-war'}`}>{tick ? `${b.place}: ` : ''}{b.mending ? `under repair, ${turnsText(b.mending.turns)} left` : b.state}</span>
        </span>
        {!b.mending && <Button kind="primary" disabled={!!b.reason} title={b.reason ?? `${priceSays(b.price)} ${afterSays(b.price)}`} data-order={`${verb(b)}: ${b.name}`} onClick={() => { const r = order(`${verb(b)}: ${b.name.toLowerCase()} in ${b.place}`, () => mendOne(b.key)); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>{verb(b)}, {priceTag(b.price)}</Button>}
      </div>
      {b.mending && <Meter value={b.mending.part} />}
      {b.mending ? <Paused id={b.job} /> : <Solve b={b} />}
      {msg && <p role="alert" className="mt-1 text-th-label text-th-war">{msg}</p>}
    </div>
  );
}
/** The row of one thing, on its own card; nothing while it is whole. */
export function Mend({ pid, id }: { pid: number; id: string }) { watch(); const b = brokenAt(pid, id); return b ? <MendRow b={b} named={false} /> : null; }
/** Everything damaged in a province, or on one zone of it. */
export function MendHere({ pid, zone, skip }: { pid: number; zone?: number; /** What has its row on this card already. */ skip?: readonly string[] }) {
  watch();
  const list = brokenIn(pid).filter((b) => (zone === undefined || b.zone === zone) && !skip?.includes(b.key));
  return list.length ? <section data-testid="mend-here" className="mt-2 border-th border-th-line bg-th-header px-2">{list.map((b) => <MendRow key={b.key} b={b} />)}</section> : null;
}
/** Behind the map's mark: what is damaged in this province. */
export function BrokenCard({ pid }: { pid: number }) {
  watch();
  const list = brokenIn(pid), place = useWorldStore.getState().provinces.get(pid)?.name ?? '';
  return (
    <CardFrame title={`Damaged in ${place}`} onClose={() => useUIStore.setState({ thing: null })}>
      <div data-testid="broken-card">{list.length ? list.map((b) => <MendRow key={b.key} b={b} />) : <p className="text-th-row text-th-muted">Everything here stands whole again.</p>}</div>
      <Button data-noorder className="mt-2 w-full" onClick={() => showPlace(pid)}>See the province</Button>
    </CardFrame>
  );
}
/** Beside the works list: everything damaged in the country, the worst first. What is ticked is repaired at one price and one word. */
export function DamagedList() {
  watch();
  const [on, setOn] = useState<ReadonlySet<string>>(new Set()), [msg, setMsg] = useState(''), list = brokenAll();
  if (!list.length) return null;
  const can = list.filter((b) => !b.mending && !b.reason), picked = can.filter((b) => on.has(b.key)), sum = mendSum(picked), every = can.length > 0 && picked.length === can.length;
  return (
    <section data-testid="damaged-list" className="mb-3 border-th border-th-line p-2">
      <h3 className="flex items-center justify-between gap-2 text-th-title"><b>Damaged ({list.length})</b>{can.length > 1 && <Button data-noorder onClick={() => setOn(new Set(every ? [] : can.map((b) => b.key)))}>{every ? 'Tick none' : 'Tick all'}</Button>}</h3>
      {picked.length > 0 && <Button kind="primary" className="mt-2 w-full" data-order="Repair what is ticked" onClick={() => useUIStore.getState().setConfirm({ title: `Repair ${picked.length === 1 ? picked[0].name.toLowerCase() : `${picked.length} things`}`, detail: `${priceSays(sum)} ${afterSays(sum)}`, go: () => { const r = order(`Repair ${picked.length} thing${picked.length === 1 ? '' : 's'}`, () => mendMany(picked.map((b) => b.key))); setMsg(r.reason ?? ''); setOn(new Set()); } })}>Repair {picked.length}, {money(sum.money)} a turn</Button>}
      {msg && <p role="status" className="mt-1 text-th-label text-th-war">{msg}</p>}
      <div className="mt-1">{list.map((b) => <MendRow key={b.key} b={b} tick={{ on: on.has(b.key), set: (v) => setOn((s) => { const t = new Set(s); if (v) t.add(b.key); else t.delete(b.key); return t; }) }} />)}</div>
    </section>
  );
}
