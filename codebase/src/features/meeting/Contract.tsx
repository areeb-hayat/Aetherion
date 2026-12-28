/** The paper between the two: what each gives, their answer to it as it stands, what it is worth to us, and the signing (docs/SPEC_CLEAR_PLAY.md 5c, look C). */
import { useMemo, useRef, useState } from 'react';
import { BASES } from '@/config/overseas';
import { designWord } from '@/config/armsDictionary';
import type { Deal, DealItem } from '@/sim/deals';
import { money } from '@/lib/format';
import { typedToUnits, typedUnit, unitsToTyped } from '@/lib/amount';
import { priceOf } from '@/config/influence';
import { lacksInfluence } from '@/store/influence';
import { dealInfluence, giftWarms, giftWhyNot, giveGift, inOurBooks, mend, mostOf, quoteDeal, sendDeal, wantFor, dropOffer, toBuild, type Answer } from '@/store/dealDesk';
import { askFactory } from '@/store/marketOpen';
import { sitesFor } from '@/store/leaseTerms';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { clearDeal, noteDone, undoDeal, useMeeting, writeDeal } from '@/store/meeting';
import { baseName } from '@/store/overseas';
import { useSimStore } from '@/store/simStore';
import { touchStockpiles } from '@/store/stockpiles';
import { useWorldStore } from '@/store/worldStore';
import { lastOrder, order } from '@/store/undo';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { Painted } from '@/ui/icons/Painted';
import { Num } from './Num';
import { iconOf, wordsOf, type Who } from './Chips';

const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const M = 1e6;

/** Once, or so much a turn for so many turns. */
function Term({ i, turns, set }: { i: Extract<DealItem, { kind: 'money' | 'goods' }>; turns: number; set: (x: DealItem) => void }) {
  return (<>
    <select aria-label="Once or every turn" className="meet-pick" value={i.each ? 'turn' : 'once'} onChange={(e) => { const { each: _e, turns: _t, ...rest } = i; set((e.target.value === 'turn' ? { ...rest, each: true, turns } : rest) as DealItem); }}><option value="once">once</option><option value="turn">a turn, for</option></select>
    {i.each && <><Num label="Turns" few least={1} value={i.turns ?? turns} onChange={(n) => set({ ...i, turns: Math.max(1, Math.floor(n)) })} /><span>turns</span></>}
  </>);
}

function Row({ i, who, them, turns, fresh, set, drop }: { i: DealItem; who: Who; them: string; turns: number; fresh: boolean; set: (x: DealItem) => void; drop: () => void }) {
  const picked = useZoneSelect(), most = i.kind === 'money' || i.kind === 'goods' ? mostOf(them, i, who) ?? 0 : 0, have = i.kind === 'money' ? i.amount : i.kind === 'goods' ? i.units : 0;
  const all = (i.kind === 'money' || i.kind === 'goods') && most > 0 && Math.abs(have - most) > most * 0.002 && (
    <button type="button" data-all className="meet-all" title={who === 'us' ? 'All we can spare' : 'All they can spare'} onClick={() => set(i.kind === 'money' ? { ...i, amount: most } : { ...i, units: most })}>All</button>
  );
  const land = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
  return (
    <div className="meet-row" data-row={i.kind}>
      <Painted name={iconOf(i)} size={24} /><span className="meet-what">{wordsOf(them, i, who)}</span>
      {all}
      {i.kind === 'money' && <><Num label="Money" start={fresh} before="$" after="M" value={i.amount / M} onChange={(n) => set({ ...i, amount: Math.round(n * M) })} /><Term i={i} turns={turns} set={set} /></>}
      {i.kind === 'goods' && <><Num label="Amount" start={fresh} wide after={typedUnit(i.res).replace('thousand tonnes', 'K t').replace('thousand barrels', 'K barrels').replace('tonnes', 't')} value={unitsToTyped(i.res, i.units)} onChange={(n) => set({ ...i, units: typedToUnits(i.res, n) })} /><Term i={i} turns={turns} set={set} /></>}
      {i.kind === 'units' && <Num label="How many" start={fresh} least={1} value={i.count} onChange={(n) => set({ ...i, count: Math.max(1, Math.floor(n)) })} />}
      {i.kind === 'made' && <><Num label="How many" start={fresh} least={1} after={designWord(i.count, i.design)} wide value={i.count} onChange={(n) => set({ ...i, count: Math.max(1, Math.floor(n)) })} /><span>at</span><Num label="Price of one" before="$" after="M" value={i.price / M} onChange={(n) => set({ ...i, price: Math.round(n * M) })} /><span>each</span></>}
      {i.kind === 'loan' && <><Num label="Loan" start={fresh} before="$" after="M" value={i.amount / M} onChange={(n) => set({ ...i, amount: Math.round(n * M) })} /><span>at</span><Num label="Interest a year" after="%" value={Math.round(i.rate * 1000) / 10} onChange={(n) => set({ ...i, rate: n / 100 })} /><span>over</span><Num label="Turns to pay back" few least={1} value={i.turns} onChange={(n) => set({ ...i, turns: Math.max(1, Math.floor(n)) })} /><span>turns</span>
        {who === 'them' && <select aria-label="What we pledge" className="meet-pick" value={i.pledge ?? ''} onChange={(e) => set({ ...i, pledge: (e.target.value || undefined) as 'stock' | undefined })}><option value="">nothing pledged</option><option value="stock">our stores pledged</option><option value="stakes">what we own abroad pledged</option></select>}</>}
      {i.kind === 'power' && <><Num label="Gigawatts" few start={fresh} after="GW" value={i.gw} onChange={(n) => set({ ...i, gw: Math.round(n * 100) / 100, pay: i.gw > 0 ? Math.round((i.pay * n) / i.gw / 1e5) * 1e5 : i.pay })} /><span>for</span><Num label="Dollars a turn" before="$" after="M a turn" wide value={i.pay / M} onChange={(n) => set({ ...i, pay: Math.round(n * M) })} /><Num label="Turns" few least={1} value={i.turns} onChange={(n) => set({ ...i, turns: Math.max(1, Math.floor(n)) })} /><span>turns</span></>}
      {i.kind === 'base' && !i.renew && <>
        <select aria-label="Size" className="meet-pick" value={i.size} onChange={(e) => set({ ...i, size: Number(e.target.value) as 1 | 2 | 3 })}>{([1, 2, 3] as const).map((n) => <option key={n} value={n}>{baseName(i.base, n)}</option>)}</select>
        <select aria-label="Where" className="meet-pick" value={i.zone !== undefined ? 'zone' : i.province ?? ''} onChange={(e) => { const v = e.target.value; set(v === 'zone' ? { ...i, province: picked.pid!, zone: picked.zone! } : { ...i, province: Number(v), zone: undefined }); }}>
          {sitesFor(them, i.base).map((s) => <option key={s.province} value={s.province}>{s.name}</option>)}
          {i.zone === undefined && i.province !== undefined && !sitesFor(them, i.base).some((s) => s.province === i.province) && <option value={i.province}>{land(i.province)}</option>}
          {(i.zone !== undefined || (picked.zone !== null && picked.pid !== null && useWorldStore.getState().provinces.get(picked.pid)?.nationId === them)) && <option value="zone">The zone picked on the map ({land(i.zone !== undefined ? i.province! : picked.pid!)})</option>}
        </select>
        <Num label="Rent a year" before="$" after="M a year" wide value={(i.rent ?? 0) / M} onChange={(n) => set({ ...i, rent: Math.round(n * M) })} />
        <select aria-label="Turns of the lease" className="meet-pick" value={i.turns} onChange={(e) => set({ ...i, turns: Number(e.target.value) })}>{[...new Set([...BASES.lease.terms, i.turns ?? BASES.lease.standard])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} turns</option>)}</select>
      </>}
      <button type="button" className="meet-x" aria-label="Take it off" title="Take it off" onClick={drop}>×</button>
    </div>
  );
}

/** How good it is for us: what comes in against what goes out, in our own books. */
function Scale({ d }: { d: Deal }) {
  const b = inOurBooks(d), empty = !b || (b.cost <= 0 && b.gain <= 0), diff = b ? b.gain - b.cost : 0, v = b && !empty ? Math.max(-1, Math.min(1, diff / Math.max(b.cost, b.gain))) : 0;
  return (
    <div data-testid="deal-scale" className="meet-scale">
      <div className="meet-beam"><span style={{ left: `${50 + Math.min(0, v) * 50}%`, width: `${Math.abs(v) * 50}%`, background: v >= 0 ? 'var(--th-good)' : 'var(--th-war)' }} /><i /></div>
      <div className="flex justify-between text-th-label"><span className="text-th-muted">Good for them</span>
        <b className={empty ? 'text-th-muted' : diff >= 0 ? 'text-th-good' : 'text-th-war'}>{empty ? (d.give.length + d.get.length ? 'Even for both' : 'Nothing on the paper yet') : d.get.length === 0 ? `It costs us ${money(b!.cost)}` : d.give.length === 0 ? `Worth ${money(b!.gain)} to us` : `Costs us ${money(b!.cost)}, brings ${money(b!.gain)}: ${money(Math.abs(diff))} ${diff >= 0 ? 'over' : 'under'} what it costs`}</b>
        <span className="text-th-muted">Good for us</span></div>
    </div>
  );
}

export function useAnswer(): { deal: Deal; a: Answer | null; gift: { why: string | null; warms: number } } {
  const deal = useMeeting((s) => s.deal), turn = useSimStore((s) => Math.floor(s.gameHours / 24)), cash = useSimStore((s) => s.treasury), rev = useDiplomacyStore((s) => s.rev);
  return useMemo(() => { void turn; void cash; void rev; const any = deal.give.length + deal.get.length > 0; return { deal, a: any ? quoteDeal(deal) : null, gift: any && !deal.get.length ? { why: giftWhyNot(deal), warms: giftWarms(deal) } : { why: 'no', warms: 0 } }; }, [deal, turn, cash, rev]);
}

export function Contract({ them, says, answer, onSay, back }: { them: string; says: string; answer: ReturnType<typeof useAnswer>; onSay: (s: { text: string; by?: number }) => void; back: () => void }) {
  const me = playerActor() ?? '', { deal, a, gift } = answer, was = useMeeting((s) => s.was.length), offer = useMeeting((s) => s.offer), [signed, setSigned] = useState<string | null>(null), grown = useRef({ give: deal.give.length, get: deal.get.length });
  const fresh = (side: 'give' | 'get', k: number) => k >= grown.current[side] && k === deal[side].length - 1;
  const write = (d: Partial<Deal>) => { grown.current = { give: (d.give ?? deal.give).length, get: (d.get ?? deal.get).length }; setSigned(null); writeDeal(d); };
  const turn = Math.floor(useSimStore.getState().gameHours / 168), regard = () => useDiplomacyStore.getState().opinionOf(them, me);
  const sign = () => { const i = toBuild(deal); if (i) askFactory({ buyer: them, design: i.design, count: i.count, price: i.price, sign: (site) => signAt(site) }); else signAt(); };
  const signAt = (site?: string): { ok: boolean; reason?: string } => {
    const before = regard(), r = order(`Deal with ${nameOf(them)}`, () => sendDeal(deal, site));
    touchStockpiles();
    if (!r.ok) { onSay({ text: r.reason ?? 'They say no.' }); return r; }
    if (offer) dropOffer(offer);
    useMeeting.setState({ offer: null }); noteDone({ them, says: 'Signed a deal', by: Math.round(regard() - before), turn, at: lastOrder() }); setSigned('Signed'); clearDeal(); useMeeting.setState({ was: [] }); grown.current = { give: 0, get: 0 }; onSay({ text: '“Agreed. A pleasure.”', by: Math.max(1, regard() - before) }); return { ok: true };
  };
  const give = () => {
    const before = regard(), r = order(`Gift to ${nameOf(them)}`, () => giveGift(deal)); touchStockpiles();
    if (!r.ok) return onSay({ text: r.reason ?? 'It cannot be given.' });
    const by = regard() - before; noteDone({ them, says: 'Sent a gift', by: Math.round(by), turn, at: lastOrder() }); setSigned('Sent'); clearDeal(); useMeeting.setState({ was: [] }); grown.current = { give: 0, get: 0 }; onSay({ text: '', by });
  };
  const want = () => { const w = wantFor(deal); if (!w) return onSay({ text: a && !a.gap ? `${a.says}.` : '“There is nothing of yours we want for this.”' }); write({ give: w.deal.give, get: w.deal.get, turns: w.deal.turns }); onSay({ text: `“${w.says}.”` }); };
  const fix = () => { if (!deal.get.length) return want(); const w = mend(deal); if (!w) return onSay({ text: a ? `${a.says}.` : '“Put something on the paper first.”' }); write({ give: w.deal.give, get: w.deal.get, turns: w.deal.turns }); onSay({ text: `“${w.says}.”` }); };
  const side = (key: 'give' | 'get', who: Who, title: string) => (
    <section data-side={who} className="pt-4">
      <h3 className="pb-1 text-th-title font-semibold">{title}</h3>
      {deal[key].map((i, k) => <Row key={k} i={i} who={who} them={them} turns={deal.turns} fresh={fresh(key, k)} set={(x) => write({ [key]: deal[key].map((y, q) => (q === k ? x : y)), ...('turns' in x && (x.kind === 'money' || x.kind === 'goods') && x.turns ? { turns: x.turns } : {}) })} drop={() => write({ [key]: deal[key].filter((_, q) => q !== k) })} />)}
      {!deal[key].length && <p className="border-b border-th-hair py-3 text-th-row text-th-muted">{who === 'us' ? 'Nothing yet. Click something on the left.' : 'Nothing yet. Click something on the right.'}</p>}
    </section>
  );
  const price = dealInfluence(deal), poor = lacksInfluence(me, price);
  const any = deal.give.length + deal.get.length > 0, asGift = any && !deal.get.length && gift.why === null;
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="contract">
      <h2 className="meet-head">Agreement between {nameOf(me)} and {nameOf(them)}</h2>
      <div className="hud-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        {signed && !any ? (
          <div data-testid="signed" className="grid h-full place-content-center gap-2 text-center"><p className="meet-stamp">{signed === 'Sent' ? 'Sent' : 'Signed'}</p><p className="text-th-row">{signed === 'Sent' ? 'It is on its way.' : 'It holds from now on. What runs by the turn stands under Deals.'}</p></div>
        ) : <>{side('give', 'us', `${nameOf(me)} gives`)}{side('get', 'them', `${nameOf(them)} gives`)}</>}
      </div>
      <p data-testid="they-say" role="status" className="meet-says">{says}</p>
      <Scale d={deal} />
      <div className="grid grid-cols-2 gap-2 pt-3">
        <button type="button" className="meet-ask" disabled={!any} onClick={want}>What would you want for this?</button>
        <button type="button" className="meet-ask" disabled={!any || !!a?.ok} onClick={fix}>What would make it work?</button>
      </div>
      {poor && a?.ok && <p data-testid="deal-poor" className="pt-2 text-th-row text-th-war">{poor}.</p>}
      <div className="flex items-end gap-4 pt-4">
        {asGift ? <button type="button" data-do="gift" className="meet-go" title={`They like us ${Math.round(gift.warms)} better for it`} onClick={give}>Give it as a gift, +{Math.round(gift.warms)}<small> {priceOf('gift')} Influence</small></button>
          : <button type="button" data-do="sign" className="meet-go" disabled={!a?.ok || !!poor} title={a && !a.ok ? a.says : poor ?? undefined} onClick={sign}>Sign and offer{price ? <small> {price} Influence</small> : null}</button>}
        <div className="flex flex-1 items-center justify-end gap-2">
          <button type="button" className="meet-small" disabled={!was} onClick={() => { grown.current = { give: 99, get: 99 }; undoDeal(); }}>Undo</button>
          <button type="button" className="meet-small" disabled={!any} onClick={() => { grown.current = { give: 0, get: 0 }; clearDeal(); }}>Clear</button>
          <button type="button" className="meet-small" onClick={back}>Back to the talks</button>
        </div>
      </div>
    </div>
  );
}
