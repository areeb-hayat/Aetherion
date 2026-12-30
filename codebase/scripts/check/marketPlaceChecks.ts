/** One arms market and the goods market (docs/SPEC_DOMINATION.md 10.2, 12.6): who makes what, who wants what, licences, technology, new designs, price curves and standing orders. */
import { ARMS_TRADE, DESIGNS } from '@/config/armsDictionary';
import { TECHS } from '@/config/research';
import { STOCK_IDS, TURN_DAYS } from '@/config/stockpiles';
import { dirKey, pairKey } from '@/sim/diplomacy';
import { newWar } from '@/sim/war';
import { useAiTreasury } from '@/store/aiTreasury';
import { aiMarket, designTier, fairPrice, lotOf, needOf, saleWhyNot } from '@/store/armsOrders';
import { askForNew, inAHurry, keepSecret, keptSecret, NEW_NOTICE, weCanBuild, wishes } from '@/store/armsWishes';
import { moveTrust } from '@/store/bonds';
import * as K from '@/store/dealDesk';
import { dealsNow, setDeals } from '@/store/dealState';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { mayMake, tickPlants } from '@/store/plants';
import { trustOf } from '@/store/reputation';
import { knows, learn, madeKnown, worthStealing } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { deals, keepDeal, needing, priceCurve, sellersOf, buyATurn, tickStockpiles, useStockpiles } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import { licencesFor, pupilsOf } from '@/store/weaponSellers';

interface Kit { run(name: string, f: () => void): void; ok(c: boolean, what: string): void; freshCampaign(n: string): void }
const D = () => useDiplomacyStore.getState(), hours = () => useSimStore.getState().gameHours, T = TURN_DAYS * 24;

export function marketPlaceChecks({ run, ok, freshCampaign }: Kit): void {
  const fill = (n: string, units = 5000) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, units])) }, rev: s.rev + 1 }));
  const rich = (n: string, m = 5e11) => { if (n === 'IND') useSimStore.setState({ treasury: m }); else useAiTreasury.setState((s) => ({ money: { ...s.money, [n]: { ...s.money[n], m, at: hours() } as never } })); };
  const near = (them: string, us: string, regard: number, trust = 90) => { useDiplomacyStore.setState((s) => ({ deltas: { ...s.deltas, [dirKey(them, us)]: (s.deltas[dirKey(them, us)] ?? 0) + regard - s.opinionOf(them, us) }, rev: s.rev + 1 })); for (let i = 0; i < 6 && Math.abs(trustOf(them, us) - trust) > 1; i++) moveTrust(them, us, trust - trustOf(them, us)); };
  const start = () => { freshCampaign('IND'); useSimStore.setState({ gameHours: T + 1 }); tickStockpiles(T + 1); for (const n of ['IND', 'FRA', 'EGY', 'VNM']) { useUnitStore.getState().ensureOrbat(n); fill(n); rich(n); } };

  run('market place: 1. who wants what: every wish has a purse and somebody to fear, and what we offer is what they would sign', () => {
    start(); near('EGY', 'IND', 80); const list = wishes(), egy = list.find((w) => w.buyer === 'EGY')!;
    ok(list.length > 30 && list.every((w) => w.purse > 0 && (w.wants.length > 0 || w.ours.length > 0) && !w.wants.includes('INFANTRY')), `${list.length} countries look for something`);
    ok(!!egy && egy.close && egy.ours.length > 0 && egy.ours.every((d) => mayMake('IND', d) && fairPrice('IND', 'EGY', d) * lotOf(d) <= egy.purse), `Egypt would take ${egy?.ours.map((d) => DESIGNS[d].name).join(', ')}`);
    const d = K.namePrice({ partner: 'EGY', turns: 1, give: [{ kind: 'made', design: egy.ours[0], count: lotOf(egy.ours[0]), price: 0 }], get: [] }); ok(!!d && K.quoteDeal(d).ok, 'and names a price for the first of them');
    const n = dealsNow().arms.length; if (d) ok(K.sendDeal(d).ok && dealsNow().arms.length === n + 1 && dealsNow().arms.some((o) => o.seller === 'IND' && o.buyer === 'EGY'), 'sent, it is on order');
    const pak = list.find((w) => w.buyer === 'PAK'); ok(!pak || pak.threats.includes('IND'), 'Pakistan arms against us');
    const top = list.findIndex((w) => !w.close); ok(top < 0 || list.slice(top).every((w) => !w.close), 'whoever we can serve comes first');
  });

  run('market place: 2. a new design is known to the world: some ask for it; kept secret nobody does, it cannot be sold and is not stolen', () => {
    start(); for (const n of ['EGY', 'VNM', 'FRA', 'BRA', 'RUS']) near(n, 'IND', 85); const x = TECHS.find((t) => weCanBuild().some((d) => DESIGNS[d].tech === t.id) && wishes().some((w) => w.close && w.ours.some((d) => DESIGNS[d].tech === t.id)))!;
    ok(!!x, `one of our own to show: ${x?.name}`); setDeals({ shown: [] }); madeKnown.tell('IND', x); const mine = dealsNow().shown!.map((s) => s.design); ok(mine.length > 0 && mine.every((d) => DESIGNS[d].tech === x.id || !!d), `shown to the world: ${mine.map((d) => DESIGNS[d].name).join(', ')}`);
    ok(askForNew(hours()).length === 0, 'not in the same turn'); const asks = []; for (let i = 1; i <= 6; i++) asks.push(...askForNew(hours() + i * T)); ok(asks.length > 0 && asks.length <= ARMS_TRADE.fresh.most * mine.length && new Set(asks.map((a) => `${a.buyer}${a.design}`)).size === asks.length, `${asks.length} asked, each once`);
    askForNew(hours() + (ARMS_TRADE.fresh.turns + 1) * T); ok(!dealsNow().shown!.length, 'after a while it is old news');
    const d = mine[0]; keepSecret(d, true); ok(keptSecret(d) && /secret/.test(saleWhyNot('IND', 'EGY', d) ?? '') && !weCanBuild().includes(d) && wishes().every((w) => !w.ours.includes(d)), 'kept secret, it is on no list');
    ok(madeKnown.hidden('IND', DESIGNS[d].tech ?? x.id) && worthStealing('NGA', 'IND')?.id !== DESIGNS[d].tech, 'and agents do not find it'); keepSecret(d, false); ok(saleWhyNot('IND', 'EGY', d) === null && dealsNow().shown!.some((s) => s.design === d), 'told after all, it is new again');
    near('FRA', 'IND', 95); const theirs = TECHS.find((t) => !knows('IND', t.id) && Object.keys(DESIGNS).some((k) => DESIGNS[k].tech === t.id && mayMake('FRA', k) && !mayMake('IND', k) && !ARMS_TRADE.kept.includes(k)));
    if (theirs) { madeKnown.tell('FRA', theirs); ok(useNotificationStore.getState().log.some((e) => e.id.startsWith(NEW_NOTICE)), `what a friend finds out we hear of: ${theirs.name}`); }
  });

  run('market place: 3. prices follow the order books, and whoever is at war does not wait for the next round', () => {
    start(); const d = 'AIR-02', calm = fairPrice('FRA', 'EGY', d), o = { seller: 'FRA', buyer: 'EGY', design: d, left: 18, total: 18, price: 1, fair: 1, from: 0, due: 1e9 };
    ok(needOf(d).orders === 0 && needOf(d).add < 0, 'nobody waits: a little cheaper'); setDeals({ arms: Array.from({ length: needOf(d).makers * 3 }, (_, i) => ({ ...o, id: `X${i}` })) });
    ok(needOf(d).add > 0.2 && needOf(d).add <= ARMS_TRADE.need.most && fairPrice('FRA', 'EGY', d) > calm * 1.2, `many wait: ${Math.round((fairPrice('FRA', 'EGY', d) / calm - 1) * 100)}% dearer`); setDeals({ arms: [] });
    ok(!inAHurry().has('EGY'), 'at peace it waits'); useDiplomacyStore.setState({ wars: { [pairKey('EGY', 'LBY')]: newWar('EGY', 'LBY', 0) } }); ok(inAHurry().has('EGY') && !inAHurry().has('FRA'), 'at war it is in a hurry');
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.nation !== 'EGY' || !['FIGHTER', 'STRIKE'].includes(u.type)) })); near('EGY', 'FRA', 60); near('FRA', 'EGY', 60); aiMarket(new Set(), inAHurry()); ok(dealsNow().arms.every((a) => inAHurry().has(a.buyer)), `only they looked: ${dealsNow().arms.length} orders`);
  });

  run('market place: 4. the right to build and the knowledge itself are bought and sold in the same place', () => {
    start(); near('FRA', 'IND', 95, 95); const d = Object.keys(DESIGNS).find((k) => /^[A-Z]{3}-/.test(k) && !mayMake('IND', k) && mayMake('FRA', k) && licencesFor(k).some((r) => r.deal)); ok(!!d, `France would let us build the ${d && DESIGNS[d].name}`);
    if (d) { const r = licencesFor(d).find((x) => x.deal)!; ok(r.price > 0 && r.turns > 0 && designTier(d) <= 4, 'at a price, after some turns'); ok(K.sendDeal(r.deal!).ok && dealsNow().learning.some((l) => l.nation === 'IND' && l.what === d), 'signed, we tool up'); }
    near('EGY', 'IND', 90, 95); const t = TECHS.find((x) => knows('IND', x.id) && !knows('EGY', x.id) && x.needs.every((n) => knows('EGY', n)))!, p = pupilsOf(t.id).find((x) => x.id === 'EGY'); ok(!!p && p.price > 0, `Egypt would pay to learn ${t.name.toLowerCase()}`);
    if (p) { ok(K.sendDeal(p.deal).ok && dealsNow().learning.some((l) => l.nation === 'EGY' && l.what === t.id), 'and does'); }
    learn('EGY', t.id); ok(!pupilsOf(t.id).some((x) => x.id === 'EGY'), 'who knows it pays no more');
  });

  run('market place: 5. a good has a price curve, those who have it and those who need it; a standing order runs on by itself', () => {
    start(); const was = priceCurve('OIL').length; for (let i = 0; i < 3; i++) { const h = hours() + T; useSimStore.setState({ gameHours: h }); tickStockpiles(h); } ok(priceCurve('OIL').length === was + 3 && priceCurve('OIL').every((p) => p > 0), `${priceCurve('OIL').length} turns on the line`);
    const need = needing('OIL'); ok(need.length > 0 && need.every((n, i) => n.nation !== 'IND' && n.units >= 1 && (!i || need[i - 1].units >= n.units)), `${need[0]?.nation} needs the most`);
    const s = sellersOf('OIL').find((x) => x.ok && x.turn > 100)!; near(s.seller, 'IND', 60); const r = buyATurn('OIL', s.seller, 50, 2), r2 = buyATurn('OIL', s.seller, 50, 2); ok(r.ok && r2.ok, 'two small orders'); keepDeal(r.id!, true); { const x = K.renewStanding(r2.id!); ok(x.ok, `it could be renewed: ${x.reason}`); }
    for (let i = 0; i < 5; i++) { const h = hours() + T; useSimStore.setState({ gameHours: h }); rich('IND'); tickPlants(); tickStockpiles(h); K.dealsTurn(h); }
    ok(deals().some((x) => x.id === r.id && x.keep && x.turnsLeft >= 1) && !deals().some((x) => x.id === r2.id), `the one that goes on goes on, the other has ended: ${JSON.stringify(deals().filter((x) => x.id === r.id || x.id === r2.id).map((x) => [x.id, x.turnsLeft, x.keep, x.waited]))} ${useNotificationStore.getState().log.slice(0, 4).map((e) => `${e.headline}: ${e.detail}`).join(' / ')}`);
    near(s.seller, 'IND', -90, 0); for (let i = 0; i < 4; i++) { const h = hours() + T; useSimStore.setState({ gameHours: h }); rich('IND'); tickStockpiles(h); K.dealsTurn(h); } ok(!deals().some((x) => x.id === r.id), 'until they no longer will'); void D;
  });
}
