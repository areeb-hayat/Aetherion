/** The card beside the map when something of the top bar is asked for (docs/SPEC_SHIP.md 5): what comes in, what goes out, how long it lasts. The map shows where. */
import { CAUSE_WORDS, deadOf, type Cause } from '@/store/census';
import { SHADE_COLOR, shadeFor, shadeOf, usePeopleMap, type ShadeId } from '@/store/shades';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { DRAWINGS } from '@/config/mapArt';
import { useEffect } from 'react';
import { useMemo, useState } from 'react';
import { DESIGNS } from '@/config/armsDictionary';
import { amountNumber, amountOf } from '@/lib/amount';
import { givers } from '@/sim/stockpiles';
import { REAL } from '@/config/realGoods';
import { BAR_STOCKS, STOCKS, SHORT_BITES, type StockId } from '@/config/stockpiles';
import { compact, money, signedMoney } from '@/lib/format';
import { forTurns } from '@/lib/turnText';
import { MAP_LIGHT } from '@/config/mapLook';
import { askedOf } from '@/store/asked';
import { useSettingsStore } from '@/store/settingsStore';
import { whyOf } from '@/store/whyMoved';
import { isFull, netOf, valuesNow, VALUES, type ValueId } from '@/store/barFacts';
import { askBuild, openTopic, showPlace } from '@/store/askOrder';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { legitimacyParts } from '@/sim/regime';
import { nextTurnMoney } from '@/store/nextTurn';
import { popFactsFor, popsFor } from '@/sim/popsView';
import { angerCauses } from '@/sim/pops';
import { POP_LABEL } from '@/config/pops';
import { deals, posts, stockView, whoUses, type StockRow, type UseLine } from '@/store/stockpiles';
import { Choice, useTrade } from '@/features/trade/common';
import { BuyGood, Running, SellGood } from '@/features/trade/Good';
import { chancesFor, noChanceWhy, placesOf, sourcesOf } from '@/store/sources';
import { useRegimeStore } from '@/store/regimeStore';
import { usePrestige } from '@/store/prestige';
import { INFLUENCE, type SourceId } from '@/config/influence';
import { useInfluence } from '@/store/influence';
import { influenceNext, influenceRows } from '@/store/influenceIncome';
import { influenceWays } from '@/store/influenceWays';
import { useSimStore } from '@/store/simStore';
import { useUIStore, type Subject } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { provincesOf } from '@/store/worldStore';
import { startBlock } from '@/store/buildings';
import { peopleOf } from '@/store/provinceLife';
import { openPage } from '@/store/pages';
import { Button } from '@/ui/kit';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { CardFrame } from './CardFrame';
import { FindCard } from './FindCard';
import { ForceCard } from './ForceCard';
import { PowerCard } from './PowerCard';
import { useNow } from './useNow';

const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const close = () => useUIStore.getState().openSubject(null);
type Tone = 'good' | 'war' | 'info' | 'muted';
const FILL: Record<Tone, string> = { good: 'bg-th-good', war: 'bg-th-war', info: 'bg-th-info', muted: 'bg-th-muted' };

/** A picture, a bar and a figure: one line of the sum. */
/** What goes out: "−16", and a plain "0" when nothing does. */
const less = (id: StockId, v: number) => (v > 0 ? `−${amountNumber(id, v)}` : '0');

export function BarRow({ icon, label, value, of, text, tone }: { icon: PaintedName; label: string; value: number; of: number; text: string; tone: Tone }) {
  return (
    <div title={label} className="flex min-h-10 items-center gap-3">
      <Painted name={icon} size={20} title={label} />
      <span className="min-w-0 flex-1"><span className="mb-1 flex items-baseline justify-between gap-2"><span className="text-th-micro text-th-muted">{label}</span><b className="shrink-0 whitespace-nowrap text-th-row">{text}</b></span><span className="block h-2 bg-th-hair"><span className={`block h-2 ${FILL[tone]}`} style={{ width: `${Math.max(value > 0 ? 3 : 0, Math.min(100, (100 * value) / Math.max(1e-9, of)))}%` }} /></span></span>
    </div>
  );
}
const percent = (n: number): string => `${n < 0 ? '−' : n > 0 ? '+' : ''}${Math.abs(n)}%`;
/** What the colours on the map say. */
function Key({ id }: { id: StockId }) {
  const { made, could } = askedOf({ kind: 'stock', id }), A = MAP_LIGHT[useSettingsStore((s) => s.light)].asked;
  const line = (color: string, n: number, text: string) => <p className="flex min-h-6 items-center gap-2 text-th-row"><span aria-hidden className="h-4 w-4 shrink-0 border-th border-th-line" style={{ background: color }} /><b>{n}</b>{text}</p>;
  return <div data-testid="map-key" className="mb-3 border-b border-th-hair pb-3">{line(A.made, made.size, givers(id).length ? ' places with works on it' : ' places make it')}{givers(id).length > 0 && line(A.could, could.size, ' have it and give little: no works yet')}</div>;
}
const Head = ({ children }: { children: string }) => <h3 className="mb-1 mt-4 border-t border-th-hair pt-3 text-th-row font-semibold">{children}</h3>;
function PlaceRow({ pid, text, onClick }: { pid: number; text: string; onClick?: () => void }) {
  return <button data-noorder onClick={onClick ?? (() => showPlace(pid))} className="flex min-h-8 w-full items-center justify-between gap-2 bg-transparent px-2 text-left text-th-row hover:bg-th-header"><span className="min-w-0 truncate">{place(pid)}</span><b className="shrink-0">{text}</b></button>;
}

/** One page for one good: what comes and goes, and the three ways to change it. */
function Stock({ id }: { id: StockId }) {
  const me = playerActor() ?? '', r = stockView(me).find((x) => x.id === id)!, lines = whoUses(me, id), net = netOf(r), side = useTrade((s) => s.side);
  const top = Math.max(r.mined, r.bought, r.sold, 0.1, ...lines.map((l) => l.amount)), still = Math.abs(net) < 0.005 * Math.max(r.used, 1), name = STOCKS[id].label.toLowerCase(), bill = deals().filter((d) => d.get.bag?.[id] && d.give.money && !d.waited).reduce((n, d) => n + d.give.money! * d.arrives, 0), asked = posts().filter((p) => p.res === id && p.bids?.length).length;
  return (
    <CardFrame title={STOCKS[id].label} icon={<Painted name={id} size={32} />} onClose={close}>
      <LastTurn id={id} />
      {!isBar(id) && <p data-testid="good-for" className="mb-2 border-l-4 border-th-line pl-3 text-th-row">{STOCKS[id].use}{id === 'BLAST' ? enoughFor(r.stock) : ''}</p>}
      <p className="mb-2 text-th-row"><b className="text-th-title">{amountOf(id, r.stock)}</b> held{r.short ? <b className="text-th-war">, only {Math.round(r.fill * 100)}% of the need is met</b> : r.turnsLeft !== null && !still ? <span className={r.turnsLeft < 6 ? 'font-semibold text-th-war' : ''}>, lasts {forTurns(r.turnsLeft)}</span> : isFull(r) && (net > 0 || r.rested > 0) ? r.rested > 0 ? ', and the store is full: the works rest' : ', and the store is full: what we make on top is lost' : still ? ', and steady' : ', and growing'}</p>
      <BarRow icon="build" label="We make" value={r.mined} of={top} text={`+${amountNumber(id, r.mined)}`} tone="good" />
      <BarRow icon="trade" label="From abroad" value={r.bought} of={top} text={`+${amountNumber(id, r.bought)}`} tone="info" />
      {lines.map((l) => <UseRow key={l.id} l={l} id={id} top={top} />)}
      {r.sold > 0 && <BarRow icon="money" label="Sold abroad" value={r.sold} of={top} text={less(id, r.sold)} tone="muted" />}
      <p data-testid="good-net" className="mt-2 flex items-baseline justify-between gap-2 border-t border-th-ink pt-2 text-th-row"><span>A turn, in {REAL[id].unit === 't' ? 'tonnes' : REAL[id].unit}{bill > 0 && <span className="text-th-muted">, for {money(bill)}</span>}</span><b className={`text-th-title ${still ? '' : net < 0 ? 'text-th-war' : 'text-th-good'}`}>{still ? '0' : `${net < 0 ? '−' : '+'}${amountNumber(id, Math.abs(net))}`}</b></p>
      {isFull(r) && side !== 'sell' && <Overflow id={id} />}
      <div className="mb-3 mt-3"><Choice label={`What to do about ${name}`} value={side} onChange={(v) => useTrade.setState({ side: v })} options={[{ v: 'buy' as const, text: 'Buy' }, { v: 'sell' as const, text: asked ? 'Sell: answered' : 'Sell' }, { v: 'make' as const, text: 'Make more' }]} /></div>
      {side !== 'make' && <Running id={id} way={side} />}
      {side === 'buy' ? <BuyGood key={id} me={me} id={id} row={r} /> : side === 'sell' ? <SellGood key={id} id={id} row={r} /> : <MakeMore id={id} r={r} />}
    </CardFrame>
  );
}
/** A full store: what comes on top is lost, so it offers the two ways out. */
function Overflow({ id }: { id: StockId }) {
  const depot = ['OIL', 'FOOD', 'AMMO'].includes(id) ? provincesOf(playerActor() ?? '').filter((p) => startBlock('TRN-06', p) === null).sort((a, b) => peopleOf(b) - peopleOf(a))[0] : undefined;
  return <div className="mt-2 flex gap-2" data-testid="overflow"><Button kind="primary" className="flex-1" data-noorder onClick={() => useTrade.setState({ side: 'sell' })}>Sell what is over</Button>{depot !== undefined && <Button className="flex-1" data-noorder onClick={() => openPage({ kind: 'build', pid: depot, code: 'TRN-06' })}>Build a supply depot</Button>}</div>;
}
const isBar = (id: StockId) => BAR_STOCKS.includes(id);
/** How many of the missiles we can make the explosives in store would fill. */
const enoughFor = (have: number): string => { const m = Object.values(DESIGNS).filter((d) => d.kind === 'MISSILE' && (d.needs.BLAST ?? 0) > 0 && d.name === 'Cruise missile')[0]; return m ? `. What we hold fills ${Math.floor(have / m.needs.BLAST!).toLocaleString('en-US')} cruise missiles.` : ''; };
const USE_ICON: Record<UseLine['id'], PaintedName> = { people: 'people', old: 'build', fires: 'volt', built: 'build', make: 'build', forces: 'soldiers', march: 'soldiers', sold: 'money' };
const USE_GO: Partial<Record<UseLine['id'], () => void>> = { people: () => openTopic('nation.living'), fires: () => useUIStore.getState().openSubject({ kind: 'grid', id: 'grid' }), make: () => openTopic('build.now'), forces: () => openTopic('army.strength'), march: () => openTopic('army.strength') };
/** One line of what is used: a click opens who it is, or the list of our buildings that take it. */
function UseRow({ l, id, top }: { l: UseLine; id: StockId; top: number }) {
  const [open, setOpen] = useState(false), go = l.of?.length ? () => setOpen(!open) : USE_GO[l.id];
  return (<div data-use={l.id}>
    <button data-noorder data-plain disabled={!go} aria-expanded={l.of?.length ? open : undefined} onClick={go} className="block w-full text-left hover:bg-th-header disabled:hover:bg-transparent"><BarRow icon={USE_ICON[l.id]} label={`${l.label}${go ? ' ›' : ''}`} value={l.amount} of={top} text={less(id, l.amount)} tone={l.id === 'forces' || l.id === 'march' ? 'war' : 'muted'} /></button>
    {open && l.of!.map((x) => <p key={x.code} className="flex min-h-8 items-center justify-between gap-2 border-b border-th-hair pl-8 text-th-row"><span>{x.name}{x.many >= 1.5 ? `, ${Math.round(x.many)}` : ''}</span><b>{less(id, x.amount)}</b></p>)}
  </div>);
}
function MakeMore({ id, r }: { id: StockId; r: StockRow }) {
  const chances = chancesFor(id), sources = sourcesOf(id);
  return (<>
    {r.used > 0 && <p data-testid="own-share" className="mb-2 text-th-row">{r.mined >= r.used ? <><b>All we use is our own</b>, and {amountOf(id, r.mined - r.used)} a turn is left over.</> : <><b>{Math.round((r.mined / r.used) * 100)}%</b> of what we use is our own.</>} <span className="text-th-muted">{r.short && SHORT_BITES[id] ? SHORT_BITES[id] : STOCKS[id].use}</span></p>}
    <Key id={id} />
    {chances.slice(0, 5).map((c) => <PlaceRow key={c.pid} pid={c.pid} text={`+${amountOf(id, c.gain)}`} onClick={() => askBuild(c)} />)}
    <p className="px-2 text-th-micro text-th-muted">{chances.length ? 'Click one here or on the map to build there.' : noChanceWhy(id)}</p>
    {sources.length > 0 && <><Head>Our best places</Head>{sources.slice(0, 4).map((s) => <PlaceRow key={s.pid} pid={s.pid} text={`+${amountOf(id, s.amount)}`} />)}</>}
  </>);
}

const MOOD = ['The strongest anger', 'Where it is worst'];
/** What moved it last turn, where that was a lot. */
function LastTurn({ id }: { id: string }) { const why = whyOf(id); return why ? <p data-testid="why-moved" className="mb-3 border-l-4 border-th-action pl-3 text-th-row"><span className="text-th-muted">Last turn: </span>{why.split(': ')[0]}{why.includes(': ') && <b className="ml-2 whitespace-nowrap font-semibold">{why.split(': ')[1]}</b>}</p> : null; }

const LINE_ICON: Partial<Record<SourceId, PaintedName>> = { standing: 'prestige', friends: 'support', allies: 'ally', treaties: 'calm', exercises: 'soldiers', wonders: 'map', seat: 'people' };
/** Where our Influence comes from, a turn, and what would bring more. */
function InfluenceFacts({ me }: { me: string }) {
  const rows = influenceRows(me), top = Math.max(1, ...rows.map((r) => Math.abs(r.sum))), sum = rows.reduce((n, r) => n + r.sum, 0), full = influenceNext(me) < sum - 0.05, ways = useMemo(() => influenceWays(), [useSimStore.getState().gameHours, useDiplomacyStore.getState().rev, me]), log = useInfluence((s) => s.log).slice(0, 4);
  const one = (n: number) => `${n < 0 ? '−' : '+'}${(Math.round(Math.abs(n) * 100) / 100).toLocaleString('en-US')}`;
  return (<div data-testid="influence-card">
    {rows.map((r) => <BarRow key={r.id} icon={r.sum < 0 ? 'denounce' : LINE_ICON[r.id] ?? 'influence'} label={r.n > 1 && r.id !== 'standing' ? `${r.label}: ${r.n}` : r.label} value={Math.abs(r.sum)} of={top} text={one(r.sum)} tone={r.sum < 0 ? 'war' : 'good'} />)}
    <p data-testid="influence-sum" className="mt-2 flex items-baseline justify-between gap-2 border-t border-th-ink pt-2 text-th-row"><span>A turn{full && <span className="text-th-war">, but we can hold no more than {INFLUENCE.most}</span>}</span><b className="text-th-title text-th-good">{one(sum)}</b></p>
    {ways.length > 0 && <><Head>How to earn more</Head>{ways.map((w) => <div key={w.id} data-way={w.id} className="flex items-center gap-2 border-b border-th-hair py-2 last:border-b-0"><Painted name={w.icon} size={24} /><span className="min-w-0 flex-1 text-th-row"><b className="block">{w.says}</b><small className="text-th-label text-th-muted">{w.why}</small></span><b className="shrink-0 text-th-row text-th-good">{one(w.gain)}</b><Button onClick={w.go}>{w.button}</Button></div>)}</>}
    {log.length > 0 && <><Head>Spent lately</Head>{log.map((e, i) => <p key={i} className="flex min-h-8 items-center justify-between gap-2 border-b border-th-hair py-1 text-th-row last:border-b-0"><span className="min-w-0">{e.why}</span><b>{one(e.delta)}</b></p>)}</>}
  </div>);
}
/** What the colours on the map say: of the provinces from far, of the zones close by. */
function ShadeKey({ of }: { of: 'people' | 'money' }) {
  const growth = usePeopleMap((s) => s.growth), id: ShadeId = shadeFor(of, growth)!, light = useSettingsStore((s) => s.light), [close, setClose] = useState(false), C = SHADE_COLOR[id][light], say = id === 'money' ? money : id === 'growth' ? percent : compact;
  useEffect(() => { const look = () => setClose(mapControl.altitude() < DRAWINGS.zones); look(); return onMapFrame(look); }, []);
  const s = shadeOf(id), cuts = close ? s.zoneCuts : s.cuts;
  return (
    <div data-testid="shade-key" className="mb-3">
      {of === 'people' && <div role="tablist" className="mb-2 flex gap-2">{([[false, 'How many'], [true, 'How they grow']] as const).map(([v, label]) => <button key={label} role="tab" data-noorder data-plain aria-selected={growth === v} data-testid={v ? 'map-growth' : 'map-people'} onClick={() => usePeopleMap.setState({ growth: v })} className={`min-h-8 flex-1 border-th px-2 text-th-row ${growth === v ? 'border-th-ink bg-th-header font-semibold' : 'border-th-hair bg-transparent'}`}>{label}</button>)}</div>}
      <Head>{id === 'growth' ? 'More or fewer people, in a year' : `${id === 'money' ? 'What a' : 'People in a'} ${close ? 'zone' : 'province'}${id === 'money' ? ' makes, a turn' : ''}`}</Head>
      <div className="flex border border-th-ink">{[0, ...cuts].map((_, i) => <i key={i} className="h-4 flex-1" style={{ background: C[i] }} />)}</div>
      <div className="flex text-th-micro">{[0, ...cuts].map((n, i) => <span key={i} className="flex-1">{i ? say(n) : id === 'growth' ? 'less' : 'fewer'}</span>)}</div>
      {!close && id !== 'growth' && <p className="mt-2 text-th-micro text-th-muted">Come closer to see every zone.</p>}
    </div>
  );
}
function Value({ id }: { id: ValueId }) {
  const me = playerActor() ?? '', now = valuesNow(), v = VALUES[id], h = useSimStore.getState().gameHours, places = placesOf(id);
  if (!now) return null;
  const text = id === 'money' ? money(now.money) : id === 'people' || id === 'soldiers' ? compact(now[id]) : `${id === 'influence' ? Math.floor(now[id]) : Math.round(now[id])} of 100`;
  return (
    <CardFrame title={v.label} icon={<Painted name={v.icon} size={32} />} onClose={close}>
      <p className="mb-3 text-th-title font-semibold">{text}</p>
      {(id === 'people' || id === 'money') && <ShadeKey of={id} />}
      {id === 'people' && (() => { const l = (Object.entries(deadOf(me)) as [Cause, number][]).sort((a, b) => b[1] - a[1]); return l.length > 0 && <div data-testid="people-dead" className="mb-3"><Head>Killed so far</Head>{l.map(([k, n]) => <p key={k} className="flex min-h-6 items-center justify-between gap-2 text-th-row"><span>{CAUSE_WORDS[k]}</span><b className="text-th-war">{compact(n)}</b></p>)}</div>; })()}
      <LastTurn id={id} />
      {id === 'money' && (() => { const lines = nextTurnMoney().lines, top = Math.max(1, ...lines.map((l) => Math.abs(l.amount))); return lines.map((l) => <BarRow key={l.label} icon={l.amount < 0 ? 'council' : 'money'} label={l.label} value={Math.abs(l.amount)} of={top} text={signedMoney(l.amount)} tone={l.amount < 0 ? 'war' : 'good'} />); })()}
      {id === 'unrest' && (() => { const parts = angerCauses(popFactsFor(me, h), now.unrest), top = Math.max(1, ...parts.map((x) => Math.abs(x.points))); return <><h3 className="mb-1 text-th-row font-semibold">Why</h3>{parts.map((x) => <BarRow key={x.label} icon={x.points > 0 ? 'grumbling' : 'calm'} label={x.label} value={Math.abs(x.points)} of={top} text={`${x.points < 0 ? '−' : '+'}${Math.round(Math.abs(x.points))}`} tone={x.points > 0 ? 'war' : 'good'} />)}<Head>Who is angry</Head></>; })()}
      {(id === 'unrest' || id === 'people') && popsFor(me, h).map((p) => <BarRow key={p.cls} icon={id === 'people' ? 'people' : p.militancy >= 40 ? 'protest' : p.militancy >= 20 ? 'grumbling' : 'calm'} label={POP_LABEL[p.cls]} value={id === 'people' ? p.share * 100 : p.militancy} of={100} text={id === 'people' ? compact(p.share * now.people) : String(Math.round(p.militancy))} tone={id === 'people' ? 'info' : p.militancy >= 40 ? 'war' : 'muted'} />)}
      {id === 'support' && (() => { const parts = legitimacyParts(useRegimeStore.getState().factsFor(me, h)).filter((x) => Math.abs(x.points) >= 0.5), top = Math.max(1, ...parts.map((x) => Math.abs(x.points))); return parts.map((x) => <BarRow key={x.label} icon={x.points < 0 ? 'grumbling' : 'support'} label={x.label} value={Math.abs(x.points)} of={top} text={`${x.points < 0 ? '−' : '+'}${Math.round(Math.abs(x.points))}`} tone={x.points < 0 ? 'war' : 'good'} />); })()}
      {id === 'prestige' && (() => { const log = usePrestige.getState().log.slice(0, 6); return log.length ? log.map((e, i) => <p key={i} className="flex min-h-8 items-center justify-between gap-2 border-b border-th-hair py-1 text-th-row last:border-b-0"><span className="min-w-0">{e.why}</span><b className={e.delta < 0 ? 'text-th-war' : 'text-th-good'}>{e.delta < 0 ? '−' : '+'}{Math.abs(Math.round(e.delta * 10) / 10)}</b></p>) : <p className="text-th-row text-th-muted">Nothing has moved it yet.</p>; })()}
      {id === 'influence' && <InfluenceFacts me={me} />}
      {places.length > 0 && id !== 'prestige' && id !== 'influence' && <><Head>{id === 'support' ? 'Where they are against us: unrest there' : id === 'unrest' ? MOOD[1] : id === 'soldiers' ? 'Where they stand' : id === 'money' ? 'Where most is produced, a turn' : 'Where most live'}</Head>{places.slice(0, 5).map((s) => <PlaceRow key={s.pid} pid={s.pid} text={id === 'unrest' || id === 'support' ? String(Math.round(s.amount)) : id === 'money' ? money(s.amount) : compact(s.amount)} />)}</>}
      <Button className="mt-3 w-full" onClick={() => openTopic(v.topic)}>{BUTTON[id]}</Button>
      {id === 'money' && <Button kind={now.money < 0 ? 'primary' : undefined} className="mt-2 w-full" data-noorder onClick={() => openTopic('nation.debt')}>Get money</Button>}
    </CardFrame>
  );
}
const BUTTON: Record<ValueId, string> = { money: 'Taxes and spending', people: 'How our people live', unrest: 'Laws and calm', support: 'Government', prestige: 'Standing in the world', influence: 'Meet other countries', soldiers: 'Call-up and war work' };

export function SubjectCard({ subject }: { subject: Subject }) {
  useNow();
  return subject.kind === 'stock' ? <Stock id={subject.id} /> : subject.kind === 'force' ? <ForceCard id={subject.id} /> : subject.kind === 'find' ? <FindCard /> : subject.kind === 'grid' ? <PowerCard onClose={close} /> : <Value id={subject.id} />;
}
