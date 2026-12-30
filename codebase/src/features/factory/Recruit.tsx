/** RECRUITING (docs/SPEC_CLEAR_PLAY.md 8): what our factories finished, what needs no factory, and the room in our army. Whatever is picked is then placed on the map (store/placing). */
import { Cure } from '@/ui/Cure';
import { useState } from 'react';
import { INSTALLATIONS } from '@/config/installations';
import { purposeOf } from '@/config/purpose';
import { loadOf, unitOf } from '@/config/armsDictionary';
import { modelByCode } from '@/config/models';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { pathShot } from '@/features/hud/PathCard';
import { Dealt } from '@/features/hud/rows';
import { BagChips } from '@/features/hud/BagChips';
import { Shot } from '@/features/living/Shot';
import { showPath } from '@/store/askOrder';
import { playerActor } from '@/store/diplomacyStore';
import { idleFactories } from '@/store/factoryBoard';
import { sellThis } from '@/store/marketOpen';
import { openFactories, openReady, useFactory } from '@/store/factoryOpen';
import { askPlace, buildBase, clearPlace, madeButton, noPlace, readyList, storageOf, type Ready } from '@/store/placing';
import { plantsOf, usePlants } from '@/store/plants';
import { batteryBill, landPlaces, recruitOptions } from '@/store/recruit';
import { useSimStore } from '@/store/simStore';
import { recruitPrice, stockView, useStockpiles } from '@/store/stockpiles';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import type { Bag } from '@/config/stockpiles';
import './factory.css';

const useFresh = () => { usePlants((s) => s.made); usePlants((s) => s.lines); useUnitStore((s) => s.rev); useStockpiles((s) => s.rev); useSimStore((s) => Math.floor(s.gameHours / 24)); };

/** On the edge of the table for as long as it is so: units that wait to be placed, and factories that wait for an order. */
export function Edge() {
  useFresh(); const open = useFactory((s) => s.ready);
  const n = readyList().reduce((s, r) => s + r.n, 0), idle = idleFactories(), have = plantsOf(playerActor() ?? '').length;
  if (!n && !have) return null;
  return (
    <div className="edge" data-hud-name="edge">
      {n > 0 && <button data-noorder data-plain data-testid="ready" className="edge-ready" aria-expanded={open} onClick={() => { useUIStore.setState({ pick: null, confirm: null }); openReady(); }}>Ready ({n})</button>}
      {have > 0 && <button data-noorder data-plain data-testid="factories" className="paper" onClick={openFactories}>Factories{idle ? `, ${idle} rest${idle === 1 ? 's' : ''}` : ''}</button>}
    </div>
  );
}

function ReadySheet({ r }: { r: Ready }) {
  const [msg, setMsg] = useState(''), b = madeButton(r.design), none = r.kit ? null : noPlace(r.design), away = none && clearPlace(r.design), keep = storageOf(r.design);
  return (
    <section className="paper ready" data-ready={r.design} data-card-title={r.name}>
      <Shot src={pathShot(r.design)} className="ready-shot" />
      <div><b>{r.n > 1 ? `${r.n} × ${r.name.toLowerCase()}` : r.name}</b><span title={purposeOf(r.design)}>{msg || (none ? `${none.says}.` : r.kit ? 'For a brigade of infantry' : keep > 0 ? `Storage costs ${money(keep)} a turn` : 'Waits for its place')}</span>
        <div className="ready-do">{none && away && <button data-noorder data-plain className="gold" title={away.hint} onClick={() => { useFactory.setState({ ready: false }); away.run(); }}>{away.label}</button>}{b && <button data-noorder data-plain className={none ? 'plain' : 'gold'} title={b.hint} onClick={() => { const s = b.run(); setMsg(s ?? ''); if (!s) useFactory.setState({ ready: false }); }}>{none ? b.label : r.kit ? 'Give them' : 'Recruit'}</button>}<button data-noorder data-plain className="plain" title="Put it on the arms market, at our price" onClick={() => { useFactory.setState({ ready: false }); sellThis({ design: r.design, count: unitOf(r.design)?.size ?? loadOf(r.design) }); }}>Sell</button></div></div>
    </section>
  );
}
/** What is ready, laid on the table. */
export function ReadyRow() {
  useFresh(); const all = readyList();
  if (!all.length) return <p className="felt-none">Nothing waits: all that was built stands on the map.</p>;
  return <div className="felt-run hud-run felt-tall">{all.map((r, i) => <Dealt key={r.design} i={i}><ReadySheet r={r} /></Dealt>)}</div>;
}

/** "Land army 48 of 50. An army base adds more." */
export function ArmyRoom() {
  useFresh(); const me = playerActor() ?? '', p = landPlaces(me), [msg, setMsg] = useState(''), b = p.used >= p.all - 2 ? buildBase('ACADEMY', 'INF-01') : undefined;
  return (
    <div className="border-b border-th-hair pb-3 text-th-row" data-testid="army-room">
      <p className="flex items-baseline justify-between gap-2"><b>Land army</b><b className={p.used >= p.all ? 'text-th-war' : ''}>{p.used} of {p.all}</b></p>
      <p className="text-th-label text-th-muted">{msg || `Every level of an army base makes room for ${INSTALLATIONS.brigadesPerAcademy} more. Aircraft and ships live at their own bases.`}</p>
      {b && <button data-plain className="fac-two mt-1" title={b.hint} onClick={() => setMsg(b.run())}>{b.label}</button>}
    </div>
  );
}

/** What stands up without a factory: its price, its turns, then the same placing. */
export function RecruitPlain() {
  useFresh(); const me = playerActor() ?? '', [msg, setMsg] = useState(''), have: Bag = Object.fromEntries(stockView(me).map((r) => [r.id, r.stock]));
  const foot = (o: { type: string }) => ['INFANTRY', 'AIRBORNE', 'SPECIAL_FORCES'].includes(o.type), list = recruitOptions(me).filter((o) => foot(o) || !unitOf(o.code) || batteryBill(me, o.code)).sort((a, b) => Number(b.ok) - Number(a.ok) || Number(foot(b)) - Number(foot(a)));
  return (
    <div data-testid="recruit-plain">
      {msg && <p role="alert" className="text-th-row text-th-war">{msg} <Cure plain="fac-two" why={msg} /></p>}
      {list.map((o) => { const q = recruitPrice(me, o.type, o.code), cost = q.money || o.cost; return (
        <button key={o.code} data-noorder data-plain data-recruit={o.code} title={purposeOf(o.code)} onClick={() => { if (!o.ok) { showPath(o.code); return; } const r = askPlace(o.code); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }} className={`flex min-h-16 w-full items-center gap-3 border-b border-th-hair bg-transparent py-2 text-left last:border-b-0 hover:bg-th-header ${o.ok ? '' : 'fac-dark'}`}>
          <Shot src={pathShot(o.code)} className="h-12 w-20 shrink-0" />
          <span className="min-w-0 flex-1"><b className="block text-th-row">{modelByCode.get(o.code)!.name}</b><span className="block text-th-label text-th-muted">{o.ok ? `${o.made ? `${o.made.held} of ${o.made.size} made, ` : ''}${money(cost)}, ${turnsText(o.turns)}` : o.reason}</span>{o.ok && <BagChips bag={q.bag} have={have} />}</span>
        </button>); })}
    </div>
  );
}
