/** The card beside the map when something of the top bar is asked for (docs/SPEC_SHIP.md 5): what comes in, what goes out, how long it lasts. The map shows where. */
import { amountNumber, amountOf } from '@/lib/amount';
import { REAL } from '@/config/realGoods';
import { STOCKS, SHORT_BITES, type StockId } from '@/config/stockpiles';
import { compact, money, signedMoney } from '@/lib/format';
import { forTurns } from '@/lib/turnText';
import { MAP_LIGHT } from '@/config/mapLook';
import { askedOf } from '@/store/asked';
import { useSettingsStore } from '@/store/settingsStore';
import { whyOf } from '@/store/whyMoved';
import { isFull, isNatural, netOf, valuesNow, VALUES, type ValueId } from '@/store/barFacts';
import { askBuild, openTopic, openTrade, showPlace } from '@/store/askOrder';
import { playerActor } from '@/store/diplomacyStore';
import { legitimacyParts } from '@/sim/regime';
import { nextTurnMoney } from '@/store/nextTurn';
import { popFactsFor, popsFor } from '@/sim/popsView';
import { angerCauses } from '@/sim/pops';
import { POP_LABEL } from '@/config/pops';
import { stockView, flowsNow } from '@/store/stockpiles';
import { STOCK_IDS } from '@/config/stockpiles';
import { chancesFor, noChanceWhy, placesOf, sourcesOf, suppliesOf } from '@/store/sources';
import { useRegimeStore } from '@/store/regimeStore';
import { usePrestige } from '@/store/prestige';
import { useSimStore } from '@/store/simStore';
import { useUIStore, type Subject } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Button } from '@/ui/kit';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { CardFrame } from './CardFrame';
import { FindCard } from './FindCard';
import { ForceCard } from './ForceCard';
import { useNow } from './useNow';

const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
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
/** What the colours on the map say. */
function Key({ id }: { id: StockId }) {
  const { made, could } = askedOf({ kind: 'stock', id }), A = MAP_LIGHT[useSettingsStore((s) => s.light)].asked;
  const line = (color: string, n: number, text: string) => <p className="flex min-h-6 items-center gap-2 text-th-row"><span aria-hidden className="h-4 w-4 shrink-0 border-th border-th-line" style={{ background: color }} /><b>{n}</b>{text}</p>;
  return <div data-testid="map-key" className="mb-3 border-b border-th-hair pb-3">{line(A.made, made.size, isNatural(id) ? ' places with works on it' : ' places make it')}{isNatural(id) && line(A.could, could.size, ' have it and give little: no works yet')}</div>;
}
const Head = ({ children }: { children: string }) => <h3 className="mb-1 mt-4 border-t border-th-hair pt-3 text-th-row font-semibold">{children}</h3>;
function PlaceRow({ pid, text, onClick }: { pid: number; text: string; onClick?: () => void }) {
  return <button data-noorder onClick={onClick ?? (() => showPlace(pid))} className="flex min-h-8 w-full items-center justify-between gap-2 bg-transparent px-2 text-left text-th-row hover:bg-th-header"><span className="min-w-0 truncate">{place(pid)}</span><b className="shrink-0">{text}</b></button>;
}

function Stock({ id }: { id: StockId }) {
  const me = playerActor() ?? '', r = stockView(me).find((x) => x.id === id)!, f = flowsNow().get(me), k = STOCK_IDS.indexOf(id), home = f?.base[k] ?? 0, forces = f?.extra[k] ?? 0, net = netOf(r);
  const abroad = r.bought + Math.max(0, r.dealt), top = Math.max(r.mined, abroad, home, forces, r.sold, 0.1), chances = chancesFor(id), sources = sourcesOf(id), supplies = suppliesOf(id);
  return (
    <CardFrame title={STOCKS[id].label} icon={<Painted name={id} size={32} />} onClose={close}>
      <LastTurn id={id} />
      <p className="mb-3 text-th-row"><b className="text-th-title">{amountOf(id, r.stock)}</b> held{r.short ? <b className="text-th-war">, only {Math.round(r.fill * 100)}% of the need is met</b> : r.turnsLeft !== null ? <span className={r.turnsLeft < 4 ? 'font-semibold text-th-war' : ''}>, lasts {forTurns(r.turnsLeft)}</span> : net > 0.005 * Math.max(r.used, 1) && isFull(r) ? ', and the store is full: what we make on top is lost' : net > 0.005 * Math.max(r.used, 1) ? ', and growing' : ', and steady'}</p>
      <Key id={id} />
      <BarRow icon="build" label="We make" value={r.mined} of={top} text={`+${amountNumber(id, r.mined)}`} tone="good" />
      <BarRow icon="trade" label="From abroad" value={abroad} of={top} text={`+${amountNumber(id, abroad)}`} tone="info" />
      <BarRow icon="people" label="The country uses" value={home} of={top} text={less(id, home)} tone="muted" />
      <BarRow icon="soldiers" label="Forces, works and growth" value={forces} of={top} text={less(id, forces)} tone="war" />
      {r.sold > 0 && <BarRow icon="money" label="Sold" value={r.sold} of={top} text={less(id, r.sold)} tone="muted" />}
      {r.used > 0 && <p data-testid="own-share" className="mt-2 text-th-row">{r.mined >= r.used ? <><b>All we use is our own</b>, and {amountOf(id, r.mined - r.used)} a turn is left over.</> : <><b>{Math.round((r.mined / r.used) * 100)}%</b> of what we use is our own.{r.bought > 0 ? ` The rest is bought. Every new works here cuts that by what its zone gives.` : ' Nothing is bought: switch buying on under Buy or sell.'}</>}</p>}
      <p className="mt-2 text-th-micro text-th-muted">A turn, in {REAL[id].unit === 't' ? 'tonnes' : REAL[id].unit}. {r.short && SHORT_BITES[id] ? SHORT_BITES[id] : STOCKS[id].use}</p>
      <Head>More of it</Head>
      {chances.slice(0, 3).map((c) => <PlaceRow key={c.pid} pid={c.pid} text={`+${amountOf(id, c.gain)}`} onClick={() => askBuild(c)} />)}
      <p className="px-2 text-th-micro text-th-muted">{chances.length ? 'Click one here or on the map to build there.' : noChanceWhy(id)}</p>
      <Button className="mt-2 w-full" onClick={() => openTrade(id)}>Buy or sell {STOCKS[id].label.toLowerCase()}</Button>
      {supplies.length > 0 && <><Head>From abroad</Head>{supplies.slice(0, 4).map((s) => <p key={s.from} className="flex min-h-8 items-center justify-between gap-2 px-2 text-th-row" title={s.trouble ?? undefined}><span className="min-w-0 truncate">{nameOf(s.from)}<span className="text-th-micro text-th-muted"> {s.deal ? 'deal' : 'market'}, {s.trouble ? 'way in trouble' : s.by === 'sea' ? 'by sea' : 'by land'}</span></span><b className="shrink-0 whitespace-nowrap">+{amountOf(id, s.amount)}</b></p>)}</>}
      {sources.length > 0 && <><Head>Our best places</Head>{sources.slice(0, 4).map((s) => <PlaceRow key={s.pid} pid={s.pid} text={`+${amountOf(id, s.amount)}`} />)}</>}
    </CardFrame>
  );
}

const MOOD = ['The strongest anger', 'Where it is worst'];
/** What moved it last turn, where that was a lot. */
function LastTurn({ id }: { id: string }) { const why = whyOf(id); return why ? <p data-testid="why-moved" className="mb-3 border-l-4 border-th-action pl-3 text-th-row"><span className="text-th-muted">Last turn: </span>{why.split(': ')[0]}{why.includes(': ') && <b className="ml-2 whitespace-nowrap font-semibold">{why.split(': ')[1]}</b>}</p> : null; }

function Value({ id }: { id: ValueId }) {
  const me = playerActor() ?? '', now = valuesNow(), v = VALUES[id], h = useSimStore.getState().gameHours, places = placesOf(id);
  if (!now) return null;
  const text = id === 'money' ? money(now.money) : id === 'people' || id === 'soldiers' ? compact(now[id]) : `${Math.round(now[id])} of 100`;
  return (
    <CardFrame title={v.label} icon={<Painted name={v.icon} size={32} />} onClose={close}>
      <p className="mb-3 text-th-title font-semibold">{text}</p>
      <LastTurn id={id} />
      {id === 'money' && (() => { const lines = nextTurnMoney().lines, top = Math.max(1, ...lines.map((l) => Math.abs(l.amount))); return lines.map((l) => <BarRow key={l.label} icon={l.amount < 0 ? 'council' : 'money'} label={l.label} value={Math.abs(l.amount)} of={top} text={signedMoney(l.amount)} tone={l.amount < 0 ? 'war' : 'good'} />); })()}
      {id === 'unrest' && (() => { const parts = angerCauses(popFactsFor(me, h), now.unrest), top = Math.max(1, ...parts.map((x) => Math.abs(x.points))); return <><h3 className="mb-1 text-th-row font-semibold">Why</h3>{parts.map((x) => <BarRow key={x.label} icon={x.points > 0 ? 'grumbling' : 'calm'} label={x.label} value={Math.abs(x.points)} of={top} text={`${x.points < 0 ? '−' : '+'}${Math.round(Math.abs(x.points))}`} tone={x.points > 0 ? 'war' : 'good'} />)}<Head>Who is angry</Head></>; })()}
      {(id === 'unrest' || id === 'people') && popsFor(me, h).map((p) => <BarRow key={p.cls} icon={id === 'people' ? 'people' : p.militancy >= 40 ? 'protest' : p.militancy >= 20 ? 'grumbling' : 'calm'} label={POP_LABEL[p.cls]} value={id === 'people' ? p.share * 100 : p.militancy} of={100} text={id === 'people' ? compact(p.share * now.people) : String(Math.round(p.militancy))} tone={id === 'people' ? 'info' : p.militancy >= 40 ? 'war' : 'muted'} />)}
      {id === 'support' && (() => { const parts = legitimacyParts(useRegimeStore.getState().factsFor(me, h)).filter((x) => Math.abs(x.points) >= 0.5), top = Math.max(1, ...parts.map((x) => Math.abs(x.points))); return parts.map((x) => <BarRow key={x.label} icon={x.points < 0 ? 'grumbling' : 'support'} label={x.label} value={Math.abs(x.points)} of={top} text={`${x.points < 0 ? '−' : '+'}${Math.round(Math.abs(x.points))}`} tone={x.points < 0 ? 'war' : 'good'} />); })()}
      {id === 'prestige' && (() => { const log = usePrestige.getState().log.slice(0, 6); return log.length ? log.map((e, i) => <p key={i} className="flex min-h-8 items-center justify-between gap-2 border-b border-th-hair py-1 text-th-row last:border-b-0"><span className="min-w-0">{e.why}</span><b className={e.delta < 0 ? 'text-th-war' : 'text-th-good'}>{e.delta < 0 ? '−' : '+'}{Math.abs(Math.round(e.delta * 10) / 10)}</b></p>) : <p className="text-th-row text-th-muted">Nothing has moved it yet.</p>; })()}
      {places.length > 0 && id !== 'prestige' && <><Head>{id === 'support' ? 'Where they are against us: unrest there' : id === 'unrest' ? MOOD[1] : id === 'soldiers' ? 'Where they stand' : id === 'money' ? 'Where most is produced, a turn' : 'Where most live'}</Head>{places.slice(0, 5).map((s) => <PlaceRow key={s.pid} pid={s.pid} text={id === 'unrest' || id === 'support' ? String(Math.round(s.amount)) : id === 'money' ? money(s.amount) : compact(s.amount)} />)}</>}
      <Button className="mt-3 w-full" onClick={() => openTopic(v.topic)}>{BUTTON[id]}</Button>
    </CardFrame>
  );
}
const BUTTON: Record<ValueId, string> = { money: 'Taxes and spending', people: 'How our people live', unrest: 'Laws and calm', support: 'Government', prestige: 'Standing in the world', soldiers: 'Call-up and war work' };

export function SubjectCard({ subject }: { subject: Subject }) {
  useNow();
  return subject.kind === 'stock' ? <Stock id={subject.id} /> : subject.kind === 'force' ? <ForceCard id={subject.id} /> : subject.kind === 'find' ? <FindCard /> : <Value id={subject.id} />;
}
