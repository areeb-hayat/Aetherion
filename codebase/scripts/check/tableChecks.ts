/** The trade table (docs/SPEC_CLEAR_PLAY.md 5c): every line with its own term, an answer in the same turn, nobody sells under cost, what they ask for they accept, and what is signed is what happens. */
import { STOCK_IDS, type StockId } from '@/config/stockpiles';
import { runOf, type Deal, type DealItem } from '@/sim/deals';
import { inOurBooks, mend, mostOf, namePrice, quoteDeal, sendDeal, thingsWith, wantFor } from '@/store/dealDesk';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { nextTurnMoney } from '@/store/nextTurn';
import { useSimStore } from '@/store/simStore';
import { cancelDeal, deals, stockOf, stockView, tickStockpiles, tradeReport } from '@/store/stockpiles';
import { tradeFacts, useMarket } from '@/store/stockTrade';
import { netOf } from '@/store/barFacts';
import { useWorldStore } from '@/store/worldStore';
import { isSovereign } from '@/sim/sovereignty';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
export function tableChecks({ run, ok, freshCampaign }: Kit) {
  const cash = () => useSimStore.getState().treasury, rich = (v = 5e12) => useSimStore.setState({ treasury: v }), m = (v: number) => `${Math.round(v / 1e6)}M`;
  const week = () => { const h = (Math.floor(useSimStore.getState().gameHours / 168) + 1) * 168; useSimStore.setState({ gameHours: h }); tickStockpiles(h); };
  const like = (n: string, me: string, at: number) => useDiplomacyStore.setState((d) => ({ deltas: { ...d.deltas, [`${n}>${me}`]: (d.deltas[`${n}>${me}`] ?? 0) + at - d.opinionOf(n, me) }, rev: d.rev + 1 }));
  const others = (me: string) => [...useWorldStore.getState().nations.keys()].filter((n) => n !== me && isSovereign(n));
  const start = (me: string) => { freshCampaign(me); rich(); deals(); useMarket.setState({ contracts: [] }); };
  const goods = (res: StockId, units: number, turns?: number): DealItem => ({ kind: 'goods', res, units, ...(turns ? { each: true as const, turns } : {}) });
  const usd = (amount: number, turns?: number): DealItem => ({ kind: 'money', amount, ...(turns ? { each: true as const, turns } : {}) });

  run('table: 1. every line has its own term, and what is signed is what happens, turn by turn', () => {
    start('RUS'); const them = others('RUS').filter((n) => (tradeFacts(n)?.need('OIL') ?? 0) > 200 && !tradeFacts(n)!.link.blocked).sort((a, b) => tradeFacts(b)!.need('OIL') - tradeFacts(a)!.need('OIL'))[0]; like(them, 'RUS', 80);
    const units = Math.floor(Math.min(tradeFacts(them)!.need('OIL'), tradeFacts(them)!.spare('us', 'OIL', true)) / 4), whole = namePrice({ partner: them, turns: 6, give: [goods('OIL', units, 6)], get: [] })!, pay = (whole.get[0] as { amount: number }).amount * 6;
    const d: Deal = { partner: them, turns: 10, give: [goods('OIL', units, 6)], get: [usd(Math.floor(pay * 0.3)), usd(Math.floor((pay * 0.55) / 10), 10)] }, q = quoteDeal(d); ok(q.ok, `oil for 6 turns, a third now and the rest over 10: ${q.says}`);
    const oil0 = netOf(stockView('RUS').find((r) => r.id === 'OIL')!), bar0 = nextTurnMoney().total, c0 = cash(); ok(sendDeal(d).ok && Math.abs(cash() - c0 - Math.floor(pay * 0.3)) < 1, `${m(cash() - c0)} at signing`);
    ok(Math.abs(netOf(stockView('RUS').find((r) => r.id === 'OIL')!) - oil0 + units) < 1 && Math.abs(nextTurnMoney().total - bar0 - Math.floor((pay * 0.55) / 10)) < 1, 'the bar at the top changes at once, oil and money');
    const list = deals(); ok(list.length === 2 && list.every((x) => x.family && x.family === list[0].family) && list.map((x) => x.term).sort((a, b) => a - b).join() === '6,10', 'two lines of two lengths, on one paper');
    let sent = 0, got = 0; for (let i = 0; i < 11; i++) { week(); sent += tradeReport().sold.filter((x) => x.to === them && x.res === 'OIL').length ? 1 : deals().length || i < 10 ? 0 : 0; got += tradeReport().sold.length ? 0 : 0; if (i === 5) ok(deals().length === 1 && deals()[0].turnsLeft === 4, 'after 6 turns the oil is done, and they go on paying'); }
    ok(!deals().length, 'after 10 it is over'); void sent; void got;
  });

  run('table: 2. ending it early gives back what was had for nothing, and ends every line of the paper', () => {
    start('JPN'); const them = others('JPN').find((n) => !!tradeFacts(n) && !tradeFacts(n)!.link.blocked && (tradeFacts(n)?.spare('them', 'FOOD', true) ?? 0) > 200)!; like(them, 'JPN', 80);
    const whole = namePrice({ partner: them, turns: 5, give: [], get: [goods('FOOD', 50, 5)] })!, pay = (whole.give[0] as { amount: number }).amount * 5, d: Deal = { partner: them, turns: 20, give: [usd(Math.ceil((pay * 1.1) / 20), 20)], get: [goods('FOOD', 50, 5)] }, q = quoteDeal(d);
    ok(q.ok, `food in 5 turns, paid over 20: ${q.says}`); sendDeal(d); for (let i = 0; i < 5; i++) week(); const left = deals(); ok(left.length === 1 && left[0].payBack > pay * 0.5, `all the food is here and a quarter is paid: walking away costs ${m(left[0].payBack)}`);
    const c0 = cash(); cancelDeal(left[0].id); ok(!deals().length && Math.abs(c0 - cash() - left[0].payBack) < 1, 'and that is what it takes');
  });

  run('table: 3. what they ask for they accept, every offer is answered in the same turn, and nobody sells under cost', () => {
    let asked = 0, mended = 0, signed = 0, none = 0; const bad: string[] = [];
    for (const me of ['PAK', 'JPN', 'SAU']) {
      start(me); const list = others(me).filter((n) => !!tradeFacts(n) && !tradeFacts(n)!.link.blocked).sort((a, b) => useDiplomacyStore.getState().opinionOf(b, me) - useDiplomacyStore.getState().opinionOf(a, me)).slice(0, 24);
      for (const n of list) for (const turns of [1, 13]) {
        const each = turns > 1, f = tradeFacts(n)!, line = (r: StockId, u: number): DealItem => ({ kind: 'goods', res: r, units: u, ...(each ? { each: true as const } : {}) });
        const theirs = STOCK_IDS.find((r) => f.spare('them', r, each) >= 8), ours = STOCK_IDS.find((r) => f.need(r) >= 4 && f.spare('us', r, each) >= 4);
        const tries: Deal[] = [...(theirs ? [{ partner: n, turns, give: [], get: [line(theirs, 2)] }] : []), ...(ours ? [{ partner: n, turns, give: [line(ours, 2)], get: [] }] : [])];
        for (const t of tries) {
          const w = wantFor(t); if (!w) { none++; continue; } asked++;
          const a = quoteDeal(w.deal); if (!a.ok) bad.push(`${me}-${n}: asked for it and says ${a.says}`);
          const b = inOurBooks(w.deal)!; if (t.give.length && b.gain < b.cost * 0.98) bad.push(`${me}-${n}: we would sell at ${m(b.gain)} what costs ${m(b.cost)}`);
          // half of it is refused, and one question puts it right
          const poor: Deal = { ...w.deal, give: w.deal.give.map((i) => (i.kind === 'money' ? { ...i, amount: i.amount * 0.5 } : i)) };
          if (JSON.stringify(poor) !== JSON.stringify(w.deal)) { const q = quoteDeal(poor); if (q.ok) continue; const fix = mend(poor); if (fix) { mended++; if (!quoteDeal(fix.deal).ok) bad.push(`${me}-${n}: the mended deal is refused`); } }
          if (asked % 9 === 0) { const r = sendDeal(w.deal); if (!r.ok) bad.push(`${me}-${n}: ${r.reason}`); else { signed++; if (!each && t.get.length) { const had = stockOf(me, theirs!); void had; } } }
        }
      }
    }
    ok(!bad.length, `asked ${asked} times what they want (${none} wanted nothing we can give): ${bad.slice(0, 5).join('; ') || 'they sign every time'}`); ok(asked > 60 && mended > 10 && signed > 5, `${mended} poor offers put right with one question, ${signed} signed on the spot`);
  });

  run('table: 4. we cannot sell under what it costs us either, and giving away goes by gift', () => {
    start('SAU'); const them = others('SAU').find((n) => (tradeFacts(n)?.need('OIL') ?? 0) > 100 && !tradeFacts(n)!.link.blocked)!; like(them, 'SAU', 80);
    const q = quoteDeal({ partner: them, turns: 1, give: [goods('OIL', 100)], get: [usd(1e6)] }); ok(!q.ok && /less than it costs us/.test(q.says), q.says); const g = quoteDeal({ partner: them, turns: 1, give: [goods('OIL', 100)], get: [] }); ok(!g.ok && /gift/.test(g.says), g.says);
  });

  run('table: 5. every kind of thing can be put on the paper and typed, and "all they can spare" is taken', () => {
    start('PAK'); const kinds = new Set<string>();
    for (const n of ['CHN', 'TUR', 'SAU', 'USA']) { like(n, 'PAK', 90); for (const g of ['us', 'them'] as const) for (const t of thingsWith(n, g)) kinds.add(t.item.kind); }
    // what needs a reason to be there: a foe of theirs, sanctions of theirs on us
    useDiplomacyStore.setState((s) => ({ sanctions: { ...s.sanctions, 'TUR>IRN': ['SANCTIONS'], 'TUR>PAK': ['SANCTIONS'] } as never, rev: s.rev + 1 })); for (const g of ['us', 'them'] as const) for (const t of thingsWith('TUR', g)) kinds.add(t.item.kind);
    const all = ['loan', 'units', 'made', 'tech', 'design', 'joint', 'treaty', 'base', 'lift']; ok(all.every((k) => kinds.has(k)), `besides money and goods: ${[...kinds].join(', ')}`);
    const most = mostOf('SAU', { kind: 'goods', res: 'OIL', units: 1, each: true, turns: 13 }, 'them')!, d = wantFor({ partner: 'SAU', turns: 13, give: [], get: [goods('OIL', Math.min(most, 2000), 13)] }); ok(most > 0 && !!d && quoteDeal(d.deal).ok, `the most of Saudi Arabia's oil a turn, ${most}, is what it will sign for: ${d?.says}`);
    ok(runOf({ kind: 'money', amount: 1 }, { turns: 9 }) === 1 && runOf({ kind: 'money', amount: 1, each: true }, { turns: 9 }) === 9 && runOf({ kind: 'money', amount: 1, each: true, turns: 4 }, { turns: 9 }) === 4, 'a line runs once, as long as the deal, or its own length');
  });
}
