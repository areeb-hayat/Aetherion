/** Who makes what (docs/SPEC_DOMINATION.md 12.6): every design on offer, from whom, for how much and how soon; the right to build it ourselves; and what stands in the way, with the button that solves it. */
import { useEffect, useMemo, useState } from 'react';
import { BOARD, DESIGNS, loadOf, unitOf, type PlantKind } from '@/config/armsDictionary';
import { modelByCode } from '@/config/models';
import { purposeOf } from '@/config/purpose';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { pathShot } from '@/features/hud/PathCard';
import { Shot } from '@/features/living/Shot';
import { armsSellers, needOf } from '@/store/armsOrders';
import { keepSecret, keptSecret } from '@/store/armsWishes';
import { nm, TURN_H } from '@/store/dealCase';
import { sendDeal } from '@/store/dealDesk';
import { useDeals } from '@/store/dealState';
import { openFactory } from '@/store/factoryOpen';
import { playerActor } from '@/store/diplomacyStore';
import { showPath } from '@/store/askOrder';
import { closeMarket, useMarket } from '@/store/marketOpen';
import { openMeeting } from '@/store/meeting';
import { mayMake, plantsOf } from '@/store/plants';
import { PLANT_BY_CODE } from '@/config/armsDictionary';
import { useSimStore } from '@/store/simStore';
import { fairAsk, type LotKind } from '@/store/usedMarket';
import { licencesFor } from '@/store/weaponSellers';
import { Flag } from '@/ui/Flag';
import { useNewOffers } from './newOffers';
import { Card, Count, flagOf } from './parts';

export const PLANT_KIND: Record<PlantKind, LotKind> = { VEHICLE: 'land', ARMS: 'land', AIRCRAFT: 'air', SHIP: 'sea', MISSILE: 'missiles' };
export const piecesOf = (d: string): number => unitOf(d)?.size ?? loadOf(d);
/** Why it costs what it costs today. */
export function priceSays(design: string): string {
  const n = needOf(design), pct = Math.round(Math.abs(n.add) * 100), who = `${n.makers} ${n.makers === 1 ? 'country makes' : 'countries make'} such things, and ${n.orders || 'no'} order${n.orders === 1 ? '' : 's'} wait${n.orders === 1 ? 's' : ''}`;
  return pct ? `${who}: ${pct}% ${n.add > 0 ? 'dearer' : 'cheaper'} than usual.` : `${who}: the usual price.`;
}

export function Makers({ kind }: { kind: LotKind | 'all' }) {
  const pick = useMarket((s) => s.pick), [lots, setLots] = useState(1), [msg, setMsg] = useState(''), me = playerActor() ?? '', turn = useSimStore((s) => Math.floor(s.gameHours / TURN_H)), arms = useDeals((s) => s.arms), learning = useDeals((s) => s.learning); useDeals((s) => s.secret);
  const list = useMemo(() => { void turn; void arms; return (Object.keys(BOARD) as PlantKind[]).filter((k) => kind === 'all' || PLANT_KIND[k] === kind).flatMap((k) => Object.keys(DESIGNS).filter((d) => DESIGNS[d].kind === k)).map((d) => ({ d, n: armsSellers(d).filter((x) => !x.why).length, own: mayMake(me, d) })); }, [kind, turn, arms, me]);
  const design = pick && list.some((x) => x.d === pick) ? pick : list[0].d, { rows, count } = useNewOffers(design, lots), own = list.find((x) => x.d === design)!.own, site = plantsOf().find((s) => s.nation === me && PLANT_BY_CODE.get(s.code) === DESIGNS[design].kind);
  const licences = useMemo(() => { void turn; void learning; return own ? [] : licencesFor(design).slice(0, 4); }, [design, own, turn, learning]);
  useEffect(() => { setMsg(''); setLots(1); }, [design]);
  const yes = rows.filter((r) => r.deal), no = rows.filter((r) => !r.deal), name = DESIGNS[design].name, talk = (n: string) => { closeMarket(); openMeeting(n); };
  return (<>
    <div className="mk-grid hud-scroll" data-testid="market-new">{list.map(({ d, n, own: ours }) => <Card key={d} id={d} shot={pathShot(d)} name={DESIGNS[d].name} under={`${ours ? 'We build it, ' : ''}${n ? `${n} ${n === 1 ? 'sells' : 'sell'} it` : ours ? 'nobody else sells it' : 'Nobody sells it'}`} price={`about ${money(fairAsk({ goods: { design: d, count: piecesOf(d) } }))}`} on={design === d} dim={!ours && !n} pick={() => useMarket.setState({ pick: d })} />)}</div>
    <aside className="fac-side" data-testid="market-makers"><Shot src={pathShot(design)} className="fac-large" /><h3>{name}</h3>
      <div className="fac-mid hud-scroll"><p>{purposeOf(design)}</p>
        {own ? (<>
          <p className="fac-note">{site ? 'We build it ourselves.' : 'We know how, and have no factory for it.'}</p>
          <button data-noorder data-plain className="fac-two" onClick={() => { closeMarket(); if (site) openFactory(site.id); else showPath(design); }}>{site ? 'To our factory' : 'Show what it takes'}</button>
          <label className="mk-secret"><input type="checkbox" checked={keptSecret(design)} onChange={(e) => keepSecret(design, e.target.checked)} />Keep it secret: nobody asks for it, and spies do not find it. We cannot sell it.</label>
        </>) : <button data-noorder data-plain className="fac-two" onClick={() => { closeMarket(); showPath(design); }}>What it takes to build our own</button>}
        <h4>Built for us</h4>
        <Count n={count} least={lots <= 1} most={lots >= 4} step={(by) => setLots(lots + by)} says={`A third is paid at signing, the rest by the turn. ${priceSays(design)}`} />
        {yes.map((r) => <div key={r.seller} data-seller={r.seller} className="mk-maker"><Flag iso2={flagOf(r.seller)} className="h-4" /><span><b>{nm(r.seller)}</b><small>{money(r.price * count)}, the first in {turnsText(r.turns)}</small></span><button data-plain className="fac-two" onClick={() => { const s = sendDeal(r.deal!); setMsg(s.ok ? `Ordered from ${nm(r.seller)}.` : s.reason ?? 'They say no'); }}>Order</button></div>)}
        {!yes.length && <p>{rows.length ? 'Nobody will build it for us now.' : 'Nobody else has a factory that can make it.'}</p>}
        {no.length > 0 && <details><summary>{no.length} will not</summary>{no.map((r) => <div key={r.seller} className="mk-maker"><Flag iso2={flagOf(r.seller)} className="h-4" /><span><b>{nm(r.seller)}</b><small>{r.why}</small></span><button data-noorder data-plain className="fac-two" onClick={() => talk(r.seller)}>Talk</button></div>)}</details>}
        {!own && modelByCode.has(design) && (<><h4>The right to build it ourselves</h4>
          {licences.map((r) => <div key={r.id} data-licence={r.id} className="mk-maker"><Flag iso2={flagOf(r.id)} className="h-4" /><span><b>{nm(r.id)}</b><small>{r.deal ? `${money(r.price)}, then ${turnsText(r.turns)} to tool up` : r.why}</small></span>{r.deal ? <button data-plain className="fac-two" onClick={() => { const s = sendDeal(r.deal!); setMsg(s.ok ? `${nm(r.id)} sends us the drawings.` : s.reason ?? 'They say no'); }}>Sign</button> : <button data-noorder data-plain className="fac-two" onClick={() => talk(r.id)}>Talk</button>}</div>)}
          {!licences.length && <p>Nobody has it to give.</p>}</>)}</div>
      {msg && <p role="status" className="fac-note">{msg}</p>}
    </aside>
  </>);
}
