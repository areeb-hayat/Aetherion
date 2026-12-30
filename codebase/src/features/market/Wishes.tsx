/** Who wants what (docs/SPEC_DOMINATION.md 12.6): what other countries look for, what they can spend, whom they fear; and an offer of ours, with the answer they would give before it is sent. */
import { useEffect, useMemo, useState } from 'react';
import { DESIGNS, pieces } from '@/config/armsDictionary';
import { UNIT_TYPES } from '@/config/units';
import { modelByCode } from '@/config/models';
import { money } from '@/lib/format';
import { pathShot } from '@/features/hud/PathCard';
import { Shot } from '@/features/living/Shot';
import { stance } from '@/sim/diplomacy';
import type { Deal } from '@/sim/deals';
import { fairPrice, lotOf, orderSites } from '@/store/armsOrders';
import { wishes, type Wish } from '@/store/armsWishes';
import { nm, TURN_H } from '@/store/dealCase';
import { namePrice, quoteDeal, sendDeal } from '@/store/dealDesk';
import { useDeals } from '@/store/dealState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { showPath } from '@/store/askOrder';
import { askFactory, closeMarket, useMarket } from '@/store/marketOpen';
import { openMeeting } from '@/store/meeting';
import { useSimStore } from '@/store/simStore';
import { kindOf, type LotKind } from '@/store/usedMarket';
import { Flag } from '@/ui/Flag';
import { Count, Facts, flagOf, Price } from './parts';

const PLAIN_OF = (t: string): string | undefined => Object.keys(DESIGNS).find((d) => modelByCode.get(d)?.type === t);
const inKind = (d: string, kind: LotKind | 'all'): boolean => kind === 'all' || kindOf({ goods: { design: d, count: 1 } }) === kind;
const Threats = ({ list }: { list: string[] }) => <span className="mk-who">{list.map((n) => <span key={n} title={nm(n)}><Flag iso2={flagOf(n)} className="h-4" /></span>)}</span>;

export function Wishes({ kind }: { kind: LotKind | 'all' }) {
  const pick = useMarket((s) => s.pick), turn = useSimStore((s) => Math.floor(s.gameHours / TURN_H)), arms = useDeals((s) => s.arms), secret = useDeals((s) => s.secret), rev = useDiplomacyStore((s) => s.rev);
  const list = useMemo(() => { void turn; void arms; void secret; void rev; return wishes().map((w) => ({ ...w, ours: w.ours.filter((d) => inKind(d, kind)), wants: w.wants.filter((t) => { const d = PLAIN_OF(t); return kind === 'all' || (!!d && inKind(d, kind)); }) })).filter((w) => w.ours.length || w.wants.length); }, [kind, turn, arms, secret, rev]);
  const at = list.find((w) => w.buyer === pick) ?? list[0];
  return (<>
    <div className="mk-wants hud-scroll" data-testid="market-wants">
      {list.slice(0, 60).map((w) => { const first = w.ours[0] ?? PLAIN_OF(w.wants[0]); return (
        <button key={w.buyer} type="button" data-noorder data-plain data-wish={w.buyer} aria-pressed={at?.buyer === w.buyer} onClick={() => useMarket.setState({ pick: w.buyer })} className={w.ours.length ? '' : 'mk-far'}>
          {first && <Shot src={pathShot(first)} className="mk-thumb" />}
          <span className="mk-is"><b><Flag iso2={flagOf(w.buyer)} className="h-4" />{nm(w.buyer)}</b><small>{w.wants.length ? `Short of: ${w.wants.slice(0, 3).map((t) => UNIT_TYPES[t].label.toLowerCase().replace(/ squadron$/, '')).join(', ')}` : `Would take our ${DESIGNS[w.ours[0]].name.toLowerCase()}`}</small></span>
          <span className="mk-is">{w.threats.length > 0 && <><small>{w.hurry ? 'At war with' : 'Fears'}</small><Threats list={w.threats} /></>}</span>
          <span className="mk-end"><b>{money(w.purse)}</b><small className={w.close ? 'mk-yes' : ''}>{!w.ours.length ? 'We make nothing for it' : w.close ? 'We can offer' : 'Not close enough'}</small></span>
        </button>); })}
      {!list.length && <p className="mk-none">Nobody looks for anything of this kind now.</p>}
    </div>
    {at ? <Offer key={`${at.buyer}|${kind}`} w={at} /> : <aside className="fac-side" />}
  </>);
}

function Offer({ w }: { w: Wish }) {
  const us = playerActor() ?? '', [design, setDesign] = useState<string | null>(w.ours[0] ?? null), [lots, setLots] = useState(1), [msg, setMsg] = useState(''), [ask, setAsk] = useState<number | null>(null), arms = useDeals((s) => s.arms);
  useEffect(() => { setLots(1); setAsk(null); setMsg(''); }, [design]);
  const count = design ? lotOf(design) * lots : 0, make = (price: number): Deal => ({ partner: w.buyer, turns: 1, give: [{ kind: 'made', design: design!, count, price }], get: [] });
  const named = useMemo(() => { void arms; if (!design) return null; const d = namePrice(make(fairPrice(us, w.buyer, design))), i = d?.give[0]; return i?.kind === 'made' ? i.price : null; }, [design, count, arms]); // eslint-disable-line react-hooks/exhaustive-deps
  const fair = design ? named ?? fairPrice(us, w.buyer, design) : 0, all = ask ?? Math.floor((fair * count) / 1e5) * 1e5, deal = design ? make(all / count) : null, says = deal ? quoteDeal(deal) : null, idle = design ? orderSites(design, count).some((x) => !x.why) : false, like = useDiplomacyStore.getState().opinionOf(w.buyer, us), miss = w.wants.map(PLAIN_OF).find(Boolean);
  const send = () => askFactory({ buyer: w.buyer, design: design!, count, price: all / count, sign: (site) => { const r = sendDeal(deal!, site); setMsg(r.ok ? `Sold: ${pieces(count, design!)} for ${nm(w.buyer)}.` : r.reason ?? 'They say no'); return r; } });
  return (
    <aside className="fac-side" data-testid="market-offer">
      {(design ?? miss) && <Shot src={pathShot((design ?? miss)!)} className="fac-large mk-low" />}<h3>{nm(w.buyer)}</h3>
      <div className="fac-mid hud-scroll">
        <Facts rows={[['They see us', `${stance(like).label.toLowerCase()}, ${Math.round(like)}`], ['Could spend', money(w.purse)], ...(w.threats.length ? [[w.hurry ? 'At war with' : 'Fears', <Threats key="t" list={w.threats} />] as [string, React.ReactNode]] : [])]} />
        {design ? (<>
          <h4>What we could offer</h4>
          <div className="mk-picks">{w.ours.slice(0, 5).map((d) => <button key={d} type="button" data-noorder data-plain aria-pressed={d === design} onClick={() => setDesign(d)}>{DESIGNS[d].name}</button>)}</div>
          <Count n={count} least={lots <= 1} most={lots >= 4 || all / Math.max(1, count) * (count + lotOf(design)) > w.purse} step={(by) => { setLots(lots + by); setAsk(null); }} />
          <Price value={all} fair={fair * count} set={setAsk} />
        </>) : (<><p>We build nothing of what they are short of.</p>{miss && <button data-noorder data-plain className="fac-two" onClick={() => { closeMarket(); showPath(miss); }}>What it takes to build it</button>}</>)}
      </div>
      {design && !msg && <p data-testid="offer-says" className={says?.ok ? 'mk-yes' : 'fac-bad'}>{says?.ok ? 'They would sign this.' : says?.says ?? ''}</p>}
      {msg && <p role="status" className="fac-note">{msg}</p>}
      {design && !idle && <p className="fac-bad">Every factory of ours for it is busy with other orders.</p>}
      {design && <button data-plain data-testid="offer-send" className="fac-go" disabled={!says?.ok || !idle} onClick={send}>Offer it for {money(all)}</button>}
      <div className="fac-more"><button data-noorder data-plain className="fac-two" onClick={() => { closeMarket(); openMeeting(w.buyer); }}>Talk to them</button></div>
    </aside>
  );
}
