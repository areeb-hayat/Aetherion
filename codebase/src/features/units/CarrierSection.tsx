/** Carriers host squadrons; a squadron lands on a carrier with one click on the carrier's name (store/carriers). No lists to pick from:
 *  one button per carrier of ours that has room, and one to come home. */
import { useState } from 'react';
import { Button, Section } from '@/ui/kit';
import { useUnitStore } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { deploy, recall, hostedOn, wingCapacity } from '@/store/carriers';
import { unitName, type Unit } from '@/sim/units';
import { RADIUS_KM } from '@/config/air';
import { tell } from './orderMove';

export function CarrierSection({ unit: u }: { unit: Unit }) {
  useUnitStore((s) => s.rev);
  const [msg, setMsg] = useState('');
  const units = useUnitStore.getState().units;
  if (u.type === 'CARRIER') {
    const wing = hostedOn(units, u.id), cap = wingCapacity(u);
    return (
      <Section id="unit.wing" title="Air wing" summary={`${wing.length} of ${cap}`}>
        <p className="text-th-label text-th-muted">An air base at sea: it hosts up to {cap} squadron{cap === 1 ? '' : 's'} (more with newer hardware, fewer if the ship is hurt). A squadron on board strikes from where the carrier is.</p>
        {wing.map((s) => <Button key={s.id} className="mb-1 w-full" onClick={() => useUnitMarkerStore.getState().selectUnit(s.id)}>{unitName(s)}</Button>)}
      </Section>
    );
  }
  if (RADIUS_KM[u.type] === undefined || u.type === 'HELICOPTER') return null;
  const carriers = units.filter((c) => c.type === 'CARRIER' && c.nation === u.nation && c.strength > 0);
  if (!carriers.length && !u.carrier) return null;
  return (
    <Section id="unit.carrier" title="Carrier" summary={u.carrier ? 'on board' : undefined}>
      {u.carrier && <Button className="w-full" onClick={() => { const r = recall(u.id); setMsg(r.ok ? '' : r.reason ?? ''); }}>Come home to an air base</Button>}
      {carriers.filter((c) => c.id !== u.carrier).map((c) => {
        const cap = wingCapacity(c), have = hostedOn(units, c.id).length;
        return <Button key={c.id} className="mb-1 w-full text-left" disabled={have >= cap} onClick={() => { const r = deploy(u.id, c.id); if (r.ok) tell(`${unitName(u)} on ${unitName(c)}`, ''); else setMsg(r.reason ?? ''); }}>Land on {unitName(c)} <span className="text-th-muted">· {have} of {cap} places</span></Button>;
      })}
      {msg && <p role="alert" className="text-th-label text-th-war">{msg}</p>}
    </Section>
  );
}
