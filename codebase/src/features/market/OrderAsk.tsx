/** WHICH FACTORY BUILDS IT (docs/SPEC_CLEAR_PLAY.md 8b): an order from another country is signed by giving it to one of our factories. Each says what it does now and what the order would do to that; the idle stand first. */
import { useEffect, useState } from 'react';
import { DESIGNS, PLANTS } from '@/config/armsDictionary';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { pathShot } from '@/features/hud/PathCard';
import { Shot } from '@/features/living/Shot';
import { orderSites } from '@/store/armsOrders';
import { nm } from '@/store/dealCase';
import { factoryName } from '@/store/factoryBoard';
import { askWhere } from '@/store/askOrder';
import { leaveOrder, useOrderAsk, type OrderAsk as Ask } from '@/store/marketOpen';
import { orderFacts, siteSays, wantWord } from '@/store/orderLetter';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';
import '@/features/factory/factory.css';
import './market.css';

function Sheet({ ask }: { ask: Ask }) {
  const sites = orderSites(ask.design, ask.count), [at, setAt] = useState(sites.find((s) => !s.why)?.id ?? null), [msg, setMsg] = useState('');
  const item = { kind: 'made' as const, design: ask.design, count: ask.count, price: ask.price }, f = orderFacts(ask.buyer, item, at ?? undefined), free = sites.some((s) => !s.why), plant = BUILDING_BY_CODE.get(PLANTS[DESIGNS[ask.design].kind].code)!;
  const flag = useWorldStore.getState().nations.get(ask.buyer)?.flag ?? null;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code !== 'Escape') return; e.stopImmediatePropagation(); e.preventDefault(); leaveOrder(); };
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  }, []);
  const sign = () => { if (!at) return; const r = ask.sign(at); if (r.ok) useOrderAsk.setState({ ask: null }); else setMsg(r.reason ?? 'Not possible'); };
  return (
    <div className="ask-back" data-hud data-testid="order-ask" data-card-title={`Order for ${nm(ask.buyer)}`} role="dialog" aria-label={`An order for ${nm(ask.buyer)}`}>
      <section className="paper ask">
        <Shot src={pathShot(ask.design)} className="ask-shot" />
        <header><h2><Flag iso2={flag} className="h-5" /> {nm(ask.buyer)} wants {wantWord(item)}</h2><button data-noorder data-plain className="fac-x" aria-label="Close" title="Close (Esc)" onClick={leaveOrder}>×</button></header>
        <dl className="ask-facts">
          <div><dt>They pay</dt><dd>{money(f.total)}</dd></div><div><dt>At signing</dt><dd>{money(f.signed)}</dd></div><div><dt>Then a turn</dt><dd>{money(f.pay)}</dd></div>
          <div><dt>It costs us</dt><dd>{money(f.cost)}</dd></div><div><dt>Left over</dt><dd className={f.over >= 0 ? 'text-th-good' : 'text-th-war'}>{money(f.over)}</dd></div>{f.goods && <div className="ask-goods"><dt>Goods it takes in all</dt><dd>{f.goods}</dd></div>}
        </dl>
        <h3>Which factory builds it?</h3>
        <div className="ask-sites hud-scroll">
          {sites.map((s) => { const say = s.why ? null : siteSays(s.id, ask.design, ask.count); return (
            <button key={s.id} type="button" data-noorder data-plain data-site={s.id} disabled={!!s.why} aria-pressed={at === s.id} onClick={() => { setAt(s.id); setMsg(''); }} className="ask-site">
              <span><b>{factoryName(s.id)}</b><small>{s.why ? `${s.why}.` : say!.now}</small></span><span className="ask-then">{s.why ? '' : <><b>{turnsText(s.turns)}</b><small>{say!.then}</small></>}</span>
            </button>); })}
          {!sites.length && <p>We have no factory for this.</p>}
          {!free && <button type="button" data-plain data-noorder className="fac-two" onClick={() => { useOrderAsk.setState({ ask: null }); ask.leave?.(); askWhere(plant.code, plant.name.toLowerCase()); }}>Build a new {plant.name.toLowerCase()}</button>}
        </div>
        {msg && <p role="alert" className="fac-bad">{msg}</p>}
        <footer><button type="button" data-plain className="fac-go" disabled={!at} onClick={sign}>{at ? `Sign, and build it in ${factoryName(at)}` : 'No factory is free'}</button><button type="button" data-noorder data-plain className="fac-two" onClick={leaveOrder}>Not now</button></footer>
      </section>
    </div>
  );
}
export function OrderAsk() { const ask = useOrderAsk((s) => s.ask); return ask ? <Sheet key={`${ask.buyer}${ask.design}`} ask={ask} /> : null; }
