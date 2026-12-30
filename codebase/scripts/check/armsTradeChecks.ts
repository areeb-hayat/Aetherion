/** A4 (docs/SPEC_ARMS.md 6): the arms market. Orders both ways, late and called off, the other countries among themselves, used units. Registered from run.ts. */
import { learnWay } from './researchChecks';
import * as M from '@/store/usedMarket';
import { useUsed } from '@/store/usedState';
import { AIRCRAFT, ARMS_TRADE, DESIGNS, MISSILE_IDS, pieces, PLANTS, UNIT_OF, type MissileId } from '@/config/armsDictionary';
import { ORDER } from '@/config/dealsDictionary';
import { MODELS, modelByCode, PLAIN } from '@/config/models';
import { STOCK_IDS, TURN_DAYS } from '@/config/stockpiles';
import { isRetired } from '@/config/unitSpecs';
import type { Deal, DealItem } from '@/sim/deals';
import { dirKey, isRival, pairKey } from '@/sim/diplomacy';
import { isActive } from '@/sim/units';
import { newWar as freshWar } from '@/sim/war';
import { captureCampaign } from '@/lib/saveSlots';
import { flushDeferred } from '@/lib/deferredStorage';
import { aiMoney, useAiTreasury } from '@/store/aiTreasury';
import { aiMarket, armsSellers, callOffOrder, designTier, fairPrice, lotOf, placeOrder, saleWhyNot, turnsToFill } from '@/store/armsOrders';
import { moveTrust } from '@/store/bonds';
import { useBuildingStore } from '@/store/buildings';
import { caseOf, nm } from '@/store/dealCase';
import * as K from '@/store/dealDesk';
import { handlerOf, newPrice } from '@/store/dealItems';
import { dealsNow, owedBy, setDeals, useDeals } from '@/store/dealState';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { addMade, lineOf, MADE_NOTICE, madeOf, plantsOf, readyMade, setDesign, tickPlants } from '@/store/plants';
import { wanted } from '@/store/recruit';
import { trustOf } from '@/store/reputation';
import { useSimStore } from '@/store/simStore';
import { tickStockpiles, useStockpiles } from '@/store/stockpiles';
import { useTradeState } from '@/store/tradeState';
import { useUnitStore } from '@/store/unitStore';
import { openingRounds, roundsOf, useWarfare } from '@/store/warfare';
import { useWorldStore } from '@/store/worldStore';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\bdays?\b|\bkm\b|\b[A-Z]{2,4}-\d\d\b/;

export function armsTradeChecks({ run, ok, freshCampaign }: Kit) {
  const D = () => useDiplomacyStore.getState(), hours = () => useSimStore.getState().gameHours, cash = () => useSimStore.getState().treasury, T = TURN_DAYS * 24;
  const log = () => useNotificationStore.getState().log, said = (re: RegExp) => log().find((n) => re.test(n.headline));
  const fill = (n: string, units = 5000) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, units])) }, rev: s.rev + 1 }));
  const rich = (n: string, m = 5e11) => { if (n === 'IND') useSimStore.setState({ treasury: m }); else useAiTreasury.setState((s) => ({ money: { ...s.money, [n]: { ...s.money[n], m, at: hours() } as never } })); };
  const near = (them: string, us: string, regard: number, trust = 80) => {
    useDiplomacyStore.setState((s) => ({ deltas: { ...s.deltas, [dirKey(them, us)]: (s.deltas[dirKey(them, us)] ?? 0) + regard - s.opinionOf(them, us) }, rev: s.rev + 1 }));
    for (let i = 0; i < 6 && Math.abs(trustOf(them, us) - trust) > 1; i++) moveTrust(them, us, trust - trustOf(them, us));
  };
  const hangar = (n: string) => plantsOf(n).find((s) => s.code === PLANTS.AIRCRAFT.code)!;
  const start = () => { freshCampaign('IND'); learnWay('IND', 'bombers'); useSimStore.setState({ gameHours: T + 1 }); tickStockpiles(T + 1); for (const n of ['IND', 'FRA', 'EGY', 'USA']) { useUnitStore.getState().ensureOrbat(n); fill(n); } rich('IND', 2e12); rich('FRA', 1e12); rich('EGY', 2e11); };
  /** One turn of the plants and the desk alone, with the depots kept full. */
  const pass = (turns: number, each?: (t: number) => void) => { for (let i = 0; i < turns; i++) { const h = hours() + T; useSimStore.setState({ gameHours: h }); tickPlants(); K.dealsTurn(h); each?.(i + 1); } };
  const lose = (n: string, type: string, k: number) => { const gone = new Set(useUnitStore.getState().units.filter((u) => u.nation === n && u.type === type).slice(0, k).map((u) => u.id)); useUnitStore.setState((s) => ({ units: s.units.filter((u) => !gone.has(u.id)), rev: s.rev + 1 })); };
  const made = (design: string, count: number, price = 0): Extract<DealItem, { kind: 'made' }> => ({ kind: 'made', design, count, price });
  const buying = (partner: string, i: DealItem): Deal => ({ partner, turns: 1, give: [], get: [i] });
  const priceIn = (d: Deal | null) => { const i = d && [...d.give, ...d.get].find((x) => x.kind === 'made'); return i && i.kind === 'made' ? i.price : 0; };

  run('arms: 19. new weapons are bought from a maker: their price, their turns, and why not', () => {
    start(); near('FRA', 'IND', 75, 90);
    const list = armsSellers('AIR-02');
    ok(list.some((x) => x.seller === 'FRA' && !x.why) && !list.some((x) => x.seller === 'NGA' || x.seller === 'IND'), `${list.length} other countries have a plant and the design`);
    ok(list.every((x) => x.price >= AIRCRAFT['AIR-02'].cost * (1 + ORDER.margin[3] * 0.4) && x.turns > ORDER.ship && !WORDS.test(x.why ?? '')), 'each asks what one costs to make and a margin, and says how long');
    ok(ORDER.margin[designTier('AIR-03')] > ORDER.margin[designTier('ATK-01')] , 'a modern design carries a bigger margin');
    const before = fairPrice('FRA', 'IND', 'AIR-02');
    useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pairKey('IND', 'PAK')]: freshWar('IND', 'PAK', 0) } }));
    ok(fairPrice('FRA', 'IND', 'AIR-02') > before, 'and a buyer at war pays more'); useDiplomacyStore.setState({ wars: {} });
    const d = K.namePrice(buying('FRA', made('AIR-02', 18)));
    ok(!!d && priceIn(d) > AIRCRAFT['AIR-02'].cost && K.quoteDeal(d).ok, `France would sign: ${d && K.dealWords(d).get}`);
    const low = K.quoteDeal(buying('FRA', made('AIR-02', 18, priceIn(d) * 0.8)));
    ok(!low.ok && low.counters.some((c) => priceIn(c.deal) > priceIn(d) * 0.8), `offered a fifth less, it counters: ${low.counters[0]?.says}`);
    near('FRA', 'IND', 20, 60);
    ok(!K.quoteDeal(d!).ok, `at a distance it will not: ${K.quoteDeal(d!).says}`);
    near('USA', 'IND', 90, 95);
    ok(/to nobody/.test(saleWhyNot('USA', 'IND', 'IRBM') ?? '') , `some things are not for sale: ${saleWhyNot('USA', 'IND', 'IRBM')}`);
    ok(/plant|cannot make/.test(saleWhyNot('EGY', 'IND', 'AIR-03') ?? ''), `nor what they do not make: ${saleWhyNot('EGY', 'IND', 'AIR-03')}`);
    ok(/order/.test(handlerOf({ kind: 'units', code: 'AIR-03', count: 1 }).block?.({ kind: 'units', code: 'AIR-03', count: 1 }, 'them', caseOf('USA') as never) ?? ''), 'what a plant makes is not handed out as ready squadrons');
    for (const x of Object.keys(DESIGNS)) ok(!WORDS.test(pieces(2, x)) && !WORDS.test(K.dealWords(buying('USA', made(x, lotOf(x), 1e7))).get), K.dealWords(buying('USA', made(x, lotOf(x), 1e7))).get);
  });

  run('arms: 20. ordered, made in their plant, a third paid at signing and the rest by the turn, recruited with the one button', () => {
    start(); near('FRA', 'IND', 75, 90);
    // India has never learnt to make it, and may still fly it
    const d = K.namePrice(buying('FRA', made('AIR-02', 36)))!, price = priceIn(d), m0 = cash(), f0 = aiMoney('FRA');
    const r = K.sendDeal(d);
    const o = dealsNow().arms.find((x) => x.seller === 'FRA' && x.buyer === 'IND')!;
    ok(r.ok && !!o && o.left === 36 && Math.abs(m0 - cash() - o.signed!) < 1 && Math.abs(o.signed! / (price * 36) - ARMS_TRADE.first) < 0.01, `ordered, and ${((m0 - cash()) / 1e9).toFixed(2)}B paid at signing`);
    ok(dealsNow().promises.some((p) => p.id === o.id && p.kind === 'endUse'), 'with our promise about how they are used');
    ok(lineOf(hangar('FRA').id).design === 'AIR-02' || plantsOf('FRA').some((s) => lineOf(s.id).design === 'AIR-02'), 'a French plant is on it');
    const eta = Math.ceil((o.due - hours()) / T); let first = 0, last = 0;
    pass(eta, (t) => { fill('FRA'); rich('FRA', Math.max(1e12, aiMoney('FRA'))); if (!first && dealsNow().arms.find((x) => x.id === o.id)?.left === 18) first = t; if (!last && !dealsNow().arms.some((x) => x.id === o.id)) last = t; });
    ok(first > 0 && last > first && last <= eta, `the first eighteen in ${first} turns, the rest in ${last}, promised in ${eta}`);
    ok(madeOf('IND', 'AIR-02') >= 36, 'they stand in our store');
    ok(m0 - cash() >= price * 36 - 1 && m0 - cash() < price * 36 * 1.5, `paid ${((price * 36) / 1e9).toFixed(1)}B by the time the last one came`); void f0;
    const card = useNotificationStore.getState().toasts.find((x) => x.id === MADE_NOTICE + 'AIR-02') ?? log().find((x) => x.id === MADE_NOTICE + 'AIR-02');
    ok(!!card && /can be recruited/.test(card.headline) && !WORDS.test(`${card.headline} ${card.detail}`), `${card?.headline}`);
    ok(readyMade('IND').includes('AIR-02'), 'and one button recruits a squadron');
    // the promise: not passed on
    setDeals({ promises: dealsNow().promises.map((p) => ({ ...p, until: hours() + 99 * T })) });
    ok(/promised/.test(saleWhyNot('IND', 'EGY', 'AIR-02') ?? ''), `not ours to sell on: ${saleWhyNot('IND', 'EGY', 'AIR-02')}`);
    { const u = useUnitStore.getState().units.find((x) => x.nation === 'IND' && (x.model ?? PLAIN[x.type]) === 'AIR-02'); ok(!u || /promised/.test(M.listUnit(u.id, true).reason ?? ''), 'nor as a used squadron'); }
    // missiles go into the stock
    near('FRA', 'IND', 75, 90); const c0 = roundsOf('IND').CRUISE; placeOrder('FRA', 'IND', 'CRUISE', 40, 2e6); addMade('FRA', 'CRUISE', 500);
    pass(4, () => { fill('FRA'); });
    ok(roundsOf('IND').CRUISE >= c0 + 40 && !!said(/cruise missiles from France/), 'missiles bought in join the stock');
  });

  run('arms: 21. orders to us: asked for in a letter, made in our factory, paid by the turn, and our name on the line', () => {
    start(); useDiplomacyStore.setState({ wars: {} });
    // somebody with jets to lose, and no plant to make more
    const B = [...useWorldStore.getState().nations.keys()].filter((n) => n !== 'IND' && !plantsOf(n).length && !isRival(n, 'IND')).find((n) => { useUnitStore.getState().ensureOrbat(n); return useUnitStore.getState().units.some((u) => u.nation === n && u.type === 'FIGHTER'); })!, name = nm(B);
    near(B, 'IND', 60, 80); lose(B, 'FIGHTER', 99);
    // only we are willing: nobody else thinks well of them
    for (const n of new Set(plantsOf().map((s) => s.nation))) if (n !== 'IND') near(n, B, -40);
    let offer = undefined as ReturnType<typeof K.offers>[number] | undefined;
    pass(12, () => { rich(B, 2e11); offer ??= K.offers().find((o) => o.partner === B && o.deal.give[0]?.kind === 'made'); });
    ok(!!offer && !WORDS.test(offer.says) && /wants .*\nThey pay .* at signing, .* a turn\.\nIt costs us .*(left over|We lose).*\n.*factory/.test(offer.says), `${name} asks: ${offer?.says}`);
    if (!offer) return;
    const i = offer.deal.give[0] as Extract<DealItem, { kind: 'made' }>;
    ok(i.price > DESIGNS[i.design].cost, 'and pays more than one costs us to make');
    if (!K.offers().some((o) => o.id === offer!.id)) setDeals({ offers: [...dealsNow().offers, offer] });
    ok(K.answerOffer(offer.id, true, hangar('IND').id).ok && dealsNow().arms.some((x) => x.buyer === B && x.left === i.count && x.site === hangar('IND').id) && owedBy('IND', i.design) === 0, 'accepted: that factory has it, and nothing of our own store is owed');
    const o = dealsNow().arms.find((x) => x.buyer === B)!, eta = Math.ceil((o.due - hours()) / T), own = madeOf('IND', i.design);
    const t0 = trustOf(B, 'IND'), g0 = D().opinionOf(B, 'IND'), e0 = madeOf(B, i.design); let paid = 0;
    pass(eta, () => { rich(B, 2e11); const m = cash(); fill('IND'); paid = Math.max(paid, cash() - m); });
    ok(!dealsNow().arms.some((x) => x.id === o.id) && madeOf(B, i.design) >= e0 + i.count, `delivered inside the ${eta} turns promised`); void own;
    ok(!!said(new RegExp(`handed to ${name}`)) && trustOf(B, 'IND') >= t0 && D().opinionOf(B, 'IND') > g0, `they think better of us: ${g0.toFixed(1)} to ${D().opinionOf(B, 'IND').toFixed(1)}`);
    // late
    useBuildingStore.setState((b) => ({ hurt: { ...b.hurt, [hangar('IND').id]: 1 } as never })); for (const s of plantsOf('IND')) useBuildingStore.setState((b) => ({ hurt: { ...b.hurt, [s.id]: 1 } as never }));
    addMade('IND', i.design, -madeOf('IND', i.design));
    const l = placeOrder('IND', B, i.design, 18, i.price); setDeals({ arms: dealsNow().arms.map((x) => (x.id === l.id ? { ...x, due: hours() } : x)) });
    const t1 = trustOf(B, 'IND'); pass(2);
    ok(!!said(new RegExp(`We are late with an order for ${name}`)) && trustOf(B, 'IND') < t1, `late: trust ${t1.toFixed(1)} to ${trustOf(B, 'IND').toFixed(1)}`);
    pass(ARMS_TRADE.late.over + 1);
    ok(!dealsNow().arms.some((x) => x.id === l.id) && !!said(new RegExp(`Our arms order with ${name} is over`)), 'and in the end they walk away');
    // declined: nothing happens to us
    setDeals({ offers: [{ ...offer, id: 'Ox', expiresIn: 3 }] }); const g2 = D().opinionOf(B, 'IND');
    ok(K.answerOffer('Ox', false).ok && !dealsNow().arms.some((x) => x.seller === 'IND') && D().opinionOf(B, 'IND') === g2, 'an offer can be ignored at no cost');
  });

  run('arms: 22. called off, or recalled by our own sanctions, an order costs our name; a war just ends it; what was paid ahead comes back', () => {
    start(); near('EGY', 'IND', 60, 80);
    const price = fairPrice('IND', 'EGY', 'AIR-02');
    let o = placeOrder('IND', 'EGY', 'AIR-02', 18, price); const t0 = trustOf('EGY', 'IND'), g0 = D().opinionOf('EGY', 'IND');
    ok(callOffOrder(o.id).ok && !dealsNow().arms.length && trustOf('EGY', 'IND') < t0 && D().opinionOf('EGY', 'IND') < g0, `called off: trust ${t0.toFixed(1)} to ${trustOf('EGY', 'IND').toFixed(1)}`);
    ok(!callOffOrder(o.id).ok, 'once');
    o = placeOrder('IND', 'EGY', 'AIR-02', 18, 0); const m0 = cash(), e0 = aiMoney('EGY');
    callOffOrder(o.id); ok(Math.abs(m0 - cash() - 18 * price) < 1 && aiMoney('EGY') > e0, 'jets paid for ahead and never sent are paid back in full');
    o = placeOrder('IND', 'EGY', 'AIR-02', 18, price); useTradeState.setState((s) => ({ controls: { ...s.controls, [dirKey('IND', 'EGY')]: true } as never }));
    const t1 = trustOf('EGY', 'IND'); pass(1); ok(!dealsNow().arms.length && trustOf('EGY', 'IND') < t1, 'banning the sale after signing is a recall');
    useTradeState.setState({ controls: {} }); near('EGY', 'IND', 60, 80);
    o = placeOrder('IND', 'EGY', 'AIR-02', 18, price); useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pairKey('IND', 'EGY')]: freshWar('EGY', 'IND', hours()) } }));
    const t2 = trustOf('EGY', 'IND'); pass(1); ok(!dealsNow().arms.some((x) => x.id === o.id) && Math.abs(trustOf('EGY', 'IND') - t2) < 0.5, `a war ends it, and that is all (trust ${t2} to ${trustOf('EGY', 'IND')})`);
    useDiplomacyStore.setState({ wars: {} });
    // we do not pay
    near('FRA', 'IND', 75, 90); o = placeOrder('FRA', 'IND', 'AIR-02', 18, 9e7); addMade('FRA', 'AIR-02', 40); const t3 = trustOf('FRA', 'IND');
    pass(ARMS_TRADE.late.over + 4, () => rich('IND', 0));
    ok(!dealsNow().arms.some((x) => x.id === o.id) && madeOf('FRA', 'AIR-02') >= 18 && trustOf('FRA', 'IND') < t3 && !!said(/We cannot pay France/), 'an order nobody pays for goes home, and is remembered');
  });

  run('arms: 23. the others buy from each other: by need, money and friendship, one order at a time', () => {
    start();
    const nations = [...useWorldStore.getState().nations.keys()], none = nations.filter((n) => n !== 'IND' && !plantsOf(n).length);
    for (const n of none) useUnitStore.getState().ensureOrbat(n);
    const poor = none.filter((n) => useUnitStore.getState().units.some((u) => u.nation === n && u.type === 'FIGHTER')).slice(0, 12);
    for (const n of poor) { lose(n, 'FIGHTER', 99); rich(n, 5e10); }
    const asks = aiMarket(new Set()), orders = dealsNow().arms;
    ok(orders.length > 0 && orders.every((o) => o.seller !== o.buyer && o.price >= DESIGNS[o.design].cost && plantsOf(o.seller).length > 0), `${orders.length} orders signed, such as ${orders[0] && `${nm(orders[0].buyer)} buying ${pieces(orders[0].total, orders[0].design)} from ${nm(orders[0].seller)}`}`);
    ok(orders.every((o) => D().opinionOf(o.seller, o.buyer) >= ARMS_TRADE.floor[designTier(o.design)] - 10 && !ARMS_TRADE.kept.includes(o.design)), 'only from those who think enough of them, and only what is for sale');
    ok(new Set(orders.map((o) => o.buyer)).size === orders.length && asks.every((a) => !orders.some((o) => o.buyer === a.buyer)), 'one each');
    const n1 = orders.length; aiMarket(new Set()); ok(dealsNow().arms.filter((o) => orders.some((x) => x.buyer === o.buyer)).length === n1, 'and no second while the first runs');
    const o = orders.find((x) => AIRCRAFT[x.design])!; fill(o.seller, 5000); rich(o.seller, 1e12); rich(o.buyer, 5e10); addMade(o.seller, o.design, 40); const s0 = aiMoney(o.seller);
    pass(ORDER.ship + 1); ok(madeOf(o.buyer, o.design) >= 18 && aiMoney(o.seller) !== s0, `${nm(o.buyer)} has its jets, ${nm(o.seller)} its money`);
    // missiles
    const m = none.find((n) => openingRounds(n).CRUISE >= 40 && !dealsNow().arms.some((x) => x.buyer === n) && aiMoney(n) > 0);
    if (m) { useWarfare.setState((s) => ({ stocks: { ...s.stocks, [m]: Object.fromEntries([...MISSILE_IDS, 'interceptor'].map((k) => [k, 0])) as Record<MissileId | 'interceptor', number> } })); rich(m, 5e10); for (const n of new Set(plantsOf().map((s) => s.nation))) { near(n, m, 60); near(m, n, 60); } aiMarket(new Set()); ok(dealsNow().arms.some((x) => x.buyer === m), `${nm(m)}, out of missiles, orders ${(() => { const x = dealsNow().arms.find((y) => y.buyer === m); return x ? pieces(x.total, x.design) : 'none'; })()}`); }
    flushDeferred(); const kept = JSON.stringify(captureCampaign(localStorage)); ok(kept.includes(dealsNow().arms[0].id) && kept.includes('fair'), 'the orders are in the save');
  });

  run('arms: 24. a used unit is listed, finds a buyer, and goes for less than new; what we owe is not ours to recruit', () => {
    start(); const U = useUnitStore.getState;
    const u = U().units.find((x) => x.nation === 'IND' && x.type === 'FRIGATE' && isActive(x) && !x.order && x.strength > 0.6)!, code = u.model ?? PLAIN[u.type]!;
    ok(M.listUnit(u.id, true).ok && dealsNow().listed.includes(u.id), `${modelByCode.get(code)!.name} put on the list`);
    ok(!M.listUnit('nobody', true).ok && !M.listUnit(U().units.find((x) => x.nation === 'IND' && x.type === 'INFANTRY')!.id, true).ok, 'only what is ours, and never soldiers on foot');
    const old = { ...u, born: hours() - 20 * 52 * T, strength: 0.7 }; ok(M.fairAsk({ unit: old }) < M.fairAsk({ unit: { ...u, born: hours(), strength: 1 } }), 'an old, worn one is worth less');
    ok(M.fairAsk({ unit: { ...u, born: hours(), strength: 1 } }) <= 1.03 * ORDER.usedPrice * newPrice('IND', u.type, code), 'and none is worth its price new');
    const m0 = cash(); let to = ''; for (let i = 1; i <= 40 && !to; i++) { useSimStore.setState((s) => ({ gameHours: s.gameHours + T })); M.usedTurn(hours()); for (const f of K.offers()) if (f.deal.give.some((x) => x.kind === 'lot')) K.answerOffer(f.id, true); if (!U().units.some((x) => x.id === u.id && x.nation === 'IND')) to = Object.entries(useUsed.getState().books).find(([, l]) => l.some((x) => x.once?.nation === 'IND'))?.[0] ?? U().units.find((x) => x.once?.nation === 'IND')?.nation ?? '?'; }
    ok(to.length === 3 && cash() > m0, `it leaves our fleet for ${nm(to)}'s, and we are paid`); ok(!dealsNow().listed.includes(u.id), 'and comes off the list');
    addMade('IND', 'AIR-02', 18 - madeOf('IND', 'AIR-02')); ok(placeOrder('IND', 'EGY', 'AIR-02', 18, 9e7).ready === 0 && owedBy('IND', 'AIR-02') === 0, 'an order from us is made apart: what stands in our store stays ours'); setDeals({ arms: [...dealsNow().arms, { ...placeOrder('EGY', 'USA', 'AIR-02', 18, 9e7), id: 'Aowed', seller: 'IND' }] }); useNotificationStore.setState({ toasts: [] } as never); fill('IND');
    if (lineOf(hangar('IND').id).design !== 'AIR-02') setDesign(hangar('IND').id, 'AIR-02');
    tickPlants(); ok(!useNotificationStore.getState().toasts.some((t) => t.id === MADE_NOTICE + 'AIR-02') && madeOf('IND', 'AIR-02') >= 18, 'eighteen owed to somebody else ring no bell'); 
    ok(turnsToFill('IND', 'AIR-02', 18) > turnsToFill('IND', 'AIR-02', 0) && MODELS.filter((x) => !isRetired(x.code) && AIRCRAFT[x.code]).length === Object.keys(AIRCRAFT).length && UNIT_OF.AIRCRAFT.size === lotOf('AIR-02'), 'and the next order waits behind it'); void useDeals;
  });
}
