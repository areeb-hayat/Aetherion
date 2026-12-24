/** What the picked unit can be told now, in words, on its card (S13): the same orders store/ring lists. Moving and attacking need no button: a click on a gold place is the order. */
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
import { tell } from './orderMove';

const SAYS: Record<string, string> = { aim: 'What it strikes first', fortify: 'Hold, give ground or dig in', port: 'Back to its harbour', landing: 'To an enemy coast or a port of ours', drop: 'Onto a place in reach of its base', mines: 'Close this water with mines', patrol: 'Guard the sky over a place', home: 'Back to its air base', deck: 'Fly from a carrier', halt: 'Stop where it is', off: 'Turn back from its task' };

const ORDER_ICON: Record<string, PaintedName> = { aim: 'aim', fortify: 'dig', landing: 'land', drop: 'drop', port: 'port', mines: 'mines', patrol: 'patrol', home: 'base', deck: 'carrier', halt: 'halt', off: 'halt' };
export function UnitVerbs({ unit: u }: { unit: Unit }) {
  const [fan, setFan] = useState<{ of: string; items: FanItem[] } | null>(null);
  useEffect(() => setFan(null), [u.id]);
  const land = domainOfType(u.type) === 'land', back = land ? fallBackTo(u.id) : null, fight = land && battleView(u.location) ? u.location : null;
  const list: Verb[] = ringOrders(u).map((o) => ({ icon: ORDER_ICON[o.id], label: o.label, sub: SAYS[o.id], why: o.enabled ? null : o.why ?? 'Not now', run: () => { if (o.fan) setFan(fan?.of === o.id ? null : { of: o.id, items: o.fan() }); else { setFan(null); o.run?.(); } } }));
  if (fight !== null) list.unshift({ icon: 'war', label: 'See the battle', sub: 'Who is winning, who can help', main: true, run: () => showBattle(fight) });
  if (land && (fight !== null || u.strength < 0.6)) list.push({ icon: 'expel', label: 'Withdraw', sub: 'To the next province of ours', why: back === null ? 'Nowhere to fall back to' : null, run: () => { const r = useUnitStore.getState().move(u.id, back!); tell(r.ok ? `Falling back to ${useWorldStore.getState().provinces.get(back!)?.name}` : r.reason ?? 'Not possible', '', r.ok ? 'INFO' : 'HIGH'); } });
  if (BLOCKADE.worth[u.type]) list.push({ icon: 'borderShut', label: 'Blockade', sub: 'Shut a port or a strait', run: () => (useWorldStore.getState().provinces.get(u.location)?.isSea ? showPlace(u.location) : useUIStore.getState().openTopic('army.sea')) });
  return (
    <div data-testid="unit-verbs" className="space-y-2">
      <p className="text-th-label">{land ? 'To move or attack, click a gold place on the map.' : domainOfType(u.type) === 'naval' ? 'To sail or shell, click a gold place on the map.' : 'To strike or change base, click a gold place on the map.'}</p>
      <Verbs list={list} />
      {fan && <div data-testid="verb-choices" className="flex flex-wrap gap-1 border-b border-th-hair py-3">{fan.items.map((f) => <Button key={f.id} className="min-h-9" onClick={() => { setFan(null); f.run(); }}>{f.label}</Button>)}</div>}
    </div>
  );
}
