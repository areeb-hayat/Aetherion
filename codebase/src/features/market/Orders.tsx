/** Weapons on order, both ways: who builds for whom, how far it is, what is paid, and the way out of it (store/armsOrders). */
import { useState } from 'react';
import { DESIGNS } from '@/config/armsDictionary';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { pathShot } from '@/features/hud/PathCard';
import { Shot } from '@/features/living/Shot';
import { callOffOrder, giveOrder } from '@/store/armsOrders';
import { askFactory } from '@/store/marketOpen';
import { nm } from '@/store/dealCase';
import { useDeals } from '@/store/dealState';
import { playerActor } from '@/store/diplomacyStore';
import { factoryName } from '@/store/factoryBoard';
import { holdsUp } from '@/store/orderLetter';
import { usePlants } from '@/store/plants';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';
import '@/features/factory/factory.css';
import './market.css';

export function Orders() {
  const me = playerActor() ?? '', h = useSimStore((s) => s.gameHours), all = useDeals((s) => s.arms).filter((o) => o.seller === me || o.buyer === me), [sure, setSure] = useState<string | null>(null), [msg, setMsg] = useState(''); usePlants((s) => s.lines);
  if (!all.length) return <p className="mk-none">Nothing is on order. Order from others under Order new; when somebody orders from us, a letter comes.</p>;
  return (
    <div className="mk-orders" data-testid="arms-orders">
      {msg && <p role="alert" className="fac-bad">{msg}</p>}
      {all.map((o) => {
        const ours = o.seller === me, other = ours ? o.buyer : o.seller, n = Math.ceil((o.due - h) / 168), whole = o.price * o.total, paid = o.paid ?? 0;
        return (
          <article key={o.id} data-order={o.id} className="mk-order"><Shot src={pathShot(o.design)} className="fac-row-shot" />
            <span><b><Flag iso2={useWorldStore.getState().nations.get(other)?.flag ?? null} className="h-4" /> {ours ? `${DESIGNS[o.design].name} for ${nm(other)}` : `${DESIGNS[o.design].name} from ${nm(other)}`}</b>
              <small>{o.left === o.total ? `None of ${o.total}` : `${o.total - o.left} of ${o.total}`} handed over. {ours ? (o.site ? `${factoryName(o.site)} builds them.` : 'No factory builds them now.') : ''} {n > 0 ? `All by ${n === 1 ? 'next turn' : `${turnsText(n)} from now`}.` : 'It is late.'}</small>{ours && o.site && holdsUp(o, h) && <small className="mk-held !text-th-war">{holdsUp(o, h)}</small>}</span>
            <span className="mk-paid"><span className="fac-bar fac-thin"><i style={{ width: `${Math.min(100, (100 * paid) / Math.max(1, whole))}%` }} /></span><small>{money(paid)} of {money(whole)} paid{o.pay && paid < whole ? `, ${money(o.pay)} a turn` : ''}</small></span>
            <span className="mk-sure">{ours && !o.site && (o.ready ?? 0) < o.left && sure !== o.id && <button data-noorder data-plain className="fac-two" onClick={() => askFactory({ buyer: other, design: o.design, count: o.left - (o.ready ?? 0), price: o.price, sign: (site) => giveOrder(o.id, site) })}>Give it to a factory</button>}
            {sure === o.id
              ? <><button data-plain className="fac-two" onClick={() => { const r = callOffOrder(o.id); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); setSure(null); }}>Yes, call it off</button><button data-noorder data-plain className="fac-two" onClick={() => setSure(null)}>Keep it</button></>
              : <button data-noorder data-plain className="fac-two" title="They think less of us for it, and get back what they paid ahead" onClick={() => setSure(o.id)}>Call it off</button>}</span>
          </article>);
      })}
    </div>
  );
}
