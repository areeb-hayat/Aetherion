/** A carrier from above (docs/SPEC_DOMINATION.md 7.4): what stands on its deck, and the squadrons that could come. Drag one aboard, or click it. */
import { useState, type DragEvent, type ReactNode } from 'react';
import { carrierClass } from '@/config/carriers';
import { NAVAL } from '@/config/naval';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { shotOfUnit, Shot } from '@/features/living/Shot';
import { distanceKm } from '@/sim/movement';
import { unitName, type Unit } from '@/sim/units';
import { deckWhyNot, deploy, hostedOn, recall, wingCapacity } from '@/store/carriers';
import { closePage } from '@/store/pages';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { whatIs } from '@/store/usedMarket';
import { Sheet } from './PageHost';

const TAKES: Partial<Record<UnitType, string>> = { FIGHTER: 'fighters', STRIKE: 'attack jets', HELICOPTER: 'helicopters', DRONE_STRIKE: 'drones' };
const placeOf = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'the sea';
/** A unit as a card: its picture, its name, what it flies or drives, how strong it is and where. */
export function UnitTile({ u, says, on, off, onClick, onDragStart, children }: { u: Unit; says?: ReactNode; on?: boolean; off?: boolean; onClick?: () => void; onDragStart?: (e: DragEvent) => void; children?: ReactNode }) {
  const s = u.order?.kind === 'FORMING' ? u.order.back ?? 1 : u.strength;
  return (
    <div className={`unit-tile ${on ? 'is-on' : ''} ${off ? 'is-off' : ''}`} data-unit={u.id} draggable={!!onDragStart} onDragStart={onDragStart}>
      <button data-plain type="button" disabled={!onClick} onClick={onClick} aria-pressed={on} title={unitName(u)}>
        <Shot src={shotOfUnit(u)} className="unit-tile-shot" /><b>{unitName(u)}</b><small>{whatIs(u)}</small>
        <span className="unit-bar" role="meter" aria-label="Strength" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s * 100)}><i style={{ width: `${s * 100}%` }} className={s > 0.6 ? 'bg-th-good' : s > 0.3 ? 'bg-th-action' : 'bg-th-war'} /></span>
        {says && <small className={off ? 'text-th-war' : ''}>{says}</small>}
      </button>{children}
    </div>
  );
}
/** The deck from above, for one to four squadrons. */
function DeckArt({ ramp }: { ramp: boolean }) {
  return (
    <svg viewBox="0 0 1000 330" preserveAspectRatio="none" aria-hidden="true" className="deck-art">
      <rect width={1000} height={330} fill="#6f9fb0" /><path d="M0 60q60 14 120 0t120 0t120 0t120 0t120 0t120 0t120 0t160 0M0 290q60 14 120 0t120 0t120 0t120 0t120 0t120 0t120 0t160 0" fill="none" stroke="#a9cbd4" strokeWidth={3} />
      <path d={`M26 96L70 44H860L${ramp ? 972 : 950} ${ramp ? 120 : 92}V${ramp ? 210 : 226}L880 288H92L26 236Z`} fill="#4c4a47" stroke="#231d18" strokeWidth={5} />
      <path d="M60 262L880 132" stroke="#fff6dc" strokeWidth={4} strokeDasharray="34 20" /><path d="M60 236L870 106M90 286L900 158" stroke="#fff6dc" strokeWidth={2.5} />
      <path d="M560 270h120v34h-120z" fill="#8a8175" stroke="#231d18" strokeWidth={4} /><path d="M588 278h26v18h-26zM630 278h34v18h-34z" fill="#d9a23b" stroke="#231d18" strokeWidth={2} />
    </svg>
  );
}
export function CarrierPage({ id }: { id: string }) {
  const units = useUnitStore((s) => s.units), ship = units.find((u) => u.id === id), [msg, setMsg] = useState(''), [over, setOver] = useState(false);
  if (!ship) return <Sheet title="Aircraft carrier"><p className="text-th-war">It is lost.</p></Sheet>;
  const cls = carrierClass(ship.model), cap = wingCapacity(ship), aboard = hostedOn(units, id), coming = units.filter((u) => u.order?.kind === 'TRANSFER' && u.order.deck === id), here = [...aboard, ...coming], km = (u: Unit) => Math.round(distanceKm(u.location, ship.location));
  const could = units.filter((u) => u.nation === ship.nation && u.strength > 0 && u.carrier !== id && cls.takes.includes(u.type) && !coming.includes(u)).map((u) => ({ u, why: deckWhyNot(u, ship) })).sort((a, b) => Number(!!a.why) - Number(!!b.why) || km(a.u) - km(b.u) || (a.u.id < b.u.id ? -1 : 1));
  const say = (r: { ok: boolean; reason?: string }) => setMsg(r.ok ? '' : r.reason ?? 'Not possible'), take = (sq: string) => say(deploy(sq, id));
  const ready = aboard.filter((u) => !u.order), pick = () => { closePage(); const m = useUnitMarkerStore.getState(); if (ready.length > 1) m.setGroup(ready.map((u) => u.id)); else m.selectUnit(ready[0]?.id ?? id); };
  const out = ship.strength < NAVAL.damagedAt;
  return (
    <Sheet title={unitName(ship)} sub={`${whatIs(ship)}, ${placeOf(ship.location)}`}
      foot={<><p role="status" className={msg || out ? 'text-th-war' : ''}>{msg || (out ? 'The flight deck is out: nothing takes off until the ship is mended' : `If it is sunk, everything aboard is lost with it`)}</p><button data-plain type="button" className="page-go" disabled={!ready.length || out} onClick={pick}>{ready.length > 1 ? `Give all ${ready.length} a target` : 'Give it a target'}</button></>}>
      <div className="deck">
        <section>
          <h2>On its deck, {here.length} of {cap}{cap < cls.places ? ` (${cls.places} when it is mended)` : ''}</h2>
          <div className={`deck-top ${over ? 'is-over' : ''}`} data-testid="deck" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const sq = e.dataTransfer.getData('text/plain'); if (sq) take(sq); }}>
            <DeckArt ramp={ship.model === 'NAV-10'} />
            <div className="deck-places">
              {here.map((u) => <UnitTile key={u.id} u={u} says={coming.includes(u) ? 'On its way' : undefined} onClick={() => { closePage(); useUnitMarkerStore.getState().selectUnit(u.id); }}>{!coming.includes(u) && <button data-plain type="button" className="tile-do" disabled={!!u.order} title="To the nearest base of ours it can reach" onClick={() => say(recall(u.id))}>Send ashore</button>}</UnitTile>)}
              {Array.from({ length: Math.max(0, cls.places - here.length) }, (_, i) => <span key={i} className="deck-empty">{here.length + i < cap ? 'Free place' : 'Out of use'}</span>)}
            </div>
          </div>
          <p className="deck-says">{cls.says} It takes {cls.takes.map((t) => TAKES[t] ?? UNIT_TYPES[t].label.toLowerCase()).join(', ')}.</p>
        </section>
        <section>
          <h2>Could come aboard</h2>
          <div className="tile-grid" data-testid="deck-could">
            {could.map(({ u, why }) => <UnitTile key={u.id} u={u} off={!!why} says={why ?? `${placeOf(u.location)}, ${km(u).toLocaleString('en-US')} km`} onClick={why ? undefined : () => take(u.id)} onDragStart={why ? undefined : (e) => e.dataTransfer.setData('text/plain', u.id)} />)}
            {!could.length && <p>We have no squadron that lands on it.</p>}
          </div>
        </section>
      </div>
    </Sheet>
  );
}
