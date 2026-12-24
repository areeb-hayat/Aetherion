/** The Arms tab of the Trade panel (A4): who would build us what, what is on order both ways, and the units we would sell. Bare: S13 dresses it. */
import { Country } from '@/ui/Country';
import { Bar } from '@/ui/Bar';
import { useMemo, useState } from 'react';
import { DESIGNS, pieces, type PlantKind } from '@/config/armsDictionary';
import { armsSellers, callOffOrder, lotOf } from '@/store/armsOrders';
import { listUnit, namePrice, quoteDeal, sendDeal, dealWords } from '@/store/dealDesk';
import { useDeals } from '@/store/dealState';
import { TURN_H } from '@/store/dealCase';
import { modelByCode, PLAIN } from '@/config/models';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { unitName } from '@/sim/units';
import { turnsText } from '@/lib/turnText';
import { Button, Section } from '@/ui/kit';
import { Procurement } from '@/features/drawers/army';
import { money } from '@/lib/format';
import { changed, field, nameOf, Line, Note } from './common';

const KINDS: [PlantKind, string][] = [['AIRCRAFT', 'Aircraft'], ['SHIP', 'Ships'], ['VEHICLE', 'Tanks and guns'], ['ARMS', 'For the infantry'], ['MISSILE', 'Missiles']];
/** How near a refusal is to a yes, as told: 49 of the 50 it takes comes before 6 of 50. */
const near = (why: string | null) => { const m = /(-?\d+) of the (\d+)/.exec(why ?? ''); return m ? Number(m[1]) / Number(m[2]) : -9; };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function Arms({ me }: { me: string }) {
  const s = useDeals(), units = useUnitStore((x) => x.units), turn = useSimStore((x) => Math.floor(x.gameHours / TURN_H)), hours = useSimStore.getState().gameHours;
  const [design, setDesign] = useState('AIR-02'), [lots, setLots] = useState(1);
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null), [sure, setSure] = useState<string | null>(null);
  // the price each would sign at, or why it would not: asked of the desk once a turn
  const rows = useMemo(() => {
    void turn;
    return armsSellers(design).map((x) => {
      const ask = { partner: x.seller, turns: 1, give: [], get: [{ kind: 'made' as const, design, count: lotOf(design) * lots, price: x.price }] }, deal = x.why ? null : namePrice(ask), r = deal?.get[0];
      // the desk's own reason, without the name the row already carries
      const why = deal ? null : cap((x.why ?? quoteDeal(ask).says).split(': it ').pop()!.replace(new RegExp(`^${nameOf(x.seller)} `), ''));
      return { ...x, why, deal, price: r?.kind === 'made' ? r.price : x.price, words: deal ? dealWords(deal).get : '' };
    }).sort((a, b) => Number(!a.deal) - Number(!b.deal) || (a.deal ? a.price - b.price : near(b.why) - near(a.why)));
  }, [design, lots, turn, s.arms]);
  const due = (at: number) => { const n = Math.ceil((at - hours) / TURN_H); return n > 0 ? `all by ${n === 1 ? 'next turn' : `${turnsText(n)} from now`}` : 'late'; };
  const order = (k: number) => {
    const d = rows[k].deal!, r = sendDeal(d);
    setSaid(r.ok ? { text: r.waits ? `${nameOf(d.partner)} answers in ${turnsText(r.waits)}.` : `Ordered from ${nameOf(d.partner)}. We pay as they arrive.`, bad: false } : { text: r.reason ?? 'They say no.', bad: true });
    changed();
  };
  const dearest = Math.max(1, ...rows.filter((r) => r.deal).map((r) => r.price));
  const orders = s.arms.filter((o) => o.seller === me || o.buyer === me), listed = units.filter((u) => s.listed.includes(u.id));
  return (
    <div data-testid="arms-market" className="flex flex-col gap-2 p-2">
      <Line label="Buy new">
        <select aria-label="Weapon" value={design} onChange={(e) => { setDesign(e.target.value); setSaid(null); }} className={`${field} flex-1`}>
          {KINDS.map(([kind, label]) => <optgroup key={kind} label={label}>{Object.keys(DESIGNS).filter((d) => DESIGNS[d].kind === kind).map((d) => <option key={d} value={d}>{DESIGNS[d].name}</option>)}</optgroup>)}
        </select>
        <select aria-label="How many" value={lots} onChange={(e) => setLots(Number(e.target.value))} className={field}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n * lotOf(design)}</option>)}</select>
      </Line>
      {said && <Note bad={said.bad}>{said.text}</Note>}
      {rows.length === 0 && <p className="text-th-row text-th-muted">Nobody else has a plant that can make these.</p>}
      {rows.map((r, k) => r.deal && (
        <div key={r.seller} data-seller={r.seller} className="flex items-center gap-2 border-b border-th-hair pb-1 text-th-row">
          <span className="min-w-0 flex-1" title="Paid as they arrive"><b><Country id={r.seller} /></b><span className="block text-th-label text-th-muted">{money(r.price)} each, the first in {turnsText(r.turns)}</span><Bar value={r.price / dearest} color="var(--th-action)" height={5} /></span>
          <Button className="min-h-9 shrink-0" title={r.words} onClick={() => order(k)}>Order</Button>
        </div>
      ))}
      {rows.length > 0 && !rows.some((r) => r.deal) && <p className="text-th-row text-th-muted">Nobody will sell us these now.</p>}
      {rows.some((r) => !r.deal) && (
        <Section id="arms.refused" title="Those who will not" summary={rows.filter((r) => !r.deal).length}>
          {rows.filter((r) => !r.deal).map((r) => <p key={r.seller} data-seller={r.seller} className="border-b border-th-hair py-1 text-th-row last:border-b-0"><b><Country id={r.seller} /></b> <span className="text-th-muted">{r.why}</span></p>)}
        </Section>
      )}
      {orders.length > 0 && <p className="text-th-label font-semibold">On order</p>}
      {orders.map((o) => {
        const ours = o.seller === me, other = nameOf(ours ? o.buyer : o.seller);
        return (
          <div key={o.id} data-order={o.id} className="flex items-center gap-2 border-b border-th-hair pb-1 text-th-row">
            <Country id={ours ? o.buyer : o.seller}>{null}</Country><span className="min-w-0 flex-1">{ours ? `We owe ${other}` : `${other} owes us`} <b>{pieces(o.left, o.design)}</b> of {o.total}, {money(o.price)} each, {due(o.due)}</span>
            {sure === o.id
              ? <><Button kind="danger" className="min-h-9 shrink-0" title="They will think less of us" onClick={() => { const r = callOffOrder(o.id); setSaid(r.ok ? null : { text: r.reason ?? '', bad: true }); setSure(null); changed(); }}>Call it off</Button><Button className="min-h-9 shrink-0" onClick={() => setSure(null)}>Keep</Button></>
              : <Button className="min-h-9 shrink-0" onClick={() => setSure(o.id)}>Cancel</Button>}
          </div>
        );
      })}
      {listed.length > 0 && <p className="text-th-label font-semibold">Ours for sale</p>}
      {listed.map((u) => (
        <div key={u.id} className="flex items-center gap-2 border-b border-th-hair pb-1 text-th-row">
          <span className="min-w-0 flex-1">{unitName(u)} <span className="text-th-muted">{modelByCode.get(u.model ?? PLAIN[u.type] ?? '')?.name}</span></span>
          <Button className="min-h-9 shrink-0" onClick={() => { listUnit(u.id, false); changed(); }}>Keep it</Button>
        </div>
      ))}
      <p className="text-th-label text-th-muted">A unit is put up for sale on its own card. Orders for what our plants make come in under Offers.</p>
      <Procurement />
    </div>
  );
}
