/** What the picked unit can be told now, in words, on its card (S13): the same orders store/ring lists. Moving and attacking need no button: a click on a lit place is the order, and the bar at the bottom says so. */
import type { PaintedName } from '@/ui/icons/Painted';
import { useEffect, useState } from 'react';
import { ringOrders, type FanItem } from '@/store/ring';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { battleView, fallBackTo } from '@/store/battles';
import { showBattle, showPlace } from '@/store/askOrder';
import { Verbs, type Verb } from '@/features/hud/CardFrame';
import { Button } from '@/ui/kit';
import { domainOfType, type Unit } from '@/sim/units';
import { BLOCKADE } from '@/config/combatDictionary';
import { openPage } from '@/store/pages';
import { Painted } from '@/ui/icons/Painted';
import { span, tell } from './orderMove';
import { MISSION_LABEL } from '@/config/air';
import { useSimStore } from '@/store/simStore';

const SAYS: Record<string, string> = { pillage: 'Take what is there, once', raze: 'What becomes of the town and its people', aim: 'What it strikes first', fortify: 'Hold, give ground or dig in', port: 'Back to its harbour', landing: 'To an enemy coast or a port of ours', drop: 'Onto a place in reach of its base', mines: 'Close this water with mines', home: 'Back to its air base', deck: 'Fly from a carrier', halt: 'Stop where it is', off: 'Turn back from its task' };

const ORDER_ICON: Record<string, PaintedName> = { pillage: 'riot', raze: 'refugees', aim: 'aim', fortify: 'dig', landing: 'land', drop: 'drop', port: 'port', mines: 'mines', home: 'base', deck: 'carrier', halt: 'halt', off: 'halt' };
/** What it is doing now, in one line. */
export function unitDoing(u: Unit): string {
  const provinceName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?', gameHours = useSimStore.getState().gameHours;
  const order = u.order;
  const days = order && 'arrive' in order ? Math.max(0, (order.arrive - gameHours) / 24) : 0;
  return order?.kind === 'MOVE' ? `Marching to ${provinceName(order.path[order.path.length - 1])}: ${span(days)} left`
    : order?.kind === 'SAIL' ? `Sailing to ${provinceName(order.path[order.path.length - 1])}: ${span(days)} left`
    : order?.kind === 'LANDING' ? `${order.air ? 'In the air' : 'At sea'}, bound for ${provinceName(order.dest)}`
    : order?.kind === 'MISSION' ? `${MISSION_LABEL[order.mission]} over ${provinceName(order.target)}`
    : order?.kind === 'TRANSFER' && order.deck ? 'Flying to a carrier'
    : order?.kind === 'TRANSFER' ? `Moving to ${provinceName(order.dest)}: ${span(Math.max(0, (order.until - gameHours) / 24))} left`
    : order?.kind === 'EXERCISE' ? 'On exercise' : order?.kind === 'RAID' ? 'Raiding' : order?.kind === 'FIRE' ? 'Shelling'
    : `In ${provinceName(u.location)}`;
}

/** The orders a unit can take: a list on its full sheet, a row of small sheets on the table. */
export function UnitVerbs({ unit: u, row }: { unit: Unit; row?: boolean }) {
  const [fan, setFan] = useState<{ of: string; items: FanItem[] } | null>(null);
  useEffect(() => setFan(null), [u.id]);
  const land = domainOfType(u.type) === 'land', back = land ? fallBackTo(u.id) : null, fight = (land || domainOfType(u.type) === 'naval') && battleView(u.location) ? u.location : null;
  const list: Verb[] = ringOrders(u).map((o) => ({ icon: ORDER_ICON[o.id], label: o.label, sub: SAYS[o.id], why: o.enabled ? null : o.why ?? 'Not now', run: () => { if (o.fan) setFan(fan?.of === o.id ? null : { of: o.id, items: o.fan() }); else { setFan(null); o.run?.(); } } }));
  if (fight !== null) list.unshift({ icon: 'war', label: 'See the battle', sub: 'Who is winning, who can help', main: true, run: () => showBattle(fight) });
  if (land && (fight !== null || u.strength < 0.6)) list.push({ icon: 'expel', label: 'Withdraw', sub: 'To the next province of ours', why: back === null ? 'Nowhere to fall back to' : null, run: () => { const r = useUnitStore.getState().move(u.id, back!); tell(r.ok ? `Falling back to ${useWorldStore.getState().provinces.get(back!)?.name}` : r.reason ?? 'Not possible', '', r.ok ? 'INFO' : 'HIGH'); } });
  if (BLOCKADE.worth[u.type]) list.push({ icon: 'borderShut', label: 'Blockade', sub: 'Shut a port or a strait', run: () => (useWorldStore.getState().provinces.get(u.location)?.isSea ? showPlace(u.location) : useUIStore.getState().openTopic('army.sea')) });
  if (u.type === 'CARRIER') list.unshift({ icon: 'carrier', label: 'Its deck', sub: 'Who is aboard, who could come', main: true, run: () => openPage({ kind: 'carrier', id: u.id }) });
  list.push({ icon: 'money', label: 'Let it go', sub: 'Sell, scrap or reserve', run: () => openPage({ kind: 'letgo', ids: [u.id] }) });
  if (row) return (
    <div data-testid="unit-verbs" className="felt-run hud-run">
      {fan ? <>
        {fan.items.map((f) => <button key={f.id} data-plain className="paper sheet-press verb" onClick={() => { setFan(null); f.run(); }}><b>{f.label}</b></button>)}
        <button data-noorder data-plain className="paper sheet-press verb" onClick={() => setFan(null)}><b>Back</b><span>Every order</span></button>
      </> : list.map((v) => <button key={v.label} data-plain aria-disabled={!!v.why} title={v.why ?? v.sub} onClick={v.why ? undefined : v.run} className={`paper sheet-press verb ${v.why ? 'tile-off' : ''} ${v.main ? 'verb-main' : ''}`}>{v.icon && <Painted name={v.icon} size={32} />}<b>{v.label}</b><span>{v.why ?? v.sub}</span></button>)}
    </div>
  );
  return (
    <div data-testid="unit-verbs" className="space-y-2">
      <Verbs list={list} />
      {fan && <div data-testid="verb-choices" className="flex flex-wrap gap-1 border-b border-th-hair py-3">{fan.items.map((f) => <Button key={f.id} onClick={() => { setFan(null); f.run(); }}>{f.label}</Button>)}</div>}
    </div>
  );
}
