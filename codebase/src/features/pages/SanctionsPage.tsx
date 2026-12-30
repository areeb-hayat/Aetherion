/** Sanctions and embargoes (docs/SPEC_DOMINATION.md 14B.6): who holds what against us, why, what it costs, and what would end it; and what we hold against others. */
import { useState } from 'react';
import { DEEDS } from '@/config/outrage';
import { TRADE_MODEL } from '@/config/trade';
import { GROWTH } from '@/config/economy';
import { compact, money } from '@/lib/format';
import { flowShare, TRADE_CATEGORIES } from '@/sim/trade';
import { tradeView } from '@/sim/tradeView';
import { showPlace } from '@/store/askOrder';
import { openMeeting } from '@/store/meeting';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { sanctionWeight } from '@/store/economyStore';
import { amendsOf, holdersOf, leftOf, mendsOf, payAmends, useOutrage, type Deed } from '@/store/outrage';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { order } from '@/store/undo';
import { useWorldStore } from '@/store/worldStore';
import { Country } from '@/ui/Country';

interface Row { who: string; all: boolean; /** Share of our trade it takes. */ cost: number; deed?: Deed }
const G = TRADE_MODEL.gravity, pc = (x: number) => (x < 0.001 ? 'Hardly any' : x < 0.01 ? 'Under 1%' : `${Math.round(x * 100)}%`);
function rows(me: string, ours: boolean): Row[] {
  const view = tradeView(), held = new Map(holdersOf(me).map((x) => [x.who, x.deed]));
  return Object.entries(useDiplomacyStore.getState().sanctions).filter(([k, l]) => l.length && k.split('>')[ours ? 0 : 1] === me).map(([k, l]) => { const who = k.split('>')[ours ? 1 : 0], all = l.includes('EMBARGO'), s = flowShare(me, who, TRADE_CATEGORIES, view); return { who, all, cost: s * (1 / (all ? G.embargoBarrier : G.sanctionBarrier) - 1), deed: ours ? undefined : held.get(who) }; }).sort((a, b) => b.cost - a.cost || (a.who < b.who ? -1 : 1));
}
export function Sanctions({ me }: { me: string }) {
  useDiplomacyStore((s) => s.sanctions); const list = useOutrage((s) => s.list), wk = useSimStore((s) => Math.floor(s.gameHours / 168)), [msg, setMsg] = useState('');
  const on = rows(me, false), our = rows(me, true), w = sanctionWeight(me), mine = list.filter((d) => d.by === me), place = (p: number) => useWorldStore.getState().provinces.get(p)?.name ?? '';
  const lift = (r: Row) => order(`Lifted our ${r.all ? 'embargo' : 'sanctions'}`, () => { const x = useDiplomacyStore.getState().act(r.all ? 'lift_embargo' : 'lift_sanctions', r.who); setMsg(x.ok ? '' : x.reason ?? 'Not possible'); });
  return (
    <div className="holds" data-testid="sanctions">
      <p className="holds-sum">{on.length ? <><b className="text-th-war">{on.length}</b> {on.length === 1 ? 'country holds' : 'countries hold'} something against us. Our output grows {(Math.min(GROWTH.drag.max, w * GROWTH.drag.sanction) * 100).toFixed(1)} points a year less, besides the trade that stops.</> : 'Nobody holds anything against us.'}</p>
      {msg && <p role="alert" className="text-th-war">{msg}</p>}
      {mine.length > 0 && <section><h2>What the world holds against us</h2><div className="holds-deeds">{mine.map((d) => { const n = Object.values(d.held), acts = n.filter((x) => x !== 'words').length, cost = amendsOf(d), left = Math.round(leftOf(d, wk * 168) * 100); return (
        <article key={d.id} className="holds-deed"><h3>We {DEEDS[d.kind].label}</h3><button data-plain data-noorder type="button" className="page-link" onClick={() => { useUIStore.getState().openTopic(null); showPlace(d.pid); }}>{place(d.pid)}: show it on the map</button><p>{compact(d.n)} people{d.dead >= 1 ? `, ${compact(d.dead)} dead` : ''}. {acts ? `${acts} ${acts === 1 ? 'country acts' : 'countries act'} on it, ` : ''}{n.length} {n.length === 1 ? 'speaks' : 'speak'} of it. {left}% of the anger is left.</p>
          <ul className="raise-list">{mendsOf(d).map((m) => <li key={m.id}><span>{m.label}</span>{m.done ? <b className="text-th-good">Done</b> : m.id === 'paid' ? <button data-plain type="button" data-testid="amends" onClick={() => order('Paid those who suffered', () => { const r = payAmends(d.id); setMsg(r.ok ? '' : r.reason ?? ''); })}>Pay {money(cost)}</button> : <b>Would ease it</b>}</li>)}</ul></article>); })}</div></section>}
      <div className="holds-two">
        <section><h2>Against us</h2>{on.length ? <ul className="holds-list">{on.map((r) => <li key={r.who}><Country id={r.who} /><span>{r.all ? 'No trade at all' : 'Sanctions'}<small>{r.deed ? `Over ${place(r.deed.pid)}` : 'Over our quarrels'}</small></span><b className={r.cost > 0.01 ? 'text-th-war' : ''}>{pc(r.cost)}<small>of our trade</small></b><button data-plain data-noorder type="button" onClick={() => openMeeting(r.who)}>Talk to them</button></li>)}</ul> : <p className="raise-says">No sanctions, no embargoes.</p>}</section>
        <section><h2>From us</h2>{our.length ? <ul className="holds-list">{our.map((r) => <li key={r.who}><Country id={r.who} /><span>{r.all ? 'No trade at all' : 'Sanctions'}<small>Until we lift it</small></span><b>{pc(r.cost)}<small>of our trade</small></b><button data-plain type="button" onClick={() => lift(r)}>Lift it</button></li>)}</ul> : <p className="raise-says">We hold nothing against anybody. Sanctions are put on in talks with a country.</p>}</section>
      </div>
    </div>
  );
}
