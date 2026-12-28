/** What the playtest of 2026-12-24 found (docs/reports/qa-pakistan/LOG.md), each kept from coming back. */
import { dirKey, pairKey } from '@/sim/diplomacy';
import { effectsOf, type Operation } from '@/sim/covert';
import { newWar } from '@/sim/war';
import { useEmblemStore } from '@/store/emblemStore';
import { nationMilitancy, usePoliticsStore } from '@/store/politicsStore';
import { useRegimeStore } from '@/store/regimeStore';
import { legitimacyOf, legitimacyParts } from '@/sim/regime';
import { useWorldStore } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { gloried, mourned, peaceFelt, useWarMood } from '@/store/warMood';
import { barStocks } from '@/store/barFacts';
import { termsText } from '@/store/statecraft';
import { actsOn } from '@/store/countryActs';
import { treatyVerdict } from '@/sim/dialogue';
import { diplomacyView } from '@/sim/dialogueEngine';
import { REGIME } from '@/config/regime';
import { angerCauses } from '@/sim/pops';
import { popFactsFor } from '@/sim/popsView';
import { PRIDE, prideOf } from '@/sim/moods';
import { civiliansKilled } from '@/store/warfare';
import { assaultPlan } from '@/store/assault';
import { frontierWith, seenBy } from '@/store/landWar';
import { controllerOf, gunsQuiet, mapEnemies, useUnitStore } from '@/store/unitStore';
import { provincesOf } from '@/store/worldStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { nextTurnMoney } from '@/store/nextTurn';
import { lineOf, plantsOf, usePlants } from '@/store/plants';
import { useSimStore } from '@/store/simStore';
import { householdsPay, marketView, nextGoodsMoney, useMarket } from '@/store/stockTrade';
import { REAL } from '@/config/realGoods';
import { SPEC_BY_CODE } from '@/config/unitSpecs';
import { amountOf, typedToUnits } from '@/lib/amount';
import { nationLedger } from '@/sim/nationLedger';
import { worksYield } from '@/sim/stockpiles';
import { useBuildingStore } from '@/store/buildings';
import { flowsNow, stockView, tickStockpiles, touchStockpiles, useStockpiles } from '@/store/stockpiles';
import { netOf } from '@/store/barFacts';
import { STOCK_IDS, type StockId } from '@/config/stockpiles';
import { order, undoLast } from '@/store/undo';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
const m = (n: number) => `${Math.round(n / 1e6)}m`;

export function qaChecks({ run, ok, freshCampaign, play }: Tools) {
  const D = () => useDiplomacyStore.getState(), cash = () => useSimStore.getState().treasury;

  run('qa: undo takes back what they think of us too, not only the money', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 2e10 });
    for (let i = 0; i < 2; i++) {
      const regard = D().opinionOf('SAU', 'PAK'), had = cash(), raw = D().deltas[dirKey('SAU', 'PAK')] ?? 0;
      order('Improve relations', () => D().act('improve', 'SAU'));
      const up = D().opinionOf('SAU', 'PAK');
      ok(up > regard && cash() < had, `it costs ${m(had - cash())} and warms them from ${regard.toFixed(1)} to ${up.toFixed(1)}`);
      undoLast();
      ok(Math.abs(cash() - had) < 1 && Math.abs(D().opinionOf('SAU', 'PAK') - regard) < 1e-6, `undone: ${m(cash() - had)} and ${D().opinionOf('SAU', 'PAK').toFixed(1)} (deltas ${raw} to ${D().deltas[dirKey('SAU', 'PAK')] ?? 0})`);
    }
  });

  run('qa: the header says what the next turn brings, and moves with a deal and a plant order at once', () => {
    freshCampaign('PAK');
    const before = nextTurnMoney().total;
    useMarket.setState((s) => ({ contracts: [...s.contracts, { id: 'qa', partner: 'CHN', give: { bag: { RARE: 1 } }, get: { money: 5e7 }, turnsLeft: 13, since: s.turn, arrives: 1 } as never] }));
    const deal = nextTurnMoney().total; ok(Math.abs(deal - before - 5e7) < 1, `a deal that pays 50m a turn shows at once (${m(deal - before)})`);
    const p = plantsOf('PAK').find((x) => lineOf(x.id).level > 0 && lineOf(x.id).keep === 0);
    ok(!!p, 'there is a plant at rest');
    if (p) { usePlants.setState((s) => ({ lines: { ...s.lines, [p.id]: { ...lineOf(p.id), keep: 999, order: undefined, study: undefined, toolUntil: undefined } } })); ok(nextTurnMoney().total < deal - 1e6, `a plant put to work shows at once (${m(nextTurnMoney().total - deal)})`); }
  });

  run('qa: the goods on the header look ahead too: a deal shows at once', () => {
    freshCampaign('PAK'); play(28 / 360); const signed = useMarket.getState().contracts;
    const change = (id: StockId) => { const r = stockView('PAK').find((x) => x.id === id)!; return r.made - r.used - r.sold; }, oil = change('OIL');
    useMarket.setState({ contracts: [] }); const none = change('OIL'); ok(none < oil - 1000, `no deal for oil any more: ${oil.toFixed(0)} a turn becomes ${none.toFixed(0)}`);
    useMarket.setState((s) => ({ contracts: [...s.contracts, { id: 'qa2', partner: 'SAU', give: { money: 1e6 }, get: { bag: { OIL: 40 } }, turnsLeft: 9, since: s.turn, arrives: 1 } as never] }));
    ok(Math.abs(change('OIL') - none - 40) < 1, `40 thousand barrels a turn by a deal: ${none.toFixed(0)} becomes ${change('OIL').toFixed(0)}`);
    useMarket.setState({ contracts: signed }); ok(Math.abs(change('OIL') - oil) < 1, 'and back');
  });

  run('qa: forty liars are not forty times one', () => {
    const op = (actor: string): Operation => ({ id: actor, actor, target: 'PAK', kind: 'DISINFORMATION', at: 0, until: 100, reach: 1, sight: 0 }) as unknown as Operation;
    const one = effectsOf([op('IND')], 1).get('PAK')!, many = effectsOf(Array.from({ length: 40 }, (_, i) => op(`N${i}`)), 1).get('PAK')!;
    ok(one.legitimacy > 0 && many.legitimacy > one.legitimacy && many.legitimacy <= one.legitimacy * 1.5 + 1e-9, `one country costs us ${one.legitimacy.toFixed(1)} points of support, forty ${many.legitimacy.toFixed(1)}`);
  });

  run('qa: beaten in the field, their country is ours to deal with: the war does not end by itself', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 5e10, gameHours: 24 * 400 });
    const pk = pairKey('PAK', 'AFG'), h = useSimStore.getState().gameHours, land = provincesOf('AFG').length;
    useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pk]: { ...newWar('PAK', 'AFG', h - 24 * 300), front: 100 } }, lastWarTick: h } as never));
    for (let i = 1; i <= 21; i++) { useSimStore.setState({ gameHours: h + i * 24 }); D().tickWars(h + i * 24); }
    ok(!!D().wars[pk], 'the war is still ours to end'); ok(provincesOf('AFG').length === land, 'no land has changed hands behind our back');
  });

  run('qa: a ceasefire stops the guns', () => {
    freshCampaign('PAK'); useSimStore.setState({ gameHours: 24 * 400 });
    const pk = pairKey('PAK', 'AFG'), h = useSimStore.getState().gameHours;
    useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pk]: newWar('PAK', 'AFG', h - 24 * 100) }, lastWarTick: h } as never));
    const mine = useUnitStore.getState().units.filter((u) => u.nation === 'PAK' && u.type === 'INFANTRY').map((u) => u.id), goal = frontierWith('AFG', 'PAK').find((p) => controllerOf(p) === 'AFG')!;
    ok(mapEnemies('PAK', 'AFG') && !gunsQuiet('PAK', 'AFG') && assaultPlan(mine, goal).ok, 'at war we may attack');
    ok(D().tableAgreed(pk, { items: [], binding: true, by: 'AFG' }, h), 'terms are agreed');
    ok(gunsQuiet('PAK', 'AFG') && !assaultPlan(mine, goal).ok, `now: "${assaultPlan(mine, goal).reason}"`);
  });

  run('qa: a bombing campaign angers our people, it does not end the country', () => {
    freshCampaign('CHN'); useEmblemStore.setState({ impulses: [] });
    for (let i = 0; i < 13; i++) civiliansKilled('CHN', 'TWN', 2000);
    const felt = useEmblemStore.getState().impulses.filter((i) => i.nation === 'CHN').reduce((n, i) => n + i.points, 0);
    ok(felt > 4 && felt < 8, `13 outcries add ${felt.toFixed(1)} points of unrest, not 26`);
  });

  run('qa: one treaty at a time with the same country', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 1e11 });
    const all = ['trade_agreement', 'defence_pact', 'alliance'], signed = all.filter((id) => D().act(id, 'TUR').ok);
    ok(signed.length === 1, `signed in one turn: ${signed.join(', ') || 'none'}; next: "${D().availability(all.find((x) => !signed.includes(x))!, 'TUR').reason ?? ''}"`);
  });

  run('qa: what the header promised is what the turn did', () => {
    freshCampaign('PAK');
    let said: number | null = null, had = 0, worst = 0, off = 0, weeks = 0, moved = 0; const list: string[] = [];
    play(0.5, (d) => {
      if (d % 7 !== 0) return;
      if (said !== null && d > 14) { const real = cash() - had, miss = Math.abs(real - said); weeks++; off += miss; moved += Math.abs(real); worst = Math.max(worst, miss); if (list.length < 30) list.push(`${m(said)}/${m(real)}`); }
      said = nextTurnMoney().total; had = cash();
    });
    ok(weeks > 15 && off / weeks < 6e7, `over ${weeks} turns the header was off by ${m(off / weeks)} a turn on average, ${m(worst)} at worst: ${list.join(' ')}`);
  });

  /* the mood engine (2026-12-24): slow to anger, one crisis at a time, a war that is won lifts the country */
  const meanUnrest = (id: string): number => { const P = usePoliticsStore.getState(); let n = 0, w = 0; for (const p of useWorldStore.getState().provinces.values()) if (p.nationId === id && !p.isSea && p.data.population > 0) { n += P.unrestOf(p) * p.data.population; w += p.data.population; } return n / Math.max(1, w); };
  run('qa goods: amounts are real: a well feeds many brigades, a store lasts for months, a country makes and uses what the real one does', () => {
    freshCampaign('PAK'); touchStockpiles();
    const kbd = (n: string) => stockView(n).find((r) => r.id === 'OIL')!;
    for (const [n, made, used] of [['SAU', 11400, 4050], ['USA', 19400, 20300], ['IRN', 4660, 1850], ['PAK', 90, 440]] as const) {
      const r = kbd(n);
      ok(Math.abs(r.mined / 7 / made - 1) < 0.05 && Math.abs(r.used / 7 / used - 1) < 0.1, `${n} makes ${Math.round(r.mined / 7)} thousand barrels a day and uses ${Math.round(r.used / 7)}`);
    }
    const tank = SPEC_BY_CODE.get('ARM-02')!.upkeep.oil;
    let best = 0; for (const p of provincesOf('PAK')) best = Math.max(best, worksYield(p, 'oil'));
    ok(tank >= 2 && tank <= 6 && best / tank > 30, `a tank brigade drinks ${amountOf('OIL', tank)} a turn; full works on our best field give ${amountOf('OIL', best)}: ${Math.round(best / tank)} brigades`);
    const r = kbd('PAK');
    ok(r.stock / r.used >= 6 && r.cap / r.used >= 20 && r.stock > 100 * tank, `the store holds ${Math.round(r.stock / r.used)} weeks of use, and there is room for ${Math.round(r.cap / r.used)}`);
    for (const [id, lo, hi] of [['OIL', 60, 95], ['POWER', 100, 220], ['FOOD', 200, 450], ['STEEL', 500, 1500]] as const) { const each = REAL[id].price / REAL[id].per; ok(each >= lo && each <= hi, `${id} costs $${each} for a real one`); }
    ok(amountOf('OIL', 2968) === '3.0M barrels' && amountOf('AMMO', 400) === '400 t' && typedToUnits('OIL', 35) === 35 && typedToUnits('STEEL', 250) === 2, 'amounts are written and typed in barrels and tonnes');
  });

  run('qa goods: imports are paid for in full, people and firms pay their part, and buying nothing is no gift', () => {
    freshCampaign('PAK'); touchStockpiles();
    const pays = householdsPay('PAK') * 52, rev = nationLedger('PAK')!.revenue.total;
    ok(pays > 0.05 * rev && pays < 0.5 * rev, `Pakistan's people and firms pay ${m(pays)} a year for what is brought in, against ${m(rev)} of income`);
    const at = (h: number) => { useSimStore.setState({ gameHours: h }); tickStockpiles(h); };
    let t0 = useSimStore.getState().treasury; at(169);
    const first = useSimStore.getState().treasury - t0;
    ok(Math.abs(first) < 0.5 * householdsPay('PAK'), `the first turn's trade is about even (${m(first)})`);
    // a new field: what it brings up shows in the bar at once, and nothing we did not sign is paid
    const net = () => netOf(stockView('PAK').find((r) => r.id === 'OIL')!), before = net(), paid = nextGoodsMoney().sum, oil = STOCK_IDS.indexOf('OIL'), pid = provincesOf('PAK').reduce((a, b) => (worksYield(b, 'oil') > worksYield(a, 'oil') ? b : a));
    useBuildingStore.setState({ sites: { [pid]: [{ code: 'RES-01', doneAt: 0, id: 'x', pid, nation: 'PAK' }] } as never }); touchStockpiles();
    ok(flowsNow().get('PAK')!.made[oil] > 700 && net() > before + 100 && Math.abs(nextGoodsMoney().sum - paid) < 1, `a new oil field shows in the bar: ${Math.round(before)} a turn before, ${Math.round(net())} with it`);
  });

  run('qa goods: the countries we do not play earn by what they sell, and none lives a year far beyond its means', () => {
    freshCampaign('PAK'); play(1);
    const net = useMarket.getState().tradeNet, big = ['RUS', 'SAU', 'IRQ', 'NOR', 'AUS', 'CAN'];
    ok(big.every((n) => net[n] > 0.05 * nationLedger(n)!.revenue.total), `the great sellers earn abroad: ${big.map((n) => `${n} ${Math.round(net[n] / 1e9)}B`).join(', ')}`);
    const books = [...useWorldStore.getState().nations.keys()].map((n) => ({ n, l: nationLedger(n) })).filter((x) => x.l && x.l.gdp > 2e11);
    const deep = books.filter((x) => x.n !== 'PAK' && (x.l!.balance + (net[x.n] ?? 0)) / x.l!.gdp < -0.13);
    ok(books.length > 40 && deep.length <= books.length * 0.05, `of ${books.length} larger economies ${deep.length} run a gap over 13% of output (${deep.map((x) => `${x.n} ${Math.round((x.l!.balance / x.l!.gdp) * 100)}%`).join(', ') || 'none'})`);
    const price = marketView('PAK').slice(0, 5).map((r) => (r.price ?? 0) / REAL[r.id].price);
    ok(price.every((p) => p > 0.6 && p < 1.7), `after a year prices stand at ${price.map((p) => p.toFixed(2)).join(', ')} of the opening ones`);
    const hungry = [...useWorldStore.getState().nations.keys()].filter((n) => stockView(n).some((r) => r.short && ['OIL', 'FOOD', 'POWER'].includes(r.id)));
    ok(hungry.length <= 20, `${hungry.length} countries are short of oil, power or food`);
  });

  run('qa mood: a war declared is not a revolution, and the anger comes slowly', () => {
    freshCampaign('PAK'); let first = 0, prev = 0, worst = 0, late = 0;
    play(0.35, (d) => {
      if (d === 28) { first = meanUnrest('PAK'); useDiplomacyStore.getState().act('declare_war', 'IRN'); }
      if (d % 7) return;
      const u = meanUnrest('PAK'); if (d > 35) worst = Math.max(worst, u - prev); prev = u; if (d === 84) late = u;
    });
    ok(worst < 8, `the worst turn adds ${worst.toFixed(1)} points of unrest`);
    ok(late - first < 20, `eight turns into a war of choice unrest went ${first.toFixed(0)} → ${late.toFixed(0)}`);
    ok(!Object.keys(usePoliticsStore.getState().breakaways).some((k) => useWorldStore.getState().provinces.get(+k)?.nationId === 'PAK'), 'and no province has risen');
  });
  run('qa mood: a country that is winning is glad, one that is losing is not', () => {
    const go = (win: boolean) => {
      freshCampaign('PAK'); const before = { u: 0, s: 0 }, h = () => useSimStore.getState().gameHours, sup = () => legitimacyOf(useRegimeStore.getState().factsFor('PAK', h()));
      play(0.32, (d) => {
        if (d === 28) { before.u = meanUnrest('PAK'); before.s = sup(); useDiplomacyStore.getState().act('declare_war', 'IRN'); }
        if (d >= 28) useUnitStore.setState((s) => (s.units.some((u) => u.nation === 'IRN') ? { units: s.units.filter((u) => u.nation !== 'IRN') } : s)); // only the victories told below count: nobody marches on an army that stands idle
        if (d > 42 && d % 7 === 0) { gloried(win ? 'PAK' : 'IRN', win ? 'IRN' : 'PAK', 11); mourned('PAK', win ? 900 : 4000); }
      });
      return { was: before, u: meanUnrest('PAK'), s: sup(), causes: angerCauses(popFactsFor('PAK', h()), nationMilitancy('PAK', h())), bar: nationMilitancy('PAK', h()), parts: legitimacyParts(useRegimeStore.getState().factsFor('PAK', h())) };
    };
    const won = go(true), lost = go(false);
    ok(won.u < won.was.u, `winning, unrest falls: ${won.was.u.toFixed(0)} → ${won.u.toFixed(0)}`);
    ok(lost.u > lost.was.u + 5, `losing, it climbs: ${lost.was.u.toFixed(0)} → ${lost.u.toFixed(0)}`);
    ok(won.s >= won.was.s - 3 && won.s > lost.s + 15, `support ${won.was.s.toFixed(0)}: ${won.s.toFixed(0)} when winning, ${lost.s.toFixed(0)} when losing`);
    ok(won.causes.some((c) => c.label === 'Pride in our victories' && c.points < 0) && won.parts.some((c) => c.label === 'Pride in our victories' && c.points > 0), 'both cards name the pride');
    ok(Math.abs(won.causes.reduce((n, c) => n + c.points, 0) - won.bar) < 4, 'and the causes add up to the figure in the bar');
    const high = prideOf('PAK'); useWarMood.setState({ pride: { PAK: 15 } });
    useWarMood.getState().fade(() => 0); const calm = prideOf('PAK'); useWarMood.setState({ pride: { PAK: 15 } }); useWarMood.getState().fade(() => 1e3); const worn = prideOf('PAK');
    ok(worn < calm && calm < 15, `joy fades, and faster in a long war (15 → ${calm.toFixed(1)}, worn out ${worn.toFixed(1)}; after the lost war it stood at ${high.toFixed(1)})`);
  });
  run('qa play (India): a full store says so, a won peace is no loss at home, terms are told in one breath, and a refusal says why', () => {
    freshCampaign('IND'); play(0.05);
    useStockpiles.setState((s) => ({ stock: { ...s.stock, IND: { ...s.stock.IND, STEEL: stockView('IND').find((r) => r.id === 'STEEL')!.cap } } }));
    const steel = barStocks('IND').flat().find((b) => b.id === 'STEEL')!, row = stockView('IND').find((r) => r.id === 'STEEL')!;
    ok(row.made <= row.used + row.sold || steel.change === 'full', `a full store promises nothing more: ${steel.change}`);
    useWarMood.setState({ pride: {} }); peaceFelt('IND', 'PAK');
    ok(prideOf('IND') * PRIDE.support >= REGIME.legitimacy.victoryBonus, `signing a victory gives ${(prideOf('IND') * PRIDE.support).toFixed(1)} points of support, the good news from the front gave ${REGIME.legitimacy.victoryBonus}`);
    const land = provincesOf('PAK').slice(0, 14), text = termsText(land.map((pid) => ({ kind: 'province' as const, from: 'PAK', pid })), () => 'IND');
    ok(/14 provinces/.test(text) && text.length < 220 && text.split('gives up').length === 2, text);
    const no = ['CHN', 'PAK', 'TUR'].map((n) => ({ n, v: treatyVerdict('IND', n, 'ALLIANCE', diplomacyView()) })).filter((x) => !x.v.accept);
    ok(no.length > 0 && no.every((x) => x.v.reason.length > 10), no.map((x) => `${x.n}: ${x.v.reason}`).join('; '));
    const asked = ['CHN', 'FRA', 'BRA', 'JPN'].flatMap((n) => actsOn(n).filter((a) => a.signs)); ok(asked.length > 0 && asked.every((a) => a.signs!.why.length > 5), `the card says beforehand who would sign: ${asked.length} treaties open`);
  });
  run('qa play (India): the enemy is seen on the very turn a war begins', () => {
    freshCampaign('IND'); play(0.05); seenBy('IND');
    useDiplomacyStore.getState().addCasusBelli('IND', 'PAK', 'testing'); useDiplomacyStore.getState().act('declare_war', 'PAK');
    const seen = seenBy('IND'), n = useUnitStore.getState().units.filter((u) => u.nation === 'PAK' && seen?.has(u.id)).length;
    ok(n > 5, `${n} of their units along the border are in sight before a day has passed`);
  });
  run('qa mood: a rescue loan is counted once, and a full granary means no hunger', () => {
    freshCampaign('PAK'); let a = 0; play(0.16, (d) => { if (d === 21) { a = meanUnrest('PAK'); useEconomyStore.getState().takeImfProgram(); } });
    const b = meanUnrest('PAK'); ok(b - a < 9, `the loan costs ${(b - a).toFixed(1)} points`);
    ok(popFactsFor('PAK', useSimStore.getState().gameHours).foodShock < 0.1, 'nobody goes hungry with food in store');
  });
}
