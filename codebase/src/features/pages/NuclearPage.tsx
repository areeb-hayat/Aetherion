/** Nuclear weapons on one page (docs/SPEC_DOMINATION.md 6A.2): what we have, what carries it, what builds it, the way there, who would help, and whom it could be used on. */
import { useState } from 'react';
import { ENRICH, KINDS, STRIKE_ABOUT, STRIKE_LABEL, TECH_OF, WARHEADS, type StrikeKind } from '@/config/nuclear';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { SILO } from '@/config/armsDictionary';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { Shot, shotOfBuilding, shotOfUnit } from '@/features/living/Shot';
import { PathSteps, WorldKnows } from '@/features/hud/PathCard';
import { useDay } from '@/features/state/common';
import { amountOf } from '@/lib/amount';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { isRival } from '@/sim/diplomacy';
import { winterNow } from '@/sim/nuclearChannel';
import { askNuke } from '@/store/askNuke';
import { askHelp, guestsOf, helpers, sendHome, type HelpId } from '@/store/atomHelp';
import { useBuildingStore, type Site } from '@/store/buildings';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { knows, useResearchStore } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { order } from '@/store/undo';
import { useUnitStore } from '@/store/unitStore';
import { arsenalOf, carriersOf, carryKm, enrichers, fuelOf, inStore, load, loadAll, loadedCount, loadedOf, orderOf, orderWarheads, plantWaits, resting, setResting, unload, useWarheads, warheadPlants, warheadsOf, type Carrier } from '@/store/warheads';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';

/** A warhead of each kind, drawn. */
export function BombArt({ kind, size = 72 }: { kind: StrikeKind; size?: number }) {
  return (
    <svg viewBox="0 0 120 72" width={(size * 120) / 72} height={size} aria-hidden="true" stroke="#231d18" strokeWidth={3} strokeLinejoin="miter">
      {kind === 'TACTICAL' && <><path d="M22 26L8 14V58L22 46Z" fill="#c2452f" /><path d="M22 24H78L104 36L78 48H22Z" fill="#8f9a5a" /><path d="M78 24L104 36L78 48Z" fill="#d9a23b" /><path d="M40 24V48" /></>}
      {kind === 'ATOMIC' && <><path d="M26 22L6 8V64L26 50Z" fill="#c2452f" /><path d="M24 36Q26 12 62 12Q108 14 112 36Q108 58 62 60Q26 60 24 36Z" fill="#8f9a5a" /><path d="M84 15.500Q109 20 112 36Q109 52 84 56.500Z" fill="#d9a23b" /><path d="M52 12.500V59.500" /></>}
      {kind === 'HYDROGEN' && <><path d="M18 24L4 10V62L18 48Z" fill="#c2452f" /><rect x={16} y={14} width={66} height={44} fill="#fff6dc" /><path d="M82 14Q114 20 116 36Q114 52 82 58Z" fill="#d9a23b" /><path d="M38 14V58M60 14V58" /><circle cx={49} cy={36} r={8} fill="#c2452f" /></>}
    </svg>
  );
}
const nameOf = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'the sea';
const shotOf = (c: Carrier) => (c.what === 'silo' ? shotOfBuilding(SILO.code) : shotOfUnit({ type: c.type, model: c.model }));
type Say = (r: { ok: boolean; reason?: string } | string) => void;

/** One silo, submarine or bomber: what is on it, and a button for each kind we could put there. */
function CarrierTile({ c, me, say }: { c: Carrier; me: string; say: Say }) {
  const have = inStore(me), km = Math.round(carryKm(me, c));
  return (
    <li className={`atom-carrier ${c.load ? 'is-on' : ''} ${c.ready ? '' : 'is-off'}`} data-carrier={c.what} data-loaded={c.load?.n ?? 0}>
      <Shot src={shotOf(c)} /><b>{c.name}</b><small>{c.ready ? `${place(c.pid)}, reaches ${km.toLocaleString('en-US')} kilometres` : 'Out of action'}</small>
      <div className="atom-slot">{c.load ? <><BombArt kind={c.load.kind} size={24} /><span>{c.load.n} of {c.room}</span><button data-plain data-noorder type="button" className="meet-chip" onClick={() => unload(me, c.id)}>Take out</button></>
        : KINDS.filter((k) => (have[k] ?? 0) >= 1).map((k) => <button key={k} data-plain data-noorder type="button" className="meet-chip" title={`Load: ${STRIKE_LABEL[k].toLowerCase()}`} aria-label={`Load ${STRIKE_LABEL[k].toLowerCase()}`} disabled={!c.ready} onClick={() => say(load(me, c.id, k))}><BombArt kind={k} size={20} /></button>)}
      {!c.load && !KINDS.some((k) => (have[k] ?? 0) >= 1) && <span className="text-th-muted">Empty</span>}</div>
    </li>
  );
}
function PlantTile({ s, me, say }: { s: Site; me: string; say: Say }) {
  const rising = s.doneAt > useSimStore.getState().gameHours, o = orderOf(s.id), waits = plantWaits(s), rests = resting(s.id), enrich = s.code === ENRICH.code;
  return (
    <li className="atom-plant" data-plant={s.code}>
      <Shot src={shotOfBuilding(s.code)} />
      <div className="min-w-0 flex-1"><b>{BUILDING_BY_CODE.get(s.code)!.name}</b><small>{place(s.pid)}</small>
        {rising ? <p>It is going up: {turnsText(Math.ceil((s.doneAt - useSimStore.getState().gameHours) / 168))}.</p> : enrich ? <>
          <p>{rests ? 'It rests.' : `${ENRICH.uranium} t of uranium become ${ENRICH.fuel} kg of weapon fuel every turn.`}</p>
          <button data-plain type="button" className="meet-chip" onClick={() => setResting(s.id, !rests)}>{rests ? 'Let it work' : 'Let it rest'}</button></>
          : <>
            <p>{o && o.n !== 0 ? `${STRIKE_LABEL[o.kind]}: ${turnsText(Math.max(1, Math.ceil((1 - o.part) * WARHEADS[o.kind].turns)))} to go${o.n === null ? ', then the next' : o.n > 1 ? `, ${o.n} ordered` : ''}.${waits ? ` ${waits}.` : ''}` : 'It has no order. Order one:'}</p>
            {o && o.n !== 0 && <div className="research-bar"><i style={{ width: `${o.part * 100}%` }} /><span>{Math.round(o.part * 100)}% done</span></div>}
            <div className="atom-orders">{KINDS.map((k) => { const w = WARHEADS[k], ok = knows(me, TECH_OF[k]), on = o?.kind === k && o.n !== 0; return (
              <button key={k} data-plain type="button" className="meet-chip" aria-pressed={on} disabled={!ok} title={ok ? `${w.fuel} kg of weapon fuel, ${money(w.cost)}, ${turnsText(w.turns)}, ${Object.entries(w.needs).map(([r, n]) => `${STOCKS[r as StockId].label.toLowerCase()} ${amountOf(r as StockId, n!)}`).join(', ')}` : 'We do not know how to build it'}
                onClick={() => say(order(`Ordered: ${STRIKE_LABEL[k].toLowerCase()}`, () => orderWarheads(s.id, k, on ? (o!.n ?? 0) + 1 : 1)))}><BombArt kind={k} size={20} />{on ? 'One more' : STRIKE_LABEL[k]}</button>); })}
              {o && o.n !== 0 && <><button data-plain type="button" className="meet-chip" aria-pressed={o.n === null} onClick={() => say(orderWarheads(s.id, o.kind, o.n === null ? 1 : null))}>Without end</button><button data-plain type="button" className="meet-chip" onClick={() => say(orderWarheads(s.id, null))}>Stop</button></>}
            </div></>}
      </div>
    </li>
  );
}

export function NuclearPage({ me }: { me: string }) {
  useDay(); useWarheads((s) => s.rev); useNuclearStore((s) => s.rev); useBuildingStore((s) => s.sites); useUnitStore((s) => s.rev); useResearchStore((s) => s.done); useDiplomacyStore((s) => s.rev);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null), [all, setAll] = useState(false);
  const say: Say = (r) => setMsg(typeof r === 'string' ? { text: r, bad: false } : r.ok ? null : { text: r.reason ?? 'Not possible', bad: true });
  const have = arsenalOf(me), total = warheadsOf(me), loaded = loadedCount(me), store = inStore(me), carriers = carriersOf(me), plants = [...enrichers(me, true), ...warheadPlants(me, true)], fuel = Math.round(fuelOf(me)), perTurn = enrichers(me).filter((s) => !resting(s.id)).length * ENRICH.fuel;
  const d = useDiplomacyStore.getState(), foes = Object.values(d.wars).flatMap((w) => (w.attacker === me ? [w.defender] : w.defender === me ? [w.attacker] : [])), standing = !!useWarheads.getState().standing[me], guest = guestsOf(me), near = helpers().filter((h) => h.regard >= 30 || h.list.some((x) => x.ok)).slice(0, 4), winter = winterNow(useSimStore.getState().gameHours);
  const shown = all ? carriers : carriers.slice(0, 8), others = [...useWorldStore.getState().nations.keys()].filter((n) => n !== me && warheadsOf(n) > 0 && (useNuclearStore.getState().programmes[n]?.secret ? (useNuclearStore.getState().responded[`${me}>${n}`] ?? 0) >= 4 : true)).sort((a, b) => warheadsOf(b) - warheadsOf(a));
  return (
    <div className="atom" data-testid="atom">
      <div className="min-w-0">
        <dl className="atom-sum">
          <div><dt>Warheads</dt><dd data-testid="atom-total">{total}</dd></div><div><dt>Loaded</dt><dd>{loaded}</dd></div><div><dt>Weapon fuel</dt><dd>{fuel} kg{perTurn > 0 && <span className="text-th-good"> +{perTurn}</span>}</dd></div>
          {winter.weight > 0 && <div><dt>Harvests lost to ash</dt><dd className={winter.loss ? 'text-th-war' : ''}>{Math.round(winter.loss * 100)}%</dd></div>}
        </dl>
        <ul className="atom-kinds">{KINDS.map((k) => (
          <li key={k} data-kind={k} className={have[k] ? '' : 'is-off'}><BombArt kind={k} /><div><b>{STRIKE_LABEL[k]}</b><p>{STRIKE_ABOUT[k]}</p><small>{have[k] ? `${have[k]} in all, ${have[k] - Math.floor(store[k] ?? 0)} loaded` : knows(me, TECH_OF[k]) ? 'We know how, and have none' : 'We do not know how'}</small></div></li>))}
        </ul>
        {(total > 0 || carriers.some((c) => c.what !== 'bomber')) && <section>
          <h2>What carries them{total > loaded && carriers.some((c) => !c.load && c.ready) && <button data-plain data-noorder type="button" className="meet-chip" data-testid="atom-load-all" onClick={() => say(`${loadAll(me)} more loaded.`)}>Load all</button>}</h2>
          <p className="raise-says">Only a loaded warhead can be used. A missile is never stopped; a bomber can be shot down, a stealth bomber far less often.</p>
          {carriers.length ? <ul className="atom-carriers">{shown.map((c) => <CarrierTile key={c.id} c={c} me={me} say={say} />)}</ul> : <p>We have no missile silo, no missile submarine and no bomber.</p>}
          {carriers.length > 8 && <button data-plain data-noorder type="button" className="page-two" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${carriers.length}`}</button>}
        </section>}
        {plants.length > 0 && <section><h2>What builds them</h2><ul className="atom-plants">{plants.map((s) => <PlantTile key={s.id} s={s} me={me} say={say} />)}</ul></section>}
        {(!total || !!useNuclearStore.getState().programmes[me]) && <section><h2>{total ? 'Every step' : 'The way there'}</h2><PathSteps id="NUKE" /></section>}
      </div>
      <aside className="atom-side">
        {msg && <p role="status" className={msg.bad ? 'text-th-war' : ''}>{msg.text}</p>}
        {foes.length > 0 && total > 0 && <section className="laws-sum" data-testid="nuclear-release"><h2>Use one</h2>{foes.map((f) => <div key={f}><b className="flex items-center gap-2"><Flag iso2={useWorldStore.getState().nations.get(f)?.flag ?? null} className="h-4" />{nameOf(f)}</b><div className="atom-orders">{KINDS.map((k) => { const can = useNuclearStore.getState().canStrike(k, f); return <button key={k} data-plain data-noorder type="button" className="page-two" disabled={!can.ok} title={can.reason} onClick={() => askNuke(k, f)}>{STRIKE_LABEL[k]}</button>; })}</div></div>)}<p>You pick the zone on the map and see what the world would do before anything is fired.</p></section>}
        {total > 0 && <section><h2>If we are hit</h2><button data-plain type="button" role="switch" aria-checked={standing} data-testid="atom-standing" className="atom-switch" onClick={() => useWarheads.setState((s) => ({ standing: { ...s.standing, [me]: !standing }, rev: s.rev + 1 }))}><i />Launch everything that is loaded</button><p>{standing ? 'It is fired at once, without asking you.' : loadedOf(me).length ? 'You are asked, before it lands if we see it coming.' : 'You are asked, but nothing is loaded.'}</p></section>}
        {guest && <section><h2>An ally’s bombs</h2><p>{guest.n} of {nameOf(guest.from)} stand on our land. Only {nameOf(guest.from)} can release them.</p><button data-plain type="button" className="meet-chip" onClick={() => sendHome(me)}>Send them home</button></section>}
        <WorldKnows />
        {near.length > 0 && <section><h2>Who would help us</h2><ul className="atom-help">{near.map((h) => <li key={h.id}><b className="flex items-center gap-2"><Flag iso2={useWorldStore.getState().nations.get(h.id)?.flag ?? null} className="h-4" />{nameOf(h.id)}<small>regard {Math.round(h.regard)}</small></b>
          {h.list.map((x) => <button key={x.id} data-plain type="button" className="meet-chip" disabled={!x.ok} title={x.ok ? x.says : x.why} onClick={() => { const r = order(x.label, () => askHelp(h.id, x.id as HelpId)); setMsg({ text: r.says, bad: !r.ok }); }}>{x.label}</button>)}{!h.list.some((x) => x.ok) && h.list[0] && <small>{h.list[0].why}</small>}</li>)}</ul></section>}
        {others.length > 0 && <section><h2>Who else has them</h2><ul className="raise-list">{others.map((n) => <li key={n}><span className="flex items-center gap-2"><Flag iso2={useWorldStore.getState().nations.get(n)?.flag ?? null} className="h-4" />{nameOf(n)}{isRival(me, n) && <small className="text-th-war">rival</small>}</span><b>{warheadsOf(n)}</b></li>)}</ul></section>}
      </aside>
    </div>
  );
}
