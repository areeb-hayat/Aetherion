/** THE ARMS MARKET (docs/SPEC_CLEAR_PLAY.md 8b): a wide sheet over the map, like the factory's board. What the world sells, what we sell, and what makers would build new for us. At the right the picked one, large, with what can be done about it. */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { motion as M } from '@/config/tokens';
import { BOARD, DESIGNS, loadOf, MISSILE_IDS, unitOf, type PlantKind } from '@/config/armsDictionary';
import { UNIT_TYPES } from '@/config/units';
import { purposeOf } from '@/config/purpose';
import { USED } from '@/config/usedMarket';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { pathShot } from '@/features/hud/PathCard';
import { Shot, shotOfUnit } from '@/features/living/Shot';
import { usePaperStore } from '@/features/theatre/paperStore';
import { useNewOffers } from './newOffers';
import { Orders } from './Orders';
import { lifeOf, YEAR_HOURS } from '@/sim/competence';
import { stance } from '@/sim/diplomacy';
import { unitName, type Unit } from '@/sim/units';
import { useDeals } from '@/store/dealState';
import { nm } from '@/store/dealCase';
import { sendDeal } from '@/store/dealDesk';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { closeMarket, useMarket, type Draft } from '@/store/marketOpen';
import { openTable } from '@/store/meeting';
import { readyList } from '@/store/placing';
import { heldOf, usePlants } from '@/store/plants';
import { keepPerYear } from '@/store/recruit';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import { askedFor, buyUsed, buyWhyNot, canBeSold, fairAsk, kindOf, listGoods, listUnit, listWhyNot, lotIs, openList, ourLots, payWhyNot, setPrice, takeOff, whatIs, type LotKind } from '@/store/usedMarket';
import { useUsed, type Lot } from '@/store/usedState';
import { useWarfare } from '@/store/warfare';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';
import '@/features/factory/factory.css';
import './market.css';

const KINDS: [LotKind | 'all', string][] = [['all', 'All'], ['land', 'Land'], ['air', 'Air'], ['sea', 'Sea'], ['missiles', 'Missiles']];
const PLANT_KIND: Record<PlantKind, LotKind> = { VEHICLE: 'land', ARMS: 'land', AIRCRAFT: 'air', SHIP: 'sea', MISSILE: 'missiles' };
const flagOf = (n: string) => useWorldStore.getState().nations.get(n)?.flag ?? null;
const shotOf = (l: Pick<Lot, 'unit' | 'goods'>) => (l.unit ? shotOfUnit(l.unit) : pathShot(l.goods!.design));
const years = (u: Unit, h: number) => Math.max(0, Math.round((h - (u.born ?? h)) / YEAR_HOURS));
const state = (l: Pick<Lot, 'unit' | 'goods'>, h: number) => (l.unit ? `${years(l.unit, h)} of about ${lifeOf(l.unit)} years old, ${Math.round(l.unit.strength * 100)}% strong` : 'New, from the store');
const sinceWord = (at: number, h: number) => { const n = Math.floor((h - at) / 168); return n <= 0 ? 'since this turn' : `for ${turnsText(n)}`; };
const lookedWord = (n: number, at: number, h: number) => (h - at < 168 && !n ? 'Put up this turn' : `${n ? `${n} looked` : 'Nobody looked'}${h - at < 168 ? '' : `, up ${sinceWord(at, h)}`}`);

function Card({ id, shot, name, under, flag, price, on, dim, pick }: { id: string; shot: string; name: string; under: string; flag?: string | null; price: string; on: boolean; dim?: boolean; pick: () => void }) {
  return (
    <button type="button" data-noorder data-plain data-lot={id} aria-pressed={on} onClick={pick} className={`mk-card ${dim ? 'fac-dark' : ''}`}>
      <Shot src={shot} className="mk-shot" /><b>{name}</b><small>{under}</small><span>{flag !== undefined && <Flag iso2={flag} className="h-4" />}<b>{price}</b></span>
    </button>
  );
}
const Facts = ({ rows }: { rows: [string, React.ReactNode][] }) => <dl>{rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>;

/** Millions, typed or stepped; the fair price stands under it. */
function Price({ value, fair, set }: { value: number; fair: number; set: (v: number) => void }) {
  const [draft, setDraft] = useState(String(Math.round(value / 1e5) / 10)); useEffect(() => setDraft(String(Math.round(value / 1e5) / 10)), [value]);
  const put = (v: number) => set(Math.max(1e5, Math.round(v / 1e5) * 1e5)), typed = () => { const n = parseFloat(draft.replace(/,/g, '')); if (n > 0) put(n * 1e6); else setDraft(String(value / 1e6)); };
  return (
    <div className="mk-price"><span><button type="button" data-noorder data-plain aria-label="Ask less" onClick={() => put(value * 0.95)}>−</button>
      <label>$<input aria-label="Price in millions" inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={typed} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') typed(); }} />M</label>
      <button type="button" data-noorder data-plain aria-label="Ask more" onClick={() => put(value * 1.05)}>+</button></span>
      <small>{value > fair * 1.15 ? 'Dear: few will want it' : value < fair * 0.85 ? 'Cheap: it goes quickly' : 'About what it is worth'}. Fair is {money(fair)}.</small></div>
  );
}

function Theirs({ kind }: { kind: LotKind | 'all' }) {
  const all = useUsed((s) => s.lots), coming = useUsed((s) => s.coming), pick = useMarket((s) => s.pick), h = useSimStore((s) => s.gameHours), me = playerActor() ?? '', [msg, setMsg] = useState('');
  const list = all.filter((l) => l.seller !== me && (kind === 'all' || kindOf(l) === kind)).map((l) => ({ l, why: buyWhyNot(l) })).sort((a, b) => Number(!!a.why) - Number(!!b.why) || askedFor(a.l) - askedFor(b.l)), at = list.find((x) => x.l.id === pick) ?? list[0];
  useEffect(() => setMsg(''), [pick]);
  const like = at ? useDiplomacyStore.getState().opinionOf(at.l.seller, me) : 0, pay = at && !at.why ? payWhyNot(at.l) : null, type = at?.l.unit?.type;
  return (<>
    <div className="mk-grid hud-scroll" data-testid="market-sale">
      {list.map(({ l, why }) => <Card key={l.id} id={l.id} shot={shotOf(l)} name={lotIs(l)} under={l.unit ? `${years(l.unit, h)} years old` : 'New'} flag={flagOf(l.seller)} price={money(askedFor(l))} on={at?.l.id === l.id} dim={!!why} pick={() => useMarket.setState({ pick: l.id })} />)}
      {!list.length && <p className="mk-none">Nothing of this kind is for sale this turn. New things come nearly every turn.</p>}
      {coming.map((c) => <div key={c.id} className="mk-card mk-coming"><Shot src={shotOf(c)} className="mk-shot" /><b>{lotIs(c)}</b><small>Bought from {nm(c.from)}</small><span><b>{c.due > h ? `here in ${turnsText(Math.ceil((c.due - h) / 168))}` : 'waits for a base with room'}</b></span></div>)}
    </div>
    <aside className="fac-side" data-testid="market-picked">
      {at ? <><Shot src={shotOf(at.l)} className="fac-large" /><h3>{lotIs(at.l)}</h3>
        <div className="fac-mid hud-scroll"><p>{purposeOf(at.l.unit?.model ?? at.l.goods?.design ?? '') || (type ? UNIT_TYPES[type].label : '')}</p>
          <Facts rows={[['Seller', <span key="s" className="mk-who"><Flag iso2={flagOf(at.l.seller)} className="h-4" />{nm(at.l.seller)}</span>], ['They see us', `${stance(like).label.toLowerCase()}, ${Math.round(like)}`], ['State', state(at.l, h)], ...(type ? [['Keeping it', `${money(keepPerYear(me, type, at.l.unit!.model) / 52)} a turn`] as [string, string]] : []), ['Here in', turnsText(USED.way)]]} />
          {at.l.unit && <p className="fac-note">It served as {unitName({ ...at.l.unit, nation: at.l.seller })}. With us it gets a name of our own.</p>}</div>
        {(msg || at.why || pay) && <p role={msg ? 'alert' : undefined} className="fac-bad">{msg || `${at.why ?? pay}.`}</p>}
        <button data-plain className="fac-go" disabled={!!(at.why ?? pay)} onClick={() => { const r = buyUsed(at.l.id); if (!r.ok) setMsg(r.reason ?? 'Not possible'); }}>Buy it for {money(askedFor(at.l))}</button>
        <div className="fac-more"><button data-noorder data-plain className="fac-two" disabled={!!at.why} title={at.why ?? 'Offer them something else for it'} onClick={() => { closeMarket(); openTable(at.l.seller, { partner: at.l.seller, turns: 1, give: [{ kind: 'money', amount: askedFor(at.l) }], get: [{ kind: 'lot', id: at.l.id }] }); }}>Negotiate</button></div>
      </> : null}
    </aside>
  </>);
}

/** What of ours could be put up, by kind: what stands ready, missiles by the salvo, and every unit that is idle. */
function Choose({ kind }: { kind: LotKind | 'all' }) {
  const me = playerActor() ?? '', units = useUnitStore((s) => s.units), listed = useDeals((s) => s.listed), up = (d: Draft) => useMarket.setState({ draft: d });
  const ready = readyList(me), shells = MISSILE_IDS.filter((id) => heldOf(me, id) >= loadOf(id)), mine = units.filter((u) => u.nation === me && canBeSold(u.type) && !listed.includes(u.id) && !listWhyNot(u)), has = (k: LotKind) => kind === 'all' || kind === k;
  const groups: [string, React.ReactNode[]][] = [
    ['Ready in our factories', ready.filter((r) => has(kindOf({ goods: { design: r.design, count: 1 } }))).map((r) => <Card key={r.design} id={r.design} shot={pathShot(r.design)} name={r.name} under={`${r.n} ready`} price={money(fairAsk({ goods: { design: r.design, count: unitOf(r.design)?.size ?? loadOf(r.design) } }))} on={false} pick={() => up({ design: r.design, count: unitOf(r.design)?.size ?? loadOf(r.design) })} />)],
    ['Missiles in our stores', has('missiles') ? shells.map((id) => <Card key={id} id={id} shot={pathShot(id)} name={DESIGNS[id].name} under={`${heldOf(me, id)} in store`} price={`${money(fairAsk({ goods: { design: id, count: loadOf(id) } }))} for ${loadOf(id)}`} on={false} pick={() => up({ design: id, count: loadOf(id) })} />) : []],
    ['Units of our army', mine.filter((u) => has(kindOf({ unit: u }))).slice(0, 60).map((u) => <Card key={u.id} id={u.id} shot={shotOfUnit(u)} name={unitName(u)} under={whatIs(u)} price={money(fairAsk({ unit: u }))} on={false} pick={() => up({ unit: u.id })} />)],
  ];
  return (
    <div className="mk-choose hud-scroll" data-testid="market-choose"><p><button data-noorder data-plain className="fac-two" onClick={() => useMarket.setState({ draft: null, pick: null })}>Back to what we sell</button> Pick what to put up. It stays ours until it is sold.</p>
      {groups.filter(([, l]) => l.length).map(([t, l]) => <section key={t}><h3>{t}</h3><div className="mk-rows">{l}</div></section>)}
      {!groups.some(([, l]) => l.length) && <p className="mk-none">We have nothing of this kind that stands idle.</p>}
    </div>
  );
}

function DraftSide({ d }: { d: Draft }) {
  const u = useUnitStore((s) => ('unit' in d ? s.units.find((x) => x.id === d.unit) : undefined)), me = playerActor() ?? '', [count, setCount] = useState('design' in d ? d.count : 1);
  const what = 'unit' in d ? { unit: u } : { goods: { design: d.design, count } }, fair = 'unit' in d && !u ? 0 : fairAsk(what), [price, setP] = useState(fair), [msg, setMsg] = useState(''), step = 'design' in d ? unitOf(d.design)?.size ?? loadOf(d.design) : 1, has = 'design' in d ? heldOf(me, d.design) : 0;
  if ('unit' in d && !u) return <aside className="fac-side" />;
  const more = (n: number) => { const c = Math.max(step, Math.min(Math.floor(has / step) * step, n)); setP(Math.round((price / Math.max(1, count)) * c)); setCount(c); };
  const go = () => { const r = 'unit' in d ? listUnit(d.unit, true, price) : listGoods(d.design, count, price); if (r.ok) useMarket.setState({ draft: null, pick: 'unit' in d ? d.unit : null }); else setMsg(r.reason ?? 'Not possible'); };
  const why = u ? listWhyNot(u) : null;
  return (
    <aside className="fac-side" data-testid="market-draft"><Shot src={shotOf(what)} className="fac-large" /><h3>{u ? unitName(u) : lotIs(what)}</h3>
      <div className="fac-mid hud-scroll"><p>{u ? 'It stays ours, and may fight, until somebody buys it. Its people come home then.' : 'It leaves our store until it is sold, or taken back.'}</p>
        {'design' in d && has >= step * 2 && <div className="mk-price"><span><button type="button" data-noorder data-plain aria-label="Fewer" disabled={count <= step} onClick={() => more(count - step)}>−</button><label>{count}</label><button type="button" data-noorder data-plain aria-label="More" disabled={count + step > has} onClick={() => more(count + step)}>+</button></span><small>We hold {has}.</small></div>}
        <Price value={price} fair={fair} set={setP} /></div>
      {(msg || why) && <p role="alert" className="fac-bad">{msg || `${why}.`}</p>}
      <button data-plain className="fac-go" disabled={!!why} onClick={go}>Put it up for {money(price)}</button>
      <div className="fac-more"><button data-noorder data-plain className="fac-two" onClick={() => useMarket.setState({ draft: null })}>Not now</button></div>
    </aside>
  );
}

function Ours({ kind }: { kind: LotKind | 'all' }) {
  useDeals((s) => s.listed); useDeals((s) => s.offers); useUsed((s) => s.ours); useUsed((s) => s.looks); useUsed((s) => s.asks); useUnitStore((s) => s.rev);
  const draft = useMarket((s) => s.draft), pick = useMarket((s) => s.pick), h = useSimStore((s) => s.gameHours), list = ourLots().filter((l) => kind === 'all' || kindOf(l) === kind), at = list.find((l) => l.id === pick) ?? list[0], [adding, setAdding] = useState(false);
  useEffect(() => { if (draft) setAdding(false); }, [draft]);
  if (adding && !draft) return <><Choose kind={kind} /><aside className="fac-side"><p className="mk-none">Pick something at the left: its price is proposed here.</p><button data-noorder data-plain className="fac-two" onClick={() => setAdding(false)}>Not now</button></aside></>;
  return (<>
    <div className="mk-grid hud-scroll" data-testid="market-ours">
      <button type="button" data-noorder data-plain data-testid="market-add" className="mk-card mk-add" onClick={() => { useMarket.setState({ draft: null }); setAdding(true); }}><b>+</b><span>Put something up</span></button>
      {list.map((l) => <Card key={l.id} id={l.id} shot={shotOf(l)} name={l.unit ? unitName(l.unit) : lotIs(l)} under={l.busy ? `${l.busy}: nobody can buy it now` : lookedWord(l.looks.length, l.since, h)} price={money(l.price)} on={!draft && at?.id === l.id} dim={!!l.busy} pick={() => useMarket.setState({ pick: l.id, draft: null })} />)}
    </div>
    {draft ? <DraftSide key={JSON.stringify(draft)} d={draft} /> : at ? (
      <aside className="fac-side" data-testid="market-picked"><Shot src={shotOf(at)} className="fac-large" /><h3>{at.unit ? unitName(at.unit) : lotIs(at)}</h3>
        <div className="fac-mid hud-scroll"><p>{at.unit ? `${whatIs(at.unit)}. ${state(at, h)}.` : 'New, from the store.'} On the market {sinceWord(at.since, h)}.</p>
          <Price value={at.price} fair={fairAsk(at)} set={(v) => setPrice(at.id, v)} />
          <h4>Who looked</h4>{at.looks.length ? <ul className="mk-looks">{at.looks.map((x) => <li key={x.by}><Flag iso2={flagOf(x.by)} className="h-4" />{nm(x.by)}<small>{x.says === 'dear' ? 'found it too dear' : 'wrote to us'}</small></li>)}</ul> : <p>Nobody yet. A few countries look at the list each turn.</p>}</div>
        <div className="fac-more"><button data-plain className="fac-two" onClick={() => takeOff(at.id)}>Take it back</button></div>
      </aside>) : <aside className="fac-side"><p className="mk-none">We sell nothing now. Put up what we have too much of: a buyer comes with a letter, and we say yes, no, or talk.</p></aside>}
  </>);
}

/** Built new for us by whoever has the factory and the knowledge. */
function New({ kind }: { kind: LotKind | 'all' }) {
  const pick = useMarket((s) => s.pick), [lots, setLots] = useState(1), [msg, setMsg] = useState('');
  const list = (Object.keys(BOARD) as PlantKind[]).filter((k) => kind === 'all' || PLANT_KIND[k] === kind).flatMap((k) => Object.keys(DESIGNS).filter((d) => DESIGNS[d].kind === k)), design = pick && list.includes(pick) ? pick : list[0], { rows, count } = useNewOffers(design, lots);
  useEffect(() => { setMsg(''); setLots(1); }, [design]);
  const yes = rows.filter((r) => r.deal), no = rows.filter((r) => !r.deal);
  return (<>
    <div className="mk-grid hud-scroll" data-testid="market-new">{list.map((d) => <Card key={d} id={d} shot={pathShot(d)} name={DESIGNS[d].name} under={unitOf(d) ? `By the ${unitOf(d)!.word === 'ship' ? 'ship' : unitOf(d)!.word}` : `By ${loadOf(d)}`} price={`about ${money(fairAsk({ goods: { design: d, count: unitOf(d)?.size ?? loadOf(d) } }))}`} on={design === d} pick={() => useMarket.setState({ pick: d })} />)}</div>
    <aside className="fac-side" data-testid="market-makers"><Shot src={pathShot(design)} className="fac-large" /><h3>{DESIGNS[design].name}</h3>
      <div className="fac-mid hud-scroll"><p>{purposeOf(design)}</p>
        <div className="mk-price"><span><button type="button" data-noorder data-plain aria-label="Fewer" disabled={lots <= 1} onClick={() => setLots(lots - 1)}>−</button><label>{count}</label><button type="button" data-noorder data-plain aria-label="More" disabled={lots >= 4} onClick={() => setLots(lots + 1)}>+</button></span><small>A third is paid at signing, the rest by the turn.</small></div>
        {yes.map((r) => <div key={r.seller} data-seller={r.seller} className="mk-maker"><Flag iso2={flagOf(r.seller)} className="h-4" /><span><b>{nm(r.seller)}</b><small>{money(r.price * count)}, the first in {turnsText(r.turns)}</small></span><button data-plain className="fac-two" onClick={() => { const s = sendDeal(r.deal!); setMsg(s.ok ? `Ordered from ${nm(r.seller)}.` : s.reason ?? 'They say no'); }}>Order</button></div>)}
        {!yes.length && <p>{rows.length ? 'Nobody will build it for us now.' : 'Nobody else has a factory that can make it.'}</p>}
        {no.length > 0 && <details><summary>{no.length} will not</summary><ul className="mk-looks">{no.map((r) => <li key={r.seller}><Flag iso2={flagOf(r.seller)} className="h-4" />{nm(r.seller)}<small>{r.why}</small></li>)}</ul></details>}</div>
      {msg && <p role="status" className="fac-note">{msg}</p>}
    </aside>
  </>);
}

function Sheet() {
  const { tab, kind } = useMarket(), sale = useUsed((s) => s.lots.length), ours = useDeals((s) => s.listed.length) + useUsed((s) => s.ours.length), me = playerActor() ?? '', orders = useDeals((s) => s.arms.filter((o) => o.seller === me || o.buyer === me).length);
  const to = (t: typeof tab) => useMarket.setState({ tab: t, pick: null, draft: null });
  return (<>
    <header className="fac-top">
      <div className="fac-name"><h2>Arms market</h2><p>{sale} for sale in the world, {ours ? `${ours} of ours` : 'none of ours'}</p></div>
      <div role="group" aria-label="Kind" className="mk-kinds">{KINDS.map(([k, label]) => <button key={k} data-noorder data-plain aria-pressed={kind === k} onClick={() => useMarket.setState({ kind: k, pick: null })}>{label}</button>)}</div>
      <div role="tablist" aria-label="The market" className="fac-tabs mk-tabs">{([['sale', 'For sale'], ['ours', 'What we sell'], ['new', 'Order new'], ['orders', orders ? `On order, ${orders}` : 'On order']] as const).map(([t, label]) => <button key={t} role="tab" data-noorder data-plain aria-selected={tab === t} onClick={() => to(t)}>{label}</button>)}</div>
      <button data-noorder data-plain className="fac-x" aria-label="Close" title="Close (Esc)" onClick={closeMarket}>×</button>
    </header>
    <div className="fac-body">{tab === 'sale' ? <Theirs kind={kind} /> : tab === 'ours' ? <Ours kind={kind} /> : tab === 'new' ? <New kind={kind} /> : <Orders />}</div>
  </>);
}

export function ArmsMarketHost() {
  const up = useMarket((s) => s.up), box = useRef<HTMLDivElement>(null);
  useSimStore((s) => Math.floor(s.gameHours / 24)); useSimStore((s) => Math.round(s.treasury / 1e6)); usePlants((s) => s.made); useWarfare((s) => s.stocks);
  const asked = useUIStore((s) => s.pick !== null || s.confirm !== null || s.topic !== null || s.thing !== null || s.subject !== null), was = useRef(asked);
  useEffect(() => { if (asked && !was.current) closeMarket(); was.current = asked; }, [asked]);
  useEffect(() => { if (up && asked) useUIStore.setState({ topic: null, thing: null, subject: null, confirm: null, pick: null }); }, [up]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!up) return; openList(); box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.code !== 'Escape' || usePaperStore.getState().message) return; e.stopImmediatePropagation(); e.preventDefault(); closeMarket(); };
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  }, [up]);
  return <AnimatePresence>{up && <motion.section ref={box} tabIndex={-1} key="market" data-hud data-testid="arms-market" data-card-title="Arms market" role="dialog" aria-label="Arms market" className="paper fac pointer-events-auto" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} transition={{ duration: M.duration.base, ease: [0.2, 0.7, 0.3, 1] }}><Sheet /></motion.section>}</AnimatePresence>;
}
