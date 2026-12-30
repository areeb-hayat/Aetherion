/** The missile silo (docs/SPEC_DOMINATION.md 6): the silo cut open with its missiles standing in it, what the depot holds, how far they reach, and the one word: pick a target. */
import { STRIKE_LABEL } from '@/config/nuclear';
import { openTopic } from '@/store/askOrder';
import { useWarheads } from '@/store/warheads';
import { useMemo, useState } from 'react';
import { MISSILES, type MissileId } from '@/config/armsDictionary';
import { showPath } from '@/store/askOrder';
import { openFactory } from '@/store/factoryOpen';
import { closePage } from '@/store/pages';
import { plantsOf, plantView } from '@/store/plants';
import { callOff, keepLoaded, keepsLoaded, launcherById, loads, loadSilo, reloadTurns, TUBES } from '@/store/silos';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { mapEnemies } from '@/store/unitStore';
import { useWarfare } from '@/store/warfare';
import { useWorldStore } from '@/store/worldStore';
import { mapControl } from '@/map/mapControl';
import { placeOf } from '@/store/zoneStrike';
import { Sheet } from './PageHost';
import { ReachMap } from './ReachMap';

/** How each type stands in its tube: how tall, how wide, and what its nose and its fins are like. */
const LOOKS: Record<MissileId, { h: number; w: number; nose: 'cone' | 'round' | 'flat'; stages: number; wings?: boolean }> = {
  SRBM: { h: 118, w: 20, nose: 'cone', stages: 1 }, MRBM: { h: 146, w: 23, nose: 'cone', stages: 2 }, IRBM: { h: 172, w: 26, nose: 'cone', stages: 3 },
  CRUISE: { h: 104, w: 16, nose: 'round', stages: 1, wings: true }, FAST_CRUISE: { h: 116, w: 18, nose: 'cone', stages: 1, wings: true }, ANTI_SHIP: { h: 92, w: 16, nose: 'round', stages: 1, wings: true }, GLIDER: { h: 152, w: 22, nose: 'flat', stages: 2 },
};
function MissileArt({ id, x, y }: { id: MissileId; /** Its foot, in the middle. */ x: number; y: number }) {
  const { h, w, nose, stages, wings } = LOOKS[id], l = x - w / 2, r = x + w / 2, top = y - h, body = top + w * 1.5;
  const tip = nose === 'cone' ? `M${l} ${body}L${x} ${top}L${r} ${body}Z` : nose === 'round' ? `M${l} ${body}V${top + w * 0.9}Q${l} ${top} ${x} ${top}Q${r} ${top} ${r} ${top + w * 0.9}V${body}Z` : `M${l} ${body}L${x - 3} ${top}H${x + 3}L${r} ${body}Z`;
  return (
    <g stroke="#231d18" strokeWidth={2} strokeLinejoin="miter">
      <path d={`M${l} ${y - 26}L${l - 9} ${y - 4}V${y}H${l}ZM${r} ${y - 26}L${r + 9} ${y - 4}V${y}H${r}Z`} fill="#c2452f" />
      {wings && <path d={`M${l} ${y - h * 0.55}L${l - 10} ${y - h * 0.42}H${l}ZM${r} ${y - h * 0.55}L${r + 10} ${y - h * 0.42}H${r}Z`} fill="#8a8175" />}
      <rect x={l} y={body} width={w} height={y - body} fill="#fff6dc" />
      <rect x={l + w * 0.62} y={body} width={w * 0.38} height={y - body} fill="#231d18" fillOpacity={0.16} stroke="none" />
      <path d={tip} fill="#d9a23b" />
      {Array.from({ length: stages - 1 }, (_, i) => <path key={i} d={`M${l} ${body + ((y - body) * (i + 1)) / stages}h${w}`} strokeWidth={4} />)}
      <path d={`M${l + 3} ${y}h${w - 6}l3 7h${-w}z`} fill="#231d18" />
    </g>
  );
}

const COLS = 6, STEP = 62, W = COLS * STEP + 40, DEEP = 226;
/** The silo cut open: two floors of six tubes. A click on a missile takes it out, a click on an empty tube puts one in. */
function Cut({ id, n, onTube }: { id: MissileId; n: number; onTube: (n: number) => void }) {
  return (
    <svg viewBox={`0 0 ${W} ${DEEP * 2 + 34}`} className="silo-cut" role="group" aria-label={`${n} of ${TUBES} missiles stand in it`}>
      <rect width={W} height={DEEP * 2 + 34} fill="#7a5a3a" /><rect width={W} height={24} fill="#8f9a5a" /><path d={`M0 24H${W}`} stroke="#231d18" strokeWidth={3} />
      {Array.from({ length: Math.ceil(TUBES / COLS) }, (_, f) => (
        <g key={f}>
          <rect x={12} y={24 + f * DEEP} width={W - 24} height={DEEP - 8} fill="#b9b1a0" stroke="#231d18" strokeWidth={3} />
          {Array.from({ length: COLS }, (_, i) => {
            const k = f * COLS + i, on = k < n, x = 20 + STEP * i + STEP / 2, foot = 24 + f * DEEP + DEEP - 26;
            return (
              <g key={i} role="button" tabIndex={0} data-testid="silo-tube" aria-pressed={on} aria-label={on ? 'Take this missile out' : 'Put a missile in'} className="silo-tube" onClick={() => onTube(on ? n - 1 : n + 1)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTube(on ? n - 1 : n + 1); } }}>
                <title>{on ? 'Take one out' : 'Put one in'}</title>
                <rect x={x - 25} y={24 + f * DEEP + 10} width={50} height={DEEP - 28} fill={on ? '#5a5248' : '#8a8175'} stroke="#231d18" strokeWidth={2} />
                {f === 0 && <path d={`M${x - 27} 18h26v8h-26zM${x + 1} 18h26v8h-26z`} fill="#8a8175" stroke="#231d18" strokeWidth={2} />}
                {on ? <MissileArt id={id} x={x} y={foot} /> : <path d={`M${x - 9} ${foot - 70}h18M${x} ${foot - 79}v18`} stroke="#fff6dc" strokeWidth={3} />}
              </g>);
          })}
        </g>))}
    </svg>
  );
}

export function SiloPage({ site }: { site: string }) {
  useWarfare((s) => s.silos); useWarfare((s) => s.stocks); 
  const id = `silo:${site}`, atom = useWarheads((s) => s.loaded[`silo:${site}`]), u = launcherById(id), [msg, setMsg] = useState(''), at = useMemo(() => (u ? placeOf(u) : undefined), [u?.zone, u?.location]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!u) return <Sheet title="Missile silo"><p className="text-th-war">It is out of action until it is repaired.</p></Sheet>;
  const all = loads(u), now = all.find((x) => x.on)!, n = u.loaded ?? 0, wait = reloadTurns(id), target = u.order?.kind === 'MISSION' ? useWorldStore.getState().provinces.get(u.order.target)?.name : undefined, place = useWorldStore.getState().provinces.get(u.location);
  const foes = [...useWorldStore.getState().nations.keys()].some((x) => mapEnemies(x, u.nation)), say = (r: { ok: boolean; reason?: string }) => setMsg(r.ok ? '' : r.reason ?? 'Not possible');
  const why = target ? `It is aimed at ${target}` : wait > 0 ? `It is reloading: ${wait} ${wait === 1 ? 'turn' : 'turns'} more` : !n ? 'It is empty: put missiles in' : !foes ? 'We are at war with nobody' : '';
  const plant = plantsOf(u.nation).find((s) => plantView(s.id)?.kind === 'MISSILE');
  const aim = () => { closePage(); useUnitMarkerStore.getState().selectUnit(id); if (at) mapControl.focus(at[0], at[1], 'keep'); };
  return (
    <Sheet title="Missile silo" sub={place?.name}
      foot={<><p role="status" data-testid="silo-state" className={why ? 'text-th-war' : 'text-th-good'}>{msg || why || 'Ready to fire'}</p>
        {target ? <button data-plain type="button" className="page-go" onClick={() => callOff(id)}>Call it off</button> : <button data-plain type="button" className="page-go" data-testid="silo-aim" disabled={!!why} onClick={aim}>Pick a target</button>}</>}>
      <div className="silo">
        <div>
          {atom && <p className="raise-lost" data-testid="silo-atom"><b>{STRIKE_LABEL[atom.kind]}</b> stands ready in it. No other missile goes in until it is taken out. <button data-plain data-noorder type="button" className="meet-chip" onClick={() => { closePage(); openTopic('army.nuclear'); }}>Nuclear weapons</button></p>}
          <Cut id={now.id} n={n} onTube={(k) => say(loadSilo(id, now.id, k))} />
          <div className="silo-under"><b className="tabular-nums">{n} of {TUBES} loaded</b>
            <button data-plain type="button" className="meet-chip" disabled={n >= TUBES} onClick={() => { say(loadSilo(id, now.id)); }}>Fill it</button>
            <button data-plain type="button" className="meet-chip" disabled={!n} onClick={() => say(loadSilo(id, now.id, 0))}>Take all out</button>
            <button data-plain type="button" className="meet-chip" aria-pressed={keepsLoaded(id)} title="After it fires, it is filled from the depot by itself" onClick={() => keepLoaded(id, !keepsLoaded(id))}>Fill again after firing</button></div>
        </div>
        <div className="silo-kinds">
          <h2>In the depot</h2>
          {all.map((x) => { const depot = x.held - (x.on ? n : 0), m = MISSILES[x.id]; return (
            <button data-plain key={x.id} type="button" data-testid={`silo-kind-${x.id}`} aria-pressed={x.on} disabled={!x.on && depot <= 0} className="silo-kind" onClick={() => say(loadSilo(id, x.id))}>
              <svg viewBox="0 0 60 190" width={24} height={52} aria-hidden="true"><MissileArt id={x.id} x={30} y={180} /></svg><span><b>{m.short}</b><small>{Math.round(x.km).toLocaleString('en-US')} km{m.land ? '' : ', ships only'}{m.dodge >= 0.4 ? ', hard to stop' : ''}</small></span><b className="tabular-nums">{depot.toLocaleString('en-US')}</b>
            </button>); })}
          <div className="silo-more"><button data-plain type="button" className="meet-chip" onClick={() => { closePage(); if (plant) openFactory(plant.id, 'build', now.id); else showPath(now.id); }}>Make missiles</button><button data-plain type="button" className="meet-chip" onClick={() => { closePage(); showPath(now.id); }}>Ways to get more</button></div>
        </div>
        <div>
          <h2>How far it reaches</h2>
          {at && <ReachMap at={at} km={now.km} />}
          <p>{MISSILES[now.id].name}: {Math.round(now.km).toLocaleString('en-US')} km from here.</p>
        </div>
      </div>
    </Sheet>
  );
}
