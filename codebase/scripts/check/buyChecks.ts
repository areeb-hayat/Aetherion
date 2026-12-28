/** Buying and selling by order (docs/SPEC_CLEAR_PLAY.md 5): nothing is bought unasked, the bar is what the turn does, and no country starts dry. */
import { STOCK_IDS, STOCKS, type StockId } from '@/config/stockpiles';
import { barStocks, netOf } from '@/store/barFacts';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { nextTurnMoney } from '@/store/nextTurn';
import { noticeChoices as choicesFor } from '@/features/notifications/noticeChoices';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { buy, buyATurn, canPost, cancelDeal, deals, listingsFor, post, posts, renewDeal, sellersOf, sellTo, stockOf, stockView, tickStockpiles, touchStockpiles, tradeReport, useStockpiles } from '@/store/stockpiles';
import { useMarket } from '@/store/stockTrade';
import { publish, useBuildingStore } from '@/store/buildings';
import { provincesOf } from '@/store/worldStore';
import { newWar as freshWar } from '@/sim/war';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };

export function buyChecks({ run, ok, freshCampaign }: Kit) {
  const week = () => { const h = (Math.floor(useSimStore.getState().gameHours / 168) + 1) * 168; useSimStore.setState({ gameHours: h }); tickStockpiles(h); };
  const row = (n: string, id: StockId) => stockView(n).find((r) => r.id === id)!;
  const rich = (v = 1e13) => useSimStore.setState({ treasury: v });
  const notes = () => useNotificationStore.getState().log;

  run('buy: 1. no country starts dry: what it lacks is bought already, by deals with real sellers that end on different turns', () => {
    const thin: string[] = [], bad: string[] = []; let gaps = 0, count = 0, most = 0;
    for (const n of ['PAK', 'JPN', 'DEU', 'USA', 'IND', 'CHN', 'NGA', 'SAU', 'EST', 'ISL', 'SGP', 'EGY', 'BRA', 'UKR', 'MLT', 'KOR', 'BGD', 'CHE']) {
      freshCampaign(n); rich();
      for (const r of stockView(n)) if (r.used > 1e-3 && r.mined < r.used * 0.98) { gaps++; if (r.mined + r.bought < r.used * 0.97) thin.push(`${n} ${r.id} ${Math.round((100 * (r.mined + r.bought)) / r.used)}%`); }
      const list = deals(); count += list.length; most = Math.max(most, list.length);
      for (const d of list) { const s = sellersOf(STOCK_IDS.find((id) => d.get.bag![id])!).find((x) => x.seller === d.partner); if ((s && !s.ok) || d.partner === n || !(d.give.money! > 0)) bad.push(`${n} ${d.partner}`); }
      if (list.length > 2 && new Set(list.map((d) => d.turnsLeft)).size < Math.min(4, list.length - 1)) bad.push(`${n}: all end together`);
      week(); if (stockView(n).some((r) => r.short)) bad.push(`${n} is short after a turn`);
    }
    console.log(`OPENING gaps ${gaps}, deals ${count}, the most ${most}, thin: ${thin.join(', ')}`);
    ok(!bad.length, `deals with sellers who can and will: ${bad.slice(0, 6).join('; ') || 'all'}`);
    ok(thin.length <= gaps * 0.05, `${gaps - thin.length} of ${gaps} shortages are covered (not: ${thin.slice(0, 8).join(', ')})`);
  });

  run('buy: 2. nothing is bought without an order, and the bar is what the turn does, for every good', () => {
    freshCampaign('PAK'); rich(); deals(); useMarket.setState({ contracts: [] });
    for (let i = 0; i < 3; i++) {
      const before = new Map(STOCK_IDS.map((id) => [id, stockOf('PAK', id)])), said = new Map(stockView('PAK').map((r) => [r.id, r]));
      week();
      ok(tradeReport().bought.length === 0 && stockView('PAK').every((r) => r.bought === 0), `turn ${i + 1}: nothing came that we did not sign for`);
      for (const id of STOCK_IDS) { const r = said.get(id)!, want = Math.max(0, Math.min(r.cap, before.get(id)! + netOf(r))); ok(Math.abs(stockOf('PAK', id) - want) <= Math.max(1, r.used * 0.02), `${STOCKS[id].label}: the bar said ${Math.round(netOf(r))}, the turn did ${Math.round(stockOf('PAK', id) - before.get(id)!)}`); }
    }
  });

  run('buy: 3. so much a turn: the bar goes to what the page said, the goods come and are paid', () => {
    freshCampaign('JPN'); rich(); deals(); useMarket.setState({ contracts: [] });
    const net = netOf(row('JPN', 'OIL')), s = sellersOf('OIL').filter((x) => x.ok).sort((a, b) => b.turn - a.turn)[0], n = Math.floor(Math.min(s.turn, -net));
    ok(net < 0 && n > 0 && !buyATurn('OIL', s.seller, s.turn * 1.5, 13).ok, `more than ${s.seller} can send is refused: ${buyATurn('OIL', s.seller, s.turn * 1.5, 13).reason}`);
    const m0 = nextTurnMoney().total, r = buyATurn('OIL', s.seller, n, 13);
    ok(r.ok && Math.abs(netOf(row('JPN', 'OIL')) - (net + n)) < 1 && Math.abs(m0 - nextTurnMoney().total - n * s.each) < 1, `from ${Math.round(net)} to ${Math.round(netOf(row('JPN', 'OIL')))} a turn, for ${Math.round(n * s.each)} dollars`);
    ok(barStocks('JPN').flat().find((x) => x.id === 'OIL')!.abroad, 'the bar marks a good that lives on what others send');
    week(); const got = tradeReport().bought.find((b) => b.from === s.seller)!; ok(!!got && Math.abs(got.units - n) < 1 && Math.abs(got.money - n * s.each) < 1, 'and that is what came and what it cost');
  });

  run('buy: 4. a country that is cool to us asks more, one that dislikes us does not sell, and says so', () => {
    freshCampaign('PAK'); rich(); deals(); const s = sellersOf('OIL').find((x) => x.ok && x.once > 1000)!, at = (v: number) => { useDiplomacyStore.setState((d) => ({ deltas: { ...d.deltas, [`${s.seller}>PAK`]: (d.deltas[`${s.seller}>PAK`] ?? 0) + v - d.opinionOf(s.seller, 'PAK') }, rev: d.rev + 1 })); return sellersOf('OIL').find((x) => x.seller === s.seller)!; };
    const warm = at(65), cool = at(-20), cold = at(-60);
    ok(warm.ok && cool.ok && cool.each > warm.each * 1.2 && cool.add === 0.25, `friends pay ${Math.round(warm.each)}, the disliked ${Math.round(cool.each)}`);
    ok(!cold.ok && /dislike/.test(cold.reason!) && !buyATurn('OIL', s.seller, 100, 4).ok && !listingsFor('PAK', 'OIL').find((l) => l.seller === s.seller)?.ok && !buy(`${s.seller}|OIL`, 100).ok, `and at the bottom: ${cold.reason}`);
  });

  run('buy: 5. no money: the seller waits three turns and sends nothing, goes on when we can pay, and leaves when we cannot', () => {
    freshCampaign('JPN'); rich(); deals(); useMarket.setState({ contracts: [] }); const s = sellersOf('OIL').filter((x) => x.ok).sort((a, b) => b.turn - a.turn)[0]; buyATurn('OIL', s.seller, s.turn / 2, 13); const left = deals()[0].turnsLeft;
    rich(-1e13); ok(row('JPN', 'OIL').bought === 0, 'the bar promises nothing we cannot pay'); week();
    ok(deals()[0].waited === 1 && deals()[0].turnsLeft === left && !tradeReport().bought.length, 'a turn without money: nothing comes, and the deal does not run on'); const n = notes().find((x) => x.id === 'deals-wait')!; ok(/waits for our money/.test(n.headline) && /2 more turns/.test(n.detail!) && choicesFor(n).some((c) => c.label === 'Get money'), `${n.headline}. ${n.detail}`);
    rich(); week(); ok(deals()[0].waited === 0 && deals()[0].turnsLeft === left - 1 && tradeReport().bought.length === 1, 'the money is there: it goes on by itself');
    rich(-1e13); for (let i = 0; i < 4; i++) { useSimStore.setState({ treasury: -1e13 }); week(); } ok(!deals().length && notes().some((x) => /^Deal with .* ended$/.test(x.headline) && /could not pay/.test(x.detail!)), 'after three turns of waiting it is over, and we are told why');
  });

  run('buy: 6. a deal that ends says so three turns before, with Renew; one that is cut off says why, with Find sellers', () => {
    freshCampaign('JPN'); rich(); deals(); useMarket.setState({ contracts: [] }); const l = sellersOf('OIL').filter((x) => x.ok && x.turn > 100), a = l[0], b = l[1], c = l[2]; buyATurn('OIL', a.seller, 50, 4); week();
    const n = notes().find((x) => /ends in 3 turns/.test(x.headline))!; ok(!!n && /barrels of oil a turn/.test(n.detail!) && choicesFor(n).map((x) => x.id).join().includes('renew,sellers'), `${n?.headline}: ${n?.detail}`); ok(renewDeal(deals()[0].id) === 4 && deals()[0].turnsLeft === 7, 'renewed for its term');
    buyATurn('OIL', b.seller, 50, 26); useDiplomacyStore.setState((s) => ({ sanctions: { ...s.sanctions, [`${b.seller}>JPN`]: ['EMBARGO'] }, rev: s.rev + 1 }));
    const e = notes().find((x) => x.id.startsWith('deal-over:'))!; ok(/embargoes us/.test(e.detail!) && choicesFor(e).some((x) => x.label === 'Find sellers') && deals().length === 1, `${e.headline}: ${e.detail}`);
    buyATurn('OIL', c.seller, 50, 26); useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [['JPN', c.seller].sort().join('|')]: freshWar(c.seller, 'JPN', 0) } })); ok(notes().some((x) => x.id.startsWith('deal-over:') && /at war/.test(x.detail!)), 'a war ends it too');
  });

  run('buy: 7. selling: once out of the store or so much a turn, buyers come forward, one or several, and it becomes a deal', () => {
    freshCampaign('SAU'); rich(); week(); const free = canPost('OIL', true), net = netOf(row('SAU', 'OIL')); ok(free > 0 && Math.abs(free - Math.floor(Math.max(0, net))) <= Math.max(2, free * 0.02), `what we make over what we use: ${free}`);
    ok(!post('OIL', free * 2, 0, 13).ok, 'no more than that a turn'); ok(post('OIL', free, -0.15, 13).ok, 'put up'); week(); const p = posts()[0]; ok(p.bids!.length > 1 && p.bids!.every((b) => b.units <= p.units), `${p.bids!.length} came forward`);
    const [x, y] = p.bids!; ok(sellTo(p.id, x.nation).ok, 'one is taken'); const rest = posts()[0]; if (rest?.bids?.some((b) => b.nation === y.nation && b.units >= 1)) ok(sellTo(p.id, y.nation).ok, 'and another');
    const d = deals().filter((q) => q.give.bag?.OIL); ok(d.length >= 1 && d[0].term === 13 && Math.abs(netOf(row('SAU', 'OIL')) - net + d.reduce((n, q) => n + q.give.bag!.OIL!, 0)) < Math.max(2, net * 0.02), 'they are deals now, and the bar has gone down by them');
    const m = useSimStore.getState().treasury; week(); ok(tradeReport().sold.length >= 1 && useSimStore.getState().treasury > m, 'and the money comes each turn'); cancelDeal(d[0].id);
    const o = post('OIL', 1000, 0); ok(o.ok, 'once, out of the store, is still there');
  });

  run('buy: 8. a full store says so once; its works rest, burn nothing for it, and start when some is used', () => {
    freshCampaign('IND'); rich(); week(); const pid = provincesOf('IND')[0]; useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), { id: `${pid}:IND-01#x`, code: 'IND-01', pid, nation: 'IND', since: -1e5, doneAt: -5e4, cost: 1e9, days: 100 }] } })); publish(useSimStore.getState().gameHours); touchStockpiles();
    const cap = row('IND', 'STEEL').cap, made = row('IND', 'STEEL').mined, burnt = row('IND', 'METAL').used; ok(made > 0, `India makes ${made} of steel`);
    useStockpiles.setState((s) => ({ stock: { ...s.stock, IND: { ...s.stock.IND, STEEL: cap } }, rev: s.rev + 1 })); const r = row('IND', 'STEEL');
    ok(r.cap === cap && r.rested > 0 && Math.abs(r.mined + r.rested - made) < 1e-6 && r.mined <= r.used + 1e-6 && row('IND', 'METAL').used < burnt, `full: ${r.rested.toFixed(1)} of it rests, and materials used fall from ${Math.round(burnt)} to ${Math.round(row('IND', 'METAL').used)}`);
    week(); week(); const list = notes().filter((x) => x.id.startsWith('full:') && /steel/i.test(x.headline)); ok(list.length === 1 && /rest/.test(list[0].detail!), `said once: ${list[0]?.headline}. ${list[0]?.detail}`);
    useStockpiles.setState((s) => ({ stock: { ...s.stock, IND: { ...s.stock.IND, STEEL: cap / 2 } }, rev: s.rev + 1 })); ok(row('IND', 'STEEL').rested === 0 && Math.abs(row('IND', 'STEEL').mined - made) < 1e-6, 'and with room again they work');
  });
}
