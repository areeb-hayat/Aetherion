/** Money at a glance and in the hand (docs/SPEC_CLEAR_PLAY.md 5b): what still comes due and what of it we stop paying, the ways to get money, and what waits to go on. */
import { useState, type ReactNode } from 'react';
import { BOND, IMF, UNPAID } from '@/config/finance';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { bagGoods } from '@/lib/amount';
import { money, pct } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { imfEligible } from '@/sim/finance';
import { askBuild, openGood, openTopic, showPlace } from '@/store/askOrder';
import { loanOffers, sendDeal } from '@/store/dealDesk';
import { playerActor } from '@/store/diplomacyStore';
import { useEconomyStore, type Unpaid } from '@/store/economyStore';
import { nextTurnMoney } from '@/store/nextTurn';
import { useSimStore } from '@/store/simStore';
import { chancesFor } from '@/store/sources';
import { askOf, stockView, useStockpiles } from '@/store/stockpiles';
import { useUIStore } from '@/store/uiStore';
import { order } from '@/store/undo';
import { goOn, goOnAll, lasts, missing, pausedSays, useWorks, waitingList } from '@/store/works';
import { useWorldStore } from '@/store/worldStore';
import { Country } from '@/ui/Country';
import { Painted } from '@/ui/icons/Painted';
import { Button, Slider } from '@/ui/kit';

const TURNS = 360 * 24 / 168, W = 168;
const nowTurn = () => useSimStore((s) => Math.floor(s.gameHours / W));

/* ---- what still comes due -------------------------------------------------------------------------------------------------- */

const WHAT: Record<Unpaid, { label: string; ways: [number, string][]; does: string }> = {
  pay: { label: "Soldiers' pay", ways: [[0, 'Pay'], [1, 'Stop']], does: `Our units lose heart every turn. After ${turnsText(UNPAID.pay.leaveAfter)} soldiers begin to leave, and officers plot.` },
  welfare: { label: 'Welfare', ways: [[0, 'Pay'], [UNPAID.welfare.half, 'Half'], [UNPAID.welfare.all, 'Stop']], does: 'People grow angry, in the poor provinces first.' },
  offices: { label: 'Offices', ways: [[0, 'Pay'], [1, 'Half']], does: `${Math.round(UNPAID.offices.tax * 100)}% less tax comes in, and building takes ${Math.round(UNPAID.offices.slower * 100)}% longer.` },
  interest: { label: 'Interest', ways: [[0, 'Pay'], [1, 'Stop']], does: `What we owe grows by it, and our credit falls to ${UNPAID.interest.cap} at once. After ${turnsText(UNPAID.interest.defaultAfter)} we are in default.` },
};
/** Each cost that comes due every turn, with a switch, and what stopping it does. */
export function WhatWePay({ letter }: { letter?: boolean }) {
  const small = letter ? 'text-th-row' : 'text-th-label', head = letter ? 'text-th-title' : 'text-th-row';
  const due = useEconomyStore((s) => s.financing?.due), stopped = useEconomyStore((s) => s.finance.stopped), t = nowTurn();
  if (!due) return null;
  return (
    <div data-testid="what-we-pay">
      {(Object.keys(WHAT) as Unpaid[]).map((k) => { const w = WHAT[k], at = stopped?.[k], since = at ? t - Math.floor(at.since / W) : 0; return (
        <div key={k} className="border-b border-th-hair py-2 last:border-b-0">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 leading-tight"><b className={`block ${head}`}>{w.label}</b><span className={`block ${small} text-th-muted`}>{at ? `${money((due[k] * at.share) / TURNS)} a turn saved${since > 0 ? `, for ${turnsText(since)} now` : ''}` : `Stopping it saves ${money(due[k] / TURNS)} a turn`}</span></span>
            <span className="flex shrink-0" role="radiogroup" aria-label={w.label}>
              {w.ways.map(([share, says]) => { const on = (at?.share ?? 0) === share; return <button key={says} role="radio" data-plain data-order={`${w.label}: ${says.toLowerCase()}`} aria-checked={on} onClick={() => { if (!on) order(`${w.label}: ${says.toLowerCase()}`, () => useEconomyStore.getState().stopPaying(k, share)); }} style={on ? { color: 'var(--th-panel)' } : undefined} className={`min-h-9 border border-th-line px-3 text-th-row ${on ? 'bg-th-ink font-semibold' : 'bg-transparent hover:bg-th-header'}`}>{says}</button>; })}
            </span>
          </div>
          <p className={`mt-1 ${small} ${at ? 'text-th-war' : 'text-th-muted'}`}>{w.does}</p>
        </div>); })}
    </div>
  );
}
/** The same, on the letter that comes when the treasury goes below zero. */
export function BelowZero() {
  nowTurn(); const treasury = useSimStore((s) => s.treasury); useEconomyStore((s) => s.finance);
  const next = nextTurnMoney(), rate = useEconomyStore.getState().ledger?.interestRate;
  return (
    <div data-testid="below-zero">
      <dl><div><dt>The treasury</dt><dd className="text-th-war">{money(treasury)}</dd></div><div><dt>Next turn</dt><dd className={next.total < 0 ? 'text-th-war' : 'text-th-good'}>{next.total < 0 ? '−' : '+'}{money(Math.abs(next.total))}</dd></div></dl>
      <WhatWePay letter />
      <p className="text-th-row text-th-muted">{next.total < 0 ? 'If we stop nothing, the hole grows' : `If we stop nothing, we are out of the hole in ${turnsText(Math.max(1, Math.ceil(-treasury / next.total)))}`}{rate ? `; it costs ${pct(rate, 1)} a year` : ''}. It can be changed on any turn, under Money.</p>
    </div>
  );
}

/* ---- getting money ---------------------------------------------------------------------------------------------------------- */

const Way = ({ name, says, children, test }: { name: string; says: ReactNode; children?: ReactNode; test: string }) => (
  <div data-testid={`get-${test}`} className="border-b border-th-hair py-3 last:border-b-0"><p className="text-th-row font-semibold">{name}</p><p className="text-th-label text-th-muted">{says}</p>{children && <div className="mt-2">{children}</div>}</div>
);
function Bonds() {
  const eco = useEconomyStore(), l = eco.ledger, f = eco.finance, now = useSimStore((s) => s.gameHours), [once, setOnce] = useState(0.4), [each, setEach] = useState(0.5), [turns, setTurns] = useState<number>(BOND.turns), [msg, setMsg] = useState('');
  if (!l) return null;
  const open = eco.financing?.access, most = BOND.mostAtOnce * l.gdp, sum = most * once, top = Math.max(BOND.mostPerTurn * l.gdp, f.order?.perTurn ?? 0), rate = l.interestRate;
  const did = (r: { ok: boolean; reason?: string }) => setMsg(r.ok ? '' : r.reason ?? 'Not possible');
  return (
    <Way test="bonds" name="Sell bonds" says={open ? `The money is there at once. It costs ${pct(rate, 1)} a year, and it is added to what we owe.` : 'Nobody buys our bonds now: they do not trust us to pay back.'}>
      {f.order && <p className="mb-2 flex items-center justify-between gap-2 bg-th-header p-2 text-th-row"><span><b>{money(f.order.perTurn)} a turn</b>, {turnsText(Math.max(1, Math.ceil((f.order.until - now) / W)))} more</span><Button data-order="Stop selling bonds" onClick={() => did(order('Stop selling bonds', () => eco.orderBonds(0, 0)))}>Stop</Button></p>}
      {open && <>
        <Slider value={once} min={0.02} max={1} step={0.02} show={(v) => money(most * v)} onChange={setOnce} />
        <Button className="mt-1 w-full" data-order="Sell bonds" disabled={f.soldAt === Math.floor(now / W)} title={f.soldAt === Math.floor(now / W) ? 'We sold some this turn already' : undefined} onClick={() => did(order(`Sell bonds: ${money(sum)}`, () => eco.sellBonds(sum)))}>Sell {money(sum)} now, {money((sum * rate) / TURNS)} interest a turn</Button>
        <p className="mt-3 text-th-label">Or so much every turn</p>
        <Slider value={each} min={0.02} max={1} step={0.02} show={(v) => money(top * v)} onChange={setEach} />
        <div className="mt-1 flex gap-1" role="radiogroup" aria-label="For how long">{[13, 26, 52, 104].map((n) => <button key={n} role="radio" data-noorder data-plain aria-checked={turns === n} onClick={() => setTurns(n)} style={turns === n ? { color: 'var(--th-panel)' } : undefined} className={`min-h-8 flex-1 border border-th-line text-th-label ${turns === n ? 'bg-th-ink font-semibold' : 'bg-transparent'}`}>{n} turns</button>)}</div>
        <Button className="mt-1 w-full" data-order="Order bonds" onClick={() => did(order(`Bonds: ${money(top * each)} a turn`, () => eco.orderBonds(top * each, turns)))}>{f.order ? 'Change the order to' : 'Sell'} {money(top * each)} a turn, {money(top * each * turns)} in all</Button>
      </>}
      {msg && <p role="status" className="mt-1 text-th-label text-th-war">{msg}</p>}
    </Way>
  );
}
/** Every way to more money, in one place: how much, and how soon. */
export function GetMoney() {
  nowTurn(); useStockpiles((s) => s.rev);
  const me = playerActor() ?? '', eco = useEconomyStore(), treasury = useSimStore((s) => s.treasury), l = eco.ledger, [msg, setMsg] = useState('');
  if (!l) return null;
  const spare = stockView(me).filter((r) => r.stock > 0 && r.made - r.used - r.sold > 0).sort((a, b) => b.stock * askOf(b.id, 0 as never) - a.stock * askOf(a.id, 0 as never)).slice(0, 3), offers = loanOffers(), quota = IMF.quotaGdpFrac * l.gdp, can = imfEligible(l, treasury), n = lasts();
  const run = (r: { ok: boolean; reason?: string }) => setMsg(r.ok ? '' : r.reason ?? 'Not possible now');
  return (
    <div data-testid="get-money">
      <p className="text-th-row">{treasury < 0 ? `We are ${money(-treasury)} below zero.` : n === null ? (nextTurnMoney().bonds > 0 ? 'We spend more than we take in; the bonds we sell each turn cover it.' : 'We take in more than we spend.') : `At this rate our money lasts ${n > 104 ? 'more than two years' : n < 1 ? 'less than one turn' : turnsText(n)}.`}</p>
      <Way test="goods" name="Sell goods" says={spare.length ? 'We make more of these than we use. Paid as they leave.' : 'We have nothing over just now.'}>{spare.length > 0 && <div className="flex flex-wrap gap-1">{spare.map((r) => <Button key={r.id} data-noorder icon={r.id} onClick={() => openGood(r.id, 'sell')}>{STOCKS[r.id].label}</Button>)}</div>}</Way>
      <Bonds />
      <Way test="loan" name="Borrow from a country" says={offers.length ? 'All of it at once. Their rivals will not like it.' : 'Nobody would lend to us now. Friendly countries do.'}>
        {offers.slice(0, 4).map((o) => <div key={o.lender} className="flex min-h-11 items-center gap-2 border-t border-th-hair first:border-t-0"><Country id={o.lender} className="min-w-0 flex-1" /><span className="text-th-label text-th-muted">{pct(o.rate, 1)}, {turnsText(o.turns)}</span><Button data-noorder onClick={() => useUIStore.getState().setConfirm({ title: `Borrow ${money(o.amount)}`, detail: `${pct(o.rate, 1)} a year, paid back over ${turnsText(o.turns)}.`, go: () => run(sendDeal(o.deal)) })}>{money(o.amount)}</Button></div>)}
      </Way>
      <Way test="fund" name="The world lending fund" says={eco.finance.imf?.active ? 'Its rescue loan is running already.' : can ? `${money(quota)} in ${IMF.tranches} parts at ${pct(IMF.rate, 1)} a year. We must cut welfare and offices while it runs.` : 'Only for a country in trouble: high debt, no savings or bad credit.'}>
        {can && !eco.finance.imf?.active && <Button data-noorder onClick={() => useUIStore.getState().setConfirm({ title: `Borrow ${money(quota)} from the world fund`, detail: `Welfare down ${Math.round((1 - IMF.austerity.socialMult) * 100)}%, offices down ${Math.round((1 - IMF.austerity.adminMult) * 100)}%, unrest up ${IMF.austerity.unrest}. Leaving early costs more.`, go: () => run(eco.takeImfProgram()) })}>Ask for it</Button>}
      </Way>
      <Way test="taxes" name="Raise taxes" says={`They bring ${money(l.revenue.tax / TURNS)} a turn now. More from the next turn on; people like it less.`}><Button data-noorder onClick={() => openTopic('nation.budget')}>Change the taxes</Button></Way>
      <div className="pt-3"><p className="text-th-row font-semibold">Stop paying something</p><WhatWePay /></div>
      {msg && <p role="status" className="mt-1 text-th-label text-th-war">{msg}</p>}
    </div>
  );
}

/* ---- what waits ------------------------------------------------------------------------------------------------------------- */

const each = (cash: number, bag: Parameters<typeof bagGoods>[0]) => [cash > 0 && money(cash), bagGoods(bag)].filter(Boolean).join(' and ') || 'nothing';
/** How to come by a good that is short: buy it, or make it. */
export function Find({ id }: { id: StockId }) {
  const best = chancesFor(id, 1)[0], name = STOCKS[id].label.toLowerCase();
  return <><Button data-noorder onClick={() => openGood(id, 'buy')}>Find sellers</Button>{best && <Button data-noorder title={`${best.name} in ${useWorldStore.getState().provinces.get(best.pid)?.name}`} onClick={() => askBuild(best)}>Make {name}</Button>}</>;
}
/** Under anything of ours that stands still: why, and what gets it going. */
export function Paused({ id }: { id: string }) {
  const why = useWorks((s) => s.waits[id]?.why), [msg, setMsg] = useState(''); useSimStore((s) => s.treasury); useStockpiles((s) => s.rev);
  if (!why) return null;
  const w = waitingList().find((x) => x.id === id);
  return (
    <div data-testid="paused" className="mt-1 border-l-4 border-th-war bg-th-header p-2 text-th-label">
      <p className="text-th-row font-semibold text-th-war">{pausedSays(id)}</p>
      {w && <p>It costs nothing now. Going on takes {each(w.money, w.bag)} a turn.</p>}
      <div className="mt-1 flex flex-wrap gap-1">
        <Button kind="primary" disabled={!!w?.reason} title={w?.reason ?? undefined} data-order={`Go on: ${w?.name ?? ''}`} onClick={() => { const r = order(`Go on: ${w?.name ?? ''}`, () => goOn(id)); setMsg(r.ok ? '' : r.reason ?? ''); }}>Continue</Button>
        {why === 'money' ? <Button data-noorder onClick={() => openTopic('nation.debt')}>Get money</Button> : <Find id={why as StockId} />}
      </div>
      {(msg || w?.reason) && <p className="mt-1 text-th-muted">{msg || w?.reason}</p>}
    </div>
  );
}
/** Everything that has paused, each with its price a turn; what is ticked goes on together, and it is said how long our money lasts then. */
export function WaitingWorks() {
  useWorks((s) => s.waits); const treasury = useSimStore((s) => s.treasury); useStockpiles((s) => s.rev);
  const [off, setOff] = useState<ReadonlySet<string>>(new Set()), [msg, setMsg] = useState(''), list = waitingList();
  if (!list.length) return null;
  const picked = list.filter((w) => w.ok && !off.has(w.id)), cash = picked.reduce((n, w) => n + w.money, 0), n = picked.length ? lasts(cash) : null, lack = [...new Set(list.map((w) => w.why))];
  return (
    <section data-testid="waiting-works" className="mb-3 border-th border-th-line bg-th-header p-2">
      <h3 className="flex items-baseline justify-between text-th-title"><b>Waiting ({list.length})</b><span className="text-th-label text-th-muted">They cost and lose nothing</span></h3>
      {picked.length > 0 ? <>
        <Button kind="primary" className="mt-2 w-full" data-order="Continue what waits" onClick={() => { const k = order(`Continue ${picked.length === 1 ? picked[0].name.toLowerCase() : `${picked.length} works`}`, () => goOnAll(picked.map((w) => w.id))); setMsg(k < picked.length ? `${k} of ${picked.length} go on: there was not enough for the rest.` : ''); }}>{picked.length === list.length ? 'Continue all' : `Continue ${picked.length}`}, {money(cash)} a turn</Button>
        <p className="mt-1 text-th-label">{n === null ? 'We would still take in more than we spend.' : n < 1 ? 'With these our money is gone next turn.' : `With these our money lasts ${n > 104 ? 'more than two years' : turnsText(n)}.`}</p>
      </> : <p className="mt-1 text-th-label">{treasury < 0 ? 'Our treasury is below zero: nothing can go on until it is above.' : list.some((w) => w.ok) ? 'Tick what should go on.' : 'What is missing is not there yet.'}</p>}
      <div className="mt-1 flex flex-wrap gap-1">{lack.includes('money') && <Button data-noorder onClick={() => openTopic('nation.debt')}>Get money</Button>}{lack.filter((x) => x !== 'money').slice(0, 2).map((x) => <Find key={x} id={x as StockId} />)}</div>
      {msg && <p role="status" className="text-th-label text-th-war">{msg}</p>}
      <ul className="mt-2">{list.map((w) => (
        <li key={w.id} className="flex items-center gap-2 border-t border-th-hair py-1">
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-th-ink" aria-label={`Continue ${w.name}`} disabled={!w.ok} checked={w.ok && !off.has(w.id)} onChange={() => setOff((s) => { const t = new Set(s); if (!t.delete(w.id)) t.add(w.id); return t; })} />
          <button data-noorder data-plain onClick={() => w.pid !== undefined && showPlace(w.pid)} className="min-w-0 flex-1 text-left leading-tight"><b className="block truncate text-th-row">{w.name}</b><span className="block text-th-label text-th-muted">{each(w.money, w.bag)} a turn. {w.ok ? 'It can go on.' : `Paused: ${missing(w.why)}.`}</span></button>
          <Button disabled={!w.ok} title={w.reason ?? undefined} data-order={`Go on: ${w.name}`} onClick={() => { const r = order(`Go on: ${w.name}`, () => goOn(w.id)); setMsg(r.ok ? '' : r.reason ?? ''); }}>Continue</Button>
        </li>))}</ul>
    </section>
  );
}
/** The same in short, lying on the table for as long as anything waits. */
export function WaitingSheet() {
  const waits = useWorks((s) => s.waits); useSimStore((s) => s.treasury); useStockpiles((s) => s.rev);
  if (!Object.keys(waits).length) return null;
  const list = waitingList(), ok = list.filter((w) => w.ok).length, why = [...new Set(list.map((w) => missing(w.why)))];
  if (!list.length) return null;
  return (
    <button data-noorder data-plain data-testid="waiting-sheet" onClick={() => openTopic('build.now')} className="paper note" style={{ width: 210 }}>
      <span className="note-says"><b>Waiting ({list.length})</b><span className="text-th-label leading-snug">{ok ? `${ok === list.length ? 'All' : ok} can go on` : why.join(', ').replace(/^./, (c) => c.toUpperCase())}</span><small className="flex items-center gap-1"><Painted name="build" size={20} />{ok ? 'Choose what goes on' : 'See what stands still'}</small></span>
    </button>
  );
}
