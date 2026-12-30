/**
 * The one till for everything that is built or made (docs/SPEC_CLEAR_PLAY.md 5b). A work with an end (a building, a base, a road, a repair, a wonder) is a job: its price is
 * spread evenly over its turns, the first share is paid as it starts and the next one at the end of each turn. A factory's work is a bill of the turn (store/plants).
 * The running of the country and the goods bought by deals come first; then the bills, the oldest first, as long as there is enough. What cannot be paid in full pauses: it
 * stands still, costs nothing and loses nothing. Ours goes on when we say so; the others take theirs up again as soon as they can pay.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import type { MoneyCause } from '@/config/notices';
import { STOCKS, STOCK_IDS, TURN_DAYS, type Bag, type StockId } from '@/config/stockpiles';
import { WORKS_RULES } from '@/config/works';
import { bagGoods } from '@/lib/amount';
import { gameDate, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import type { Bits } from '@/sim/bits';
import { isAtom, atomBill, factoryBills, jobKinds, labBills, nextTurnHas, officesSlow, type Due } from '@/sim/worksChannel';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiMoney, aiPay, aiReceive } from '@/store/aiTreasury';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { bagShort, spendBag, spendBags, stockOf } from '@/store/stockpiles';
import { controllerOf } from '@/store/unitStore';

const TURN_H = TURN_DAYS * 24, EPS = 1e-6;
/** `left` and `bagLeft` are what is still to pay; `cost` and `bag` the whole price. */
export interface Job { id: string; kind: string; nation: string; since: number; cost: number; bag: Bag; days: number; left: number; bagLeft: Bag; cause: MoneyCause }
export interface Wait { why: string; at: number }
interface State {
  jobs: Record<string, Job>;
  /** What of ours stands still until we say so: jobs and factories by name. */
  waits: Record<string, Wait>;
  /** We have been told that something can go on, and that the money runs out. */
  told: boolean; warned: boolean; hole?: boolean;
  /** The notice of what stands still; it goes when nothing waits any more. */
  stood?: string;
}
const fresh = (): State => ({ jobs: {}, waits: {}, told: false, warned: false });
export const useWorks = create<State>()(persist(fresh, { name: 'aetherion-works', version: 1, storage: deferredStorage<State>() }));
export const resetWorks = (): void => useWorks.setState(fresh(), true);

const st = () => useWorks.getState(), now = () => useSimStore.getState().gameHours, treasury = () => useSimStore.getState().treasury;
const share = (bag: Bag, by: number): Bag => Object.fromEntries(Object.entries(bag).filter(([, v]) => v! > 0).map(([k, v]) => [k, v! * by]));
const addTo = (to: Bag, bag: Bag): void => { for (const [k, v] of Object.entries(bag)) to[k as StockId] = (to[k as StockId] ?? 0) + v!; };

/* ---- the price, a turn at a time ----------------------------------------------------------------------------------------- */

export const turnsFor = (days: number): number => Math.max(1, Math.ceil(days / TURN_DAYS - EPS));
export interface Price { turns: number; money: number; bag: Bag; cost: number; whole: Bag }
/** What `cost` and `bag` come to a turn over `days`. */
export const priceEach = (cost: number, bag: Bag, days: number): Price => { const turns = turnsFor(days); return { turns, money: cost / turns, bag: share(bag, 1 / turns), cost, whole: bag }; };
const both = (cash: number, bag: Bag): string => [cash > 0 && money(cash), bagGoods(bag)].filter(Boolean).join(' and ') || 'Nothing';
/** "$39M and 90 t of steel a turn, 77 turns, $3B in all." */
export const priceSays = (p: Price): string => (p.turns === 1 ? `${both(p.cost, p.whole)}, done in one turn.` : `${both(p.money, p.bag)} a turn, ${turnsText(p.turns)}, ${p.cost > 0 ? money(p.cost) : 'no money'} in all.`);
/** What our money does from here, reckoned once for a whole screen: what we hold, and what every turn adds or takes with all our bills paid. */
export const outlook = (): { have: number; each: number } => ({ have: treasury(), each: nextTurnHas.money() - treasury() - nextBills().asked });
/** Turns our money lasts if `more` were paid every turn on top of what is paid now; null when it does not run out. */
export function lasts(more = 0, atOnce = 0, o = outlook()): number | null {
  const have = o.have - atOnce, each = o.each - more;
  return each >= 0 ? (have < 0 ? 0 : null) : Math.max(0, Math.floor(have / -each));
}
/** What a start does to us: "After this we have money for 14 turns." */
export function afterSays(p: Price, o = outlook()): string {
  const n = lasts(p.turns > 1 ? p.money : 0, p.money, o);
  return n === null ? 'After this we still take in more than we spend.' : n > 104 ? 'After this our money lasts more than two years.' : n < 1 ? 'After this our money is gone next turn.' : `After this we have money for ${turnsText(n)}.`;
}

/* ---- starting and stopping ------------------------------------------------------------------------------------------------ */

let sums: { of: unknown; by: Map<string, number> } = { of: null, by: new Map() };
/** What a country still has to pay for the works it has begun. */
export function owed(nation: string): number {
  const { jobs } = st();
  if (sums.of !== jobs) { const by = new Map<string, number>(); for (const j of Object.values(jobs)) by.set(j.nation, (by.get(j.nation) ?? 0) + j.left); sums = { of: jobs, by }; }
  return sums.by.get(nation) ?? 0;
}
/** What our treasury holds beyond what the works under way will still ask. */
export const freePurse = (): number => Math.max(0, treasury() - owed(playerActor() ?? ''));
/** Why it cannot be begun, or null: we need the first turn's share, the others begin only what they can see to the end. */
export function cannotStart(nation: string, cost: number, bag: Bag, days: number): string | null {
  if (nation !== playerActor()) return aiMoney(nation) - owed(nation) < cost ? `Needs ${money(cost)}: the treasury is short` : bagShort(nation, bag);
  const p = priceEach(cost, bag, days);
  if (p.money > Math.max(0, treasury()) + EPS) return treasury() < 0 ? 'Our treasury is below zero' : `The first turn costs ${money(p.money)}, more than we have`;
  return bagShort(nation, p.bag);
}
export interface Start { id: string; kind: string; nation: string; cost: number; bag?: Bag; days: number; cause?: MoneyCause }
/** Begin a job and pay its first turn. */
export function startWork(o: Start): { ok: boolean; reason?: string } {
  const bag = o.bag ?? {}, why = cannotStart(o.nation, o.cost, bag, o.days);
  if (why) return { ok: false, reason: why };
  const p = priceEach(o.cost, bag, o.days), cause = o.cause ?? 'build', { waits } = st();
  if (!pay(o.nation, p.money, p.bag, cause)) return { ok: false, reason: `Needs ${money(p.money)}` };
  const { [o.id]: _, ...rest } = waits;
  useWorks.setState((s) => ({ waits: rest, jobs: { ...s.jobs, [o.id]: { id: o.id, kind: o.kind, nation: o.nation, since: now(), cost: o.cost, bag, days: o.days, left: o.cost - p.money, bagLeft: p.turns === 1 ? {} : share(bag, 1 - 1 / p.turns), cause } } }));
  return { ok: true };
}
function pay(nation: string, cash: number, bag: Bag, cause: MoneyCause): boolean {
  if (nation === playerActor()) { if (cash) spendTreasury(cash, cause); } else if (cash > 0 && !aiPay(nation, cash)) return false;
  if (Object.keys(bag).length) spendBag(nation, bag, 'Building and making');
  return true;
}
/** Give a job up: part of what was paid comes back, and nothing more is asked. Says how much money that was. */
export function stopWork(id: string, back: number): number {
  const j = st().jobs[id];
  if (!j) return 0;
  const cash = Math.round((j.cost - j.left) * back), goods: Bag = {};
  for (const [k, v] of Object.entries(j.bag)) { const paid = v! - (j.bagLeft[k as StockId] ?? 0); if (paid * back > EPS) goods[k as StockId] = -paid * back; }
  if (cash > 0) { if (j.nation === playerActor()) spendTreasury(-cash, j.cause); else aiReceive(j.nation, cash); }
  if (Object.keys(goods).length) spendBag(j.nation, goods, 'Back from works we stopped');
  forget([id]);
  return cash;
}
/** Struck off: nothing more is asked for it and nothing comes back. */
export function forget(ids: readonly string[]): void {
  const s = st();
  if (!ids.some((id) => s.jobs[id] || s.waits[id])) return;
  const jobs = { ...s.jobs }, waits = { ...s.waits };
  for (const id of ids) { delete jobs[id]; delete waits[id]; }
  useWorks.setState({ jobs, waits });
}
/** More money is asked for a job than was agreed (a setback, a rush). */
export function askMore(id: string, cost: number): void {
  useWorks.setState((s) => (s.jobs[id] ? { jobs: { ...s.jobs, [id]: { ...s.jobs[id], cost: s.jobs[id].cost + cost, left: s.jobs[id].left + cost } } } : s));
}
export const jobOf = (id: string): Job | undefined => st().jobs[id];
export const waitsOn = (id: string): Wait | undefined => st().waits[id];
export const missing = (why: string): string => (why === 'money' ? 'no money' : `short of ${STOCKS[why as StockId].label.toLowerCase()}`);
/** "Paused: short of steel.", or null while it goes on. */
export const pausedSays = (id: string): string | null => { const w = st().waits[id]; return w ? `Paused: ${missing(w.why)}.` : null; };

/* ---- the bills of a turn --------------------------------------------------------------------------------------------------- */

/** Bills that come every turn as long as the work goes on: the factories', and the nuclear programme's. */
const lineBills = (nation: string): Due[] => [...factoryBills.next(nation), ...atomBill.next(nation)];
const untilOf = (j: Job): number | null => jobKinds[j.kind]?.until(j.id) ?? null;
/** What a job asks at the hour `t`: its even share of what is left. */
const billOf = (j: Job, t: number, until: number): { money: number; bag: Bag } => { const k = Math.max(1, Math.ceil((until - t) / TURN_H - EPS)); return { money: j.left / k, bag: share(j.bagLeft, 1 / k) }; };
/** Somebody else holds the ground: the work stands still and asks nothing. */
const cutOff = (j: Job): boolean => { const pid = jobKinds[j.kind].pid(j.id); return pid !== undefined && controllerOf(pid) !== j.nation; };

/** Who is paid: the oldest first. The money goes to the newest last, so the first that cannot be paid stops all that came after it; a good is only missed by what needs it. */
export function settle(dues: readonly Due[], cash: number, goods: (id: StockId) => number): { go: Due[]; stop: { due: Due; why: string }[] } {
  const go: Due[] = [], stop: { due: Due; why: string }[] = [], used: Bag = {};
  let left = cash, dry = false;
  for (const due of [...dues].sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1))) {
    const lack = (Object.keys(due.bag) as StockId[]).find((k) => due.bag[k]! > goods(k) - (used[k] ?? 0) + EPS);
    if (lack) { stop.push({ due, why: lack }); continue; }
    if (due.money > EPS && (dry || due.money > left + EPS)) { dry = true; stop.push({ due, why: 'money' }); continue; }
    left -= due.money; addTo(used, due.bag); go.push(due);
  }
  return { go, stop };
}

/** One turn: every bill in the world is asked, and paid or put off. Gives back the goods that were wanted and not there. */
export function* worksTurn(turns: number): Bits<Map<string, Bag>> {
  const t = now(), me = playerActor(), s = st(), lack = new Map<string, Bag>();
  const by = new Map<string, Due[]>(), still = new Map<string, Set<string>>(), slow = new Map<string, Map<number, Set<string>>>(), jobs: Record<string, Job> = {}, waits: Record<string, Wait> = {};
  const shift = (j: Job, h: number) => { if (h === TURN_H) (still.get(j.kind) ?? still.set(j.kind, new Set()).get(j.kind)!).add(j.id); else { const m = slow.get(j.kind) ?? slow.set(j.kind, new Map()).get(j.kind)!; (m.get(h) ?? m.set(h, new Set()).get(h)!).add(j.id); } };
  const ask = (d: Due) => void (by.get(d.nation) ?? by.set(d.nation, []).get(d.nation)!).push(d);
  for (const j of Object.values(s.jobs)) {
    const until = untilOf(j);
    if (until === null || until <= t + EPS) continue; // done, or gone
    jobs[j.id] = j;
    if (s.waits[j.id] && j.nation === me) { waits[j.id] = s.waits[j.id]; shift(j, TURN_H); continue; }
    if (cutOff(j)) { shift(j, TURN_H); continue; }
    const bill = billOf(j, t, until);
    ask({ id: j.id, nation: j.nation, since: j.since, money: bill.money, bag: bill.bag, cause: j.cause,
      paid: () => { const bagLeft: Bag = {}; for (const [k, v] of Object.entries(j.bagLeft)) { const n = v! - (bill.bag[k as StockId] ?? 0); if (n > EPS) bagLeft[k as StockId] = n; } jobs[j.id] = { ...j, left: Math.max(0, j.left - bill.money), bagLeft }; const h = officesSlow.of(j.nation) * TURN_H; if (h > 0) shift(j, h); },
      unpaid: () => shift(j, TURN_H) });
  }
  yield;
  for (const d of yield* factoryBills.now(turns)) ask(d);
  for (const d of atomBill.next('')) if (d.nation !== me || !s.waits[d.id]) ask(d);
  yield;
  const stopped: { id: string; why: string }[] = [];
  let seen = 0;
  const drawn: [string, Bag][] = [];
  for (const [nation, dues] of by) {
    if (++seen % 12 === 0) yield;
    const mine = nation === me, { go, stop } = settle(dues, mine ? treasury() : aiMoney(nation), (id) => stockOf(nation, id));
    const cash = new Map<MoneyCause, number>(), bag: Bag = {};
    for (const d of go) { cash.set(d.cause, (cash.get(d.cause) ?? 0) + d.money); addTo(bag, d.bag); }
    if (mine) for (const [cause, n] of cash) { if (n > 0) spendTreasury(n, cause); } else { const n = [...cash.values()].reduce((a, b) => a + b, 0); if (n > 0) aiPay(nation, Math.min(n, aiMoney(nation))); }
    if (Object.keys(bag).length) drawn.push([nation, bag]);
    for (const d of go) d.paid();
    for (const { due, why } of stop) {
      due.unpaid?.(why);
      if (why !== 'money') { const l = lack.get(nation) ?? lack.set(nation, {}).get(nation)!; l[why as StockId] = (l[why as StockId] ?? 0) + due.bag[why as StockId]!; }
      if (mine) { waits[due.id] = { why, at: t }; stopped.push({ id: due.id, why }); }
    }
  }
  if (drawn.length) spendBags(drawn, 'Building and making');
  yield;
  for (const [kind, ids] of still) jobKinds[kind].shift(ids, TURN_H);
  for (const [kind, m] of slow) for (const [h, ids] of m) jobKinds[kind].shift(ids, h);
  // (a factory that waits stays on the list until it is told to go on or to do something else)
  for (const [id, w] of Object.entries(st().waits)) if (!s.jobs[id] && !waits[id]) waits[id] = w;
  useWorks.setState({ jobs, waits });
  if (me) tellStops(stopped);
  return lack;
}

/* ---- telling ---------------------------------------------------------------------------------------------------------------- */

const tell = (id: string, severity: 'HIGH' | 'MEDIUM', headline: string, detail: string) =>
  useNotificationStore.getState().push({ id, gameDate: gameDate(now()), category: 'ECONOMIC', kind: 'money', severity, headline, detail, topic: 'build.now', about: [playerActor() ?? ''] });
function tellStops(stopped: readonly { id: string; why: string }[]): void {
  if (!stopped.length) return;
  const whys = [...new Set(stopped.map((x) => missing(x.why)))], n = stopped.length, id = `paused:${now()}`, was = st().stood;
  if (was) useNotificationStore.getState().dismiss(was); // (one such notice at a time)
  useWorks.setState({ stood: id });
  tell(id, 'HIGH', `${n === 1 ? `${nameOfWork(stopped[0].id)} has paused` : `${n} things have paused`}: ${whys.join(', ')}`,
    `They stand still, cost nothing and lose nothing. ${whys.includes('no money') ? 'Get money, then press Continue.' : 'Find what is missing, then press Continue.'}`);
}
/** What waits, the oldest first, with its price a turn and whether it could go on now. */
export interface Waiting { id: string; name: string; pid?: number; why: string; money: number; bag: Bag; since: number; ok: boolean; reason: string | null }
export function waitingList(): Waiting[] {
  const { waits, jobs } = st(), t = now(), me = playerActor() ?? '', out: Waiting[] = [];
  const lines = new Map(Object.keys(waits).some((id) => !jobs[id]) ? lineBills(me).map((d) => [d.id, d]) : []);
  for (const [id, w] of Object.entries(waits)) {
    const j = jobs[id], until = j && untilOf(j), line = lines.get(id);
    if (j ? until === null || until === undefined : !line) continue;
    const bill = j ? billOf(j, t, until! - TURN_H) : line!, reason = lackNow(bill.money, bill.bag);
    out.push({ id, name: nameOfWork(id), pid: j ? jobKinds[j.kind].pid(id)   : isAtom(id) ? atomBill.pid(id) : factoryBills.pid(id), why: w.why, money: bill.money, bag: bill.bag, since: j?.since ?? line!.since, ok: !reason, reason });
  }
  return out.sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1));
}
const lackNow = (cash: number, bag: Bag): string | null => (cash > EPS && cash > treasury() + EPS ? (treasury() < 0 ? 'Our treasury is below zero' : `Needs ${money(cash)}, more than we have`) : bagShort(playerActor() ?? '', bag));
export const nameOfWork = (id: string): string => { const j = st().jobs[id]; return j ? jobKinds[j.kind].name(id) : isAtom(id) ? atomBill.name(id) : factoryBills.name(id); };

/** Go on with one of ours. A building pays this turn's share at once, as when it began; a factory is paid at the end of the turn it works. */
export function goOn(id: string): { ok: boolean; reason?: string } {
  const w = waitingList().find((x) => x.id === id), j = st().jobs[id];
  if (!w) { forgetWait(id); return { ok: true }; }
  if (w.reason) return { ok: false, reason: w.reason };
  if (j) {
    pay(j.nation, w.money, w.bag, j.cause);
    jobKinds[j.kind].shift(new Set([id]), -TURN_H); // the turn that comes was already counted as lost
    const bagLeft: Bag = {};
    for (const [k, v] of Object.entries(j.bagLeft)) { const n = v! - (w.bag[k as StockId] ?? 0); if (n > EPS) bagLeft[k as StockId] = n; }
    useWorks.setState((s) => ({ jobs: { ...s.jobs, [id]: { ...j, left: Math.max(0, j.left - w.money), bagLeft } } }));
  }
  forgetWait(id);
  return { ok: true };
}
/** Everything that can go on, the oldest first. Says how many did. */
export function goOnAll(ids: readonly string[] = waitingList().map((w) => w.id)): number { let n = 0; for (const id of ids) if (st().waits[id] && goOn(id).ok) n++; return n; }
export const forgetWait = (id: string): void => { if (st().waits[id]) useWorks.setState((s) => { const { [id]: _, ...waits } = s.waits; return { waits }; }); };

/** After a turn and after every order: whether something that waits could go on (said once), and whether the money runs out soon (said once). */
export function lookAround(): void {
  const s = st();
  if (!playerActor()) return;
  const can = Object.keys(s.waits).length ? waitingList().filter((w) => w.ok).length : 0;
  if (can > 0 && !s.told) { useWorks.setState({ told: true }); tell('go-on', 'MEDIUM', `We can go on: ${can === 1 ? 'one thing waits' : `${can} things wait`}`, 'What was missing is there again. Choose what goes on.'); }
  else if (can === 0 && s.told) { useWorks.setState({ told: false }); useNotificationStore.getState().dismiss('go-on'); }
  if (!Object.keys(s.waits).length && s.stood) { useWorks.setState({ stood: undefined }); useNotificationStore.getState().dismiss(s.stood); }
}
/** The letter that comes when the treasury goes below zero (features/theatre/gameMessages puts the switches on it). */
export const BELOW_ZERO = 'below-zero';
/** At the end of a turn: "At this rate the money is gone in 5 turns." */
export function warnMoney(): void {
  const n = treasury() > 0 ? lasts() : null, soon = n !== null && n <= WORKS_RULES.warnTurns;
  if (soon && treasury() > 0 && !st().warned) tell('money-runs', 'HIGH', n! < 1 ? 'The money is gone next turn' : `At this rate the money is gone in ${turnsText(n!)}`, 'What is being built and made will pause then. Get money, or stop something.');
  if (soon !== st().warned) useWorks.setState({ warned: soon });
  const hole = treasury() < 0;
  if (hole && !st().hole) tellHole();
  if (!hole && st().hole) useNotificationStore.getState().dismiss(BELOW_ZERO);
  if (hole !== !!st().hole) useWorks.setState({ hole });
}
export const tellHole = (): void => useNotificationStore.getState().push({ id: BELOW_ZERO, gameDate: gameDate(now()), category: 'ECONOMIC', kind: 'money', severity: 'CRITICAL', headline: 'Our treasury is below zero', detail: 'Nothing is borrowed unless we sign for it. Everything we build and make stands still. This still comes due every turn; choose what we stop paying.', about: [playerActor() ?? ''] });

/* ---- the turn that comes ---------------------------------------------------------------------------------------------------- */

/** Our bills at the end of the coming turn, as things stand: what is asked in all, and who will be paid. */
export function nextBills(): { asked: number; money: Partial<Record<MoneyCause, number>>; bag: Bag; stops: number } {
  const me = playerActor();
  if (!me) return { asked: 0, money: {}, bag: {}, stops: 0 };
  const dues = duesNext(me), have = nextTurnHas.goods(me), { go, stop } = settle(dues, nextTurnHas.money(), (id) => have[id] ?? 0);
  const cash: Partial<Record<MoneyCause, number>> = {}, bag: Bag = {};
  for (const d of go) { cash[d.cause] = (cash[d.cause] ?? 0) + d.money; addTo(bag, d.bag); }
  const labs = labBills.next(me); if (labs > 0) cash.study = labs;
  return { asked: dues.reduce((n, d) => n + d.money, 0) + labs, money: cash, bag, stops: stop.length };
}
const nothing = () => {};
function duesNext(nation: string): Due[] {
  const { jobs, waits } = st(), t = (Math.floor(now() / TURN_H + EPS) + 1) * TURN_H, mine = nation === playerActor(), out: Due[] = [];
  for (const j of Object.values(jobs)) {
    if (j.nation !== nation || (mine && waits[j.id])) continue;
    const until = untilOf(j);
    if (until === null || until <= t + EPS || cutOff(j)) continue;
    out.push({ id: j.id, nation, since: j.since, cause: j.cause, ...billOf(j, t, until), paid: nothing });
  }
  for (const d of lineBills(nation)) if (!mine || !waits[d.id]) out.push(d);
  return out;
}
/** Goods every country's works and factories ask a turn: wanted on the market like any other need, and drawn from the depot only when the bill is paid whole. */
export function goodsAsked(): Map<string, Float64Array> {
  const out = new Map<string, Float64Array>(), { jobs, waits } = st(), t = (Math.floor(now() / TURN_H + EPS) + 1) * TURN_H, me = playerActor();
  const add = (n: string, bag: Bag) => { let row = out.get(n); for (const [k, v] of Object.entries(bag)) if (v! > 0) { if (!row) out.set(n, (row = new Float64Array(STOCK_IDS.length))); row[STOCK_IDS.indexOf(k as StockId)] += v!; } };
  for (const j of Object.values(jobs)) {
    if (!Object.keys(j.bagLeft).length || (j.nation === me && waits[j.id])) continue;
    const until = untilOf(j);
    if (until !== null && until > t + EPS) add(j.nation, billOf(j, t, until).bag);
  }
  for (const d of factoryBills.next('')) if (d.nation !== me || !waits[d.id]) add(d.nation, d.bag);
  return out;
}
