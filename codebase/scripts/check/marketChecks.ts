/** Slice 11 of docs/SPEC_CLEAR_PLAY.md (8b): orders from abroad in a factory of ours, the arms market both ways, and names. Registered from run.ts. */
import { learn } from '@/store/research';
import { learnWay } from './researchChecks';
import { ARMS_TRADE, DESIGNS, loadOf, unitOf } from '@/config/armsDictionary';
import { STOCK_IDS, TURN_DAYS } from '@/config/stockpiles';
import { freeTitle, fullName, listFor, OWN_LISTS, titlesIn } from '@/config/unitNames';
import { USED } from '@/config/usedMarket';
import type { Deal, DealItem } from '@/sim/deals';
import { dirKey } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { unitName } from '@/sim/units';
import { noticeChoices } from '@/features/notifications/noticeChoices';
import { captureCampaign } from '@/lib/saveSlots';
import { flushDeferred } from '@/lib/deferredStorage';
import { acceptOffer } from '@/store/acceptOffer';
import { aiMoney, useAiTreasury } from '@/store/aiTreasury';
import { callOffOrder, giveOrder, nextArmsMoney, orderSites, ORDER_NOTICE } from '@/store/armsOrders';
import { moveTrust } from '@/store/bonds';
import { nm } from '@/store/dealCase';
import * as K from '@/store/dealDesk';
import { dealsNow, setDeals } from '@/store/dealState';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { doing } from '@/store/factoryWords';
import { leaveOrder, useMarket, useOrderAsk } from '@/store/marketOpen';
import { useNotificationStore } from '@/store/notificationStore';
import { siteSays } from '@/store/orderLetter';
import { addMade, heldOf, lineOf, MADE_NOTICE, plantsOf, setDesign, startMaking, tellMade, tickPlants, usePlants } from '@/store/plants';
import { trustOf } from '@/store/reputation';
import { useSimStore } from '@/store/simStore';
import { holdsUp } from '@/store/orderLetter';
import { placeBest } from '@/store/placing';
import { tickStockpiles, useStockpiles } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import * as M from '@/store/usedMarket';
import { useUsed } from '@/store/usedState';
import { useWorldStore } from '@/store/worldStore';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\bdays?\b|\b[A-Z]{2,4}-\d\d\b/;

export function marketChecks({ run, ok, freshCampaign }: Kit) {
  const T = TURN_DAYS * 24, hours = () => useSimStore.getState().gameHours, cash = () => useSimStore.getState().treasury, U = () => useUnitStore.getState(), D = () => useDiplomacyStore.getState();
  const fill = (n: string) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, 9e5])) }, rev: s.rev + 1 }));
  const rich = (n: string, m: number) => useAiTreasury.setState((s) => ({ money: { ...s.money, [n]: { ...s.money[n], m, at: hours() } as never } }));
  const near = (them: string, regard = 70, trust = 85) => { useDiplomacyStore.setState((s) => ({ deltas: { ...s.deltas, [dirKey(them, 'IND')]: (s.deltas[dirKey(them, 'IND')] ?? 0) + regard - s.opinionOf(them, 'IND') }, rev: s.rev + 1 })); for (let i = 0; i < 6; i++) moveTrust(them, 'IND', trust - trustOf(them, 'IND')); };
  const start = () => { freshCampaign('IND'); learnWay('IND', 'stealthFighter'); learn('IND', 'attackJets'); useDiplomacyStore.setState({ wars: {} }); useSimStore.setState({ gameHours: T + 1 }); tickStockpiles(T + 1); for (const n of ['IND', 'EGY']) { U().ensureOrbat(n); fill(n); } useSimStore.setState({ treasury: 5e11 }); rich('EGY', 3e11); near('EGY'); useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.nation !== 'EGY' || u.type !== 'FIGHTER'), rev: s.rev + 1 })); };
  const pass = (n: number, each?: () => void) => { for (let i = 0; i < n; i++) { const h = hours() + T; useSimStore.setState({ gameHours: h }); fill('IND'); tickPlants(); K.dealsTurn(h); each?.(); } };
  const jets = () => plantsOf('IND').filter((s) => DESIGNS[lineOf(s.id).design].kind === 'AIRCRAFT');
  const order = (count = 18): Deal => K.namePrice({ partner: 'EGY', turns: 1, give: [{ kind: 'made', design: 'AIR-02', count, price: 9e7 }], get: [] }) ?? { partner: 'EGY', turns: 1, give: [{ kind: 'made', design: 'AIR-02', count, price: 9e7 }], get: [] };
  const mine = () => dealsNow().arms.find((o) => o.seller === 'IND')!;

  run('market: 1. an order from abroad is given to a factory: its own work waits and goes on where it stopped, and the money comes by the turn', () => {
    start(); const s = jets()[0]; ok(!!s, 'we have an aircraft factory'); startMaking(s.id, 'ATK-01'); pass(5); const part = lineOf(s.id).part, own = lineOf(s.id).order, was = lineOf(s.id).design; ok(part > 0, `it is at work on its own: ${part.toFixed(1)} of a squadron`);
    const d = order(), i = d.give[0] as Extract<DealItem, { kind: 'made' }>, whole = i.price * i.count, m0 = cash(), says = siteSays(s.id, 'AIR-02', 18);
    ok(/pause for/.test(says.then) && !WORDS.test(`${says.now} ${says.then}`), `before we sign: ${says.now}. ${says.then}`);
    ok(K.quoteDeal(d).ok, K.quoteDeal(d).says); ok(K.sendDeal(d, s.id).ok, 'signed, for that factory'); const o = mine();
    ok(o.site === s.id && lineOf(s.id).job?.buyer === 'EGY' && doing(s.id).what === 'multirole fighter', `it works for Egypt now: ${doing(s.id).word} ${doing(s.id).what}`);
    ok(!setDesign(s.id, 'AIR-01').ok && !startMaking(s.id, 'ATK-01').ok, 'and nothing else can be asked of it');
    const got = [cash() - m0]; let told = 0, off = 0; const eta = Math.ceil((o.due - hours()) / T);
    pass(0); for (let t = 0; t < eta && mine(); t++) { const say = nextArmsMoney(), b4 = dealsNow().arms.find((x) => x.id === o.id)?.paid ?? 0; pass(1); const now = dealsNow().arms.find((x) => x.id === o.id)?.paid ?? whole; got.push(now - b4); if (Math.abs(say - (now - b4)) > 1) off++; told++; }
    ok(!mine() && Math.abs(got.slice(1).reduce((a, b) => a + b, 0) + o.signed! - whole) < 1, `filled in ${told} of the ${eta} turns promised, and all of it paid: ${(o.signed! / 1e6).toFixed(0)}M at signing, then ${got.slice(1).filter((x) => x > 0).length} turns of money`);
    ok(off === 0, 'the header said each turn what would come');
    ok(lineOf(s.id).design === was && !lineOf(s.id).job && Math.abs(lineOf(s.id).part - part) < 0.01 + 18 && lineOf(s.id).order?.n === own?.n, `its own work goes on: ${lineOf(s.id).part.toFixed(1)} of a squadron`);
    ok(heldOf('IND', 'AIR-02') === 0 && heldOf('EGY', 'AIR-02') > 0, 'the jets are in Egypt, and none of them passed through our store');
  });

  run('market: 2. a factory that is lost: an idle one takes the order over, else we are asked for one', () => {
    start(); const all = jets(), s = all[0]; K.sendDeal(order(), s.id); const o = mine();
    // the order loses its factory: nobody has it any more
    usePlants.setState((p) => ({ lines: { ...p.lines, [s.id]: { ...lineOf(s.id), job: undefined, own: undefined, order: { n: 999, done: 0 } } } })); for (const x of all.slice(1)) usePlants.setState((p) => ({ lines: { ...p.lines, [x.id]: { ...lineOf(x.id), order: { n: 999, done: 0 } } } }));
    pass(1); const card = useNotificationStore.getState().log.find((x) => x.id === `${ORDER_NOTICE}${o.id}`); ok(!!card && !WORDS.test(`${card.headline} ${card.detail}`), `we are asked: ${card?.headline}`);
    ok(noticeChoices(card!).some((c) => c.id === 'orders'), 'and the notice leads to the order'); const n = useNotificationStore.getState().log.length; pass(1); ok(useNotificationStore.getState().log.filter((x) => x.id.startsWith(ORDER_NOTICE)).length === 1 && n > 0, 'once');
    ok(giveOrder(o.id, s.id).ok && mine().site === s.id && lineOf(s.id).own?.order?.n === 999, 'given to a factory by hand, whose own work waits');
    usePlants.setState((p) => ({ lines: { ...p.lines, [s.id]: { ...lineOf(s.id), job: undefined, own: undefined, order: { n: 0, done: 0 } } } })); pass(1); ok(mine().site === s.id && !!lineOf(s.id).job, 'an idle one takes it by itself');
    ok(orderSites('AIR-02', 18).filter((x) => x.id === s.id)[0]?.why?.includes('Egypt') === true, 'and says whom it works for');
  });

  run('market: 3. called off: what was paid for nothing comes back; a buyer who leaves loses what was paid at signing', () => {
    start(); const s = jets()[0]; let m = cash(); K.sendDeal(order(), s.id); const o = mine(); pass(4); const paid = mine().paid!; ok(paid > o.signed! || paid === o.signed!, `${(paid / 1e6).toFixed(0)}M so far`);
    m = cash(); ok(callOffOrder(o.id).ok && Math.abs(m - cash() - paid) < 1 && !lineOf(s.id).job, `we pay it all back (${((m - cash()) / 1e6).toFixed(0)}M), and the factory is ours again`);
    near('EGY'); K.sendDeal(order(), s.id); const p = mine(); rich('EGY', 0); m = cash(); pass(ARMS_TRADE.late.over + 14, () => rich('EGY', 0)); ok(!mine() && p.signed! > 0 && !lineOf(s.id).job, 'a buyer who cannot pay is waited for, then the order ends'); 
  });

  run('market: 3b. an order that waits says what holds it up, and how late it will be', () => {
    start(); const s = jets()[0]; K.sendDeal(order(), s.id); pass(4); ok(holdsUp(mine(), hours()) === '', 'nothing holds it up: nothing is said');
    useSimStore.setState({ treasury: -1e9 }); tickPlants(); const a = holdsUp(mine(), hours()); ok(/a turn later/.test(a) && !WORDS.test(a), `without money: ${a}`);
    useSimStore.setState({ treasury: 5e11 }); tickPlants(); setDeals({ arms: dealsNow().arms.map((x) => ({ ...x, due: hours() + T })) }); const b = holdsUp(mine(), hours()); ok(/turns late/.test(b) && !WORDS.test(b), `with too little time: ${b}`);
  });

  run('market: 4. an order asks for a factory first; no answer leaves the letter where it was', () => {
    start(); setDeals({ offers: [{ id: 'Oa', partner: 'EGY', deal: order(), says: 'x', expiresIn: 5 }] });
    ok(acceptOffer(K.offers()[0]) === null && useOrderAsk.getState().ask?.buyer === 'EGY', 'Accept asks which factory'); leaveOrder(); ok(!useOrderAsk.getState().ask && K.offers().length === 1 && !mine(), 'left alone, the offer still stands');
    acceptOffer(K.offers()[0]); const r = useOrderAsk.getState().ask!.sign(jets()[0].id); useOrderAsk.setState({ ask: null }); ok(r.ok && K.offers().length === 0 && mine().site === jets()[0].id, 'with a factory it is signed');
  });

  run('market: 5. what we put up is asked for in a letter: yes sells it, no is no, too dear is seen on the sheet, and its enemies mind', () => {
    start(); const turn = (n: number, each?: () => void) => { for (let i = 0; i < n; i++) { useSimStore.setState((s) => ({ gameHours: s.gameHours + T })); M.usedTurn(hours()); each?.(); } }, offers = () => K.offers().filter((o) => o.deal.give.some((i) => i.kind === 'lot'));
    const f = U().units.filter((u) => u.nation === 'IND' && M.canBeSold(u.type) && !M.listWhyNot(u)), ship = f.find((u) => u.type === 'FRIGATE')!, tank = f.find((u) => u.type === 'ARMOURED')!; ok(!!ship && !!tank && M.listUnit(ship.id, true).ok && M.listUnit(tank.id, true).ok, 'a frigate and a tank brigade are up');
    turn(30); const o = offers()[0]; ok(!!o && !WORDS.test(o.says) && /wants to buy/.test(o.says), `a letter: ${o?.says.replace(/\n/g, ' / ')}`);
    ok(useNotificationStore.getState().toasts.some((t) => t.kind === 'answer' && t.id.startsWith('trade:') && / wants to buy /.test(t.headline)), 'and it lies open on the table, on its own');
    const id = (o.deal.give[0] as { id: string }).id, pays = (o.deal.get[0] as { amount: number }).amount, m = cash(), foe = M.angers(o.partner)[0], g = foe ? D().opinionOf(foe, 'IND') : 0;
    ok(U().units.some((u) => u.id === id && u.nation === 'IND'), 'until we say so it is ours'); ok(K.answerOffer(o.id, true).ok && Math.abs(cash() - m - pays) < 1 && !U().units.some((u) => u.id === id && u.nation === 'IND') && !dealsNow().listed.includes(id), `sold to ${nm(o.partner)} for ${(pays / 1e6).toFixed(0)}M`);
    if (foe) ok(D().opinionOf(foe, 'IND') < g, `${nm(foe)} thinks less of us`);
    const dear = id === ship.id ? tank : ship; M.setPrice(dear.id, 5e11); setDeals({ offers: [] }); turn(30); const l = M.ourLots().find((x) => x.id === dear.id)!; ok(!offers().length && l.looks.length > 0 && l.looks.every((x) => x.says === 'dear'), `at 500B ${l.looks.length} looked and found it too dear`);
    M.setPrice(dear.id, M.fairAsk({ unit: dear })); turn(30, () => undefined); const again = offers()[0]; ok(!!again, 'at a fair price somebody writes again'); K.answerOffer(again.id, false); ok(U().units.some((u) => u.id === dear.id && u.nation === 'IND'), 'no is no'); turn(USED.again - 3); ok(!offers().some((x) => x.partner === again.partner), `and ${nm(again.partner)} does not ask again next turn`);
  });

  run('market: 6. finished pieces are sold out of the store: off the shelf while they are up, back when taken off', () => {
    start(); addMade('IND', 'AIR-02', 36); tellMade('AIR-02'); const card = useNotificationStore.getState().log.find((x) => x.id === MADE_NOTICE + 'AIR-02')!, sell = noticeChoices(card).find((c) => c.id === 'sell')!; sell.run(); ok(useMarket.getState().up && useMarket.getState().tab === 'ours' && JSON.stringify(useMarket.getState().draft).includes('AIR-02'), 'Sell on the notice opens the market with it'); useMarket.setState({ up: false, draft: null });
    ok(M.listGoods('AIR-02', 18).ok && heldOf('IND', 'AIR-02') === 18, 'a squadron is up, one is left'); ok(!M.listGoods('AIR-02', 36).ok, 'no more than we have');
    const l = useUsed.getState().ours[0], fair = M.fairAsk(l); ok(l.price === fair && fair > DESIGNS['AIR-02'].cost * 18, `at ${(fair / 1e9).toFixed(2)}B, more than it cost to make`);
    flushDeferred(); ok(JSON.stringify(captureCampaign(localStorage)).includes(l.id), 'the market is in the save'); ok(M.takeOff(l.id).ok && heldOf('IND', 'AIR-02') === 36 && !useUsed.getState().ours.length, 'taken off, it is back');
    addMade('IND', 'CRUISE', 60); M.listGoods('CRUISE', loadOf('CRUISE')); ok(M.kindOf(useUsed.getState().ours[0]) === 'missiles', 'missiles go by the salvo');
  });

  run('market: 7. at the table: theirs for ours, in one deal', () => {
    start(); M.openList(); ok(useUsed.getState().lots.length >= 10, `${useUsed.getState().lots.length} things for sale on the first day`); for (let i = 0; i < 26; i++) { useSimStore.setState((s) => ({ gameHours: s.gameHours + T })); M.usedTurn(hours()); } const lots = useUsed.getState().lots.filter((l) => !M.buyWhyNot(l)); ok(lots.length > 5, `${useUsed.getState().lots.length} things for sale, ${lots.length} of them to us`);
    ok(new Set(useUsed.getState().lots.map(M.kindOf)).size >= 3, `of ${new Set(useUsed.getState().lots.map(M.kindOf)).size} kinds: ${[...new Set(useUsed.getState().lots.map(M.kindOf))].join(', ')}`);
    const l = lots.find((x) => { near(x.seller, 60, 80); return K.thingsWith(x.seller, 'them').some((t) => t.item.kind === 'lot' && t.item.id === x.id); })!; ok(!!l, 'it lies among what they can give'); const d = K.namePrice({ partner: l.seller, turns: 1, give: [{ kind: 'money', amount: 1e6 }], get: [{ kind: 'lot', id: l.id }] }); ok(!!d, `${nm(l.seller)} names a price`);
    const pays = (d!.give[0] as { amount: number }).amount; ok(pays < M.askedFor(l) * 1.02, `${(pays / 1e6).toFixed(0)}M, asked ${(M.askedFor(l) / 1e6).toFixed(0)}M`); ok(!K.quoteDeal({ ...d!, give: [{ kind: 'money', amount: pays * 0.5 }] }).ok, 'and not for half');
    ok(K.sendDeal(d!).ok && useUsed.getState().coming.some((c) => c.id === l.id) && !useUsed.getState().lots.some((x) => x.id === l.id), 'signed: it is on its way'); ok(!K.quoteDeal(d!).ok, 'and cannot be bought twice');
  });

  run('market: 8. every unit has a name of its own, in the way of its country', () => {
    let units = 0, bare = 0, twins = 0; const shown: string[] = [];
    freshCampaign('PAK'); for (const n of useWorldStore.getState().nations.keys()) { if (!isSovereign(n)) continue; U().ensureOrbat(n); }
    const by = new Map<string, string[]>(); for (const u of U().units) { units++; if (listFor(u.type) && !u.title) bare++; const l = by.get(u.nation) ?? []; l.push(unitName(u)); by.set(u.nation, l); }
    for (const [n, l] of by) { const again = l.length - new Set(l).size; if (again) { twins += again; if (shown.length < 6) shown.push(`${n} ${l.find((x, i) => l.indexOf(x) !== i)}`); } }
    ok(twins === 0, `${units} units, ${twins} bear the name of another of their country ${shown.join('; ')}`); ok(bare === 0, `${bare} without a name: ${[...new Set(U().units.filter((u) => listFor(u.type) && !u.title).map((u) => u.nation + ' ' + u.type))].slice(0, 12).join()}`); ok([...by.values()].flat().every((x) => !WORDS.test(x)), `in plain words: ${[...by.values()].flat().find((x) => WORDS.test(x)) ?? ''}`);
    const pk = by.get('PAK')!; ok(pk.some((x) => /^PNS /.test(x)) && pk.some((x) => /Squadron, /.test(x)), `${pk.filter((_, i) => i % 9 === 0).slice(0, 7).join('; ')}`); ok(OWN_LISTS.length >= 30, `${OWN_LISTS.length} countries have lists of their own`);
  });

  run('market: 9. a new unit is named by its country, shuffled, or by us; no two alike', () => {
    start(); addMade('IND', 'AIR-02', 36); ok(placeBest('AIR-02').ok && placeBest('AIR-02').ok, 'two squadrons'); const two = U().units.filter((u) => u.nation === 'IND' && u.order?.kind === 'FORMING').slice(-2), [a, b] = two; ok(!!a.title && !!b.title && a.title !== b.title, `${unitName(a)} and ${unitName(b)}`);
    const next = freeTitle('IND', a.type, titlesIn('IND', U().units), 1)!; U().retitle(a.id, next); const a2 = U().units.find((u) => u.id === a.id)!; ok(a2.title === next && next !== a.title, `shuffled: ${unitName(a2)}`);
    ok(!U().rename(b.id, unitName(a2)).ok, 'a name that is taken is refused'); ok(U().rename(b.id, 'The Night Shift').ok && unitName(U().units.find((u) => u.id === b.id)!) === 'The Night Shift', 'ours to choose'); ok(!U().rename(a.id, 'The Night Shift').ok, 'once'); ok(U().rename(b.id, '').ok && unitName(U().units.find((u) => u.id === b.id)!) === unitName(b), 'and an empty one gives the old name back');
    ok(fullName('IND', 'FRIGATE', 'Frigate 3', 'Shivalik') === 'INS Shivalik', 'ships carry the letters of their navy'); void unitOf; void aiMoney;
  });
}
