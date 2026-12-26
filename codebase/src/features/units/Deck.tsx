/** What stands on a carrier's deck: every squadron can be picked or sent ashore, and those near enough can be called aboard. A click on a gold zone sends all of them. */
import { Button, Section } from '@/ui/kit';
import { carrierClass } from '@/config/carriers';
import { NAVAL } from '@/config/naval';
import { distanceKm } from '@/sim/movement';
import { unitName, type Unit } from '@/sim/units';
import { UNIT_TYPES } from '@/config/units';
import { deckWhyNot, deploy, hostedOn, recall, wingCapacity } from '@/store/carriers';
import { foesOf } from '@/store/dealCase';
import { strikersPicked } from '@/store/clickStrike';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { tell } from './orderMove';

const act = (r: { ok: boolean; reason?: string }, did: string) => tell(r.ok ? did : 'Not possible', r.ok ? '' : r.reason ?? '', r.ok ? 'INFO' : 'HIGH');
export function Deck({ ship, ours }: { ship: Unit; ours: boolean }) {
  const units = useUnitStore((s) => s.units), aboard = hostedOn(units, ship.id), coming = units.filter((u) => u.order?.kind === 'TRANSFER' && u.order.deck === ship.id), cap = wingCapacity(ship), cls = carrierClass(ship.model);
  const near = ours && cap > aboard.length + coming.length ? units.filter((u) => u.nation === ship.nation && !u.carrier && cls.takes.includes(u.type) && !deckWhyNot(u, ship)).sort((a, b) => distanceKm(a.location, ship.location) - distanceKm(b.location, ship.location) || (a.id < b.id ? -1 : 1)).slice(0, 4) : [];
  const row = (u: Unit, sub: string, act_: React.ReactNode) => (
    <li key={u.id} className="flex items-center gap-2 border-b border-th-hair py-1 last:border-b-0">
      <button className="min-w-0 flex-1 text-left hover:underline" onClick={() => ours && useUnitMarkerStore.getState().selectUnit(u.id)}><b className="block truncate text-th-row">{unitName(u)}</b><span className="block text-th-label text-th-muted">{UNIT_TYPES[u.type].label}{sub}</span></button>{act_}
    </li>
  );
  return (
    <Section id="unit.deck" title="On its deck" picture="carrier" summary={`${aboard.length} of ${cls.places} places`} defaultOpen>
      <div data-testid="unit-wing">
        {ship.strength < NAVAL.damagedAt && <p className="text-th-label text-th-war">The flight deck is out: nothing can take off until the ship is mended.</p>}
        <ul>
          {aboard.map((u) => row(u, `, ${Math.round(u.strength * 100)}%`, ours && <Button disabled={!!u.order} title={u.order ? 'It is under orders' : 'To the nearest base it can reach'} onClick={() => act(recall(u.id), 'It flies ashore')}>Send ashore</Button>))}
          {coming.map((u) => row(u, ', on its way', null))}
          {near.map((u) => row(u, `, in ${useWorldStore.getState().provinces.get(u.location)?.name ?? '?'}`, <Button onClick={() => act(deploy(u.id, ship.id), 'It flies to the ship')}>Bring aboard</Button>))}
        </ul>
        {ours && !aboard.length && !coming.length && !near.length && <p className="text-th-label text-th-muted">{cls.takes.includes('FIGHTER') ? 'Its deck is empty, and no squadron near enough is free to fly to it.' : 'Its deck is empty. It takes helicopters and drones, and none is near enough.'}</p>}
        {ours && foesOf(ship.nation).length > 0 && strikersPicked().length > 0 && <p className="text-th-label"><b>Ready: click a gold zone</b> and its squadrons strike together.</p>}
        <p className="text-th-label text-th-muted">{cls.says} If it is sunk, everything aboard is lost.</p>
      </div>
    </Section>
  );
}
