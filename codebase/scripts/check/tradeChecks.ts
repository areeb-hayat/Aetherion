/** Trade as a weapon (slice S8; war spec 7, 20.3, 24.3): how cargo finds its way, what blockades, sanctions, bans, duties and closed borders do to trade, and what gets round them. */
import { CANALS, STRAITS } from '@/config/straits';
import { LANES, PRESSURE, RAIDS, SECTOR_ORDER, SECTORS, SMUGGLE, TRADE_CALIBRATION } from '@/config/tradeRules';
import { TRADE_MODEL } from '@/config/trade';
import { VERBS } from '@/config/diplomacyDictionary';
import { MARKET_RULES } from '@/config/stockMarket';
import { MANUFACTURES } from '@/config/trade';
import { lanesOf, type Sea } from '@/sim/lanes';
import { landmass, neighbours, seaCells, seaNeighbours } from '@/sim/graph';
import { publishBlockade } from '@/sim/damageChannel';
import { distanceKm } from '@/sim/movement';
import { portCell } from '@/sim/naval';
import { raidLoss } from '@/sim/raids';
import { blockadeDay, blockadeOrder } from '@/store/blockades';
import { caughtChance, leakShare, willing } from '@/sim/smuggle';
import { deliveredPrice, match, type Link } from '@/sim/stockMarket';
import { dependencyOn, flowShare, topGoods, TRADE_CATEGORIES, tradeOf } from '@/sim/trade';
import { tradeKeptOf } from '@/sim/tradeChannel';
import { tradeView } from '@/sim/tradeView';
import { statecraft } from '@/sim/statecraftChannel';
import { nationLedger } from '@/sim/nationLedger';
import { useDiplomacyStore, groundOf } from '@/store/diplomacyStore';
import { useEconomyStore, sanctionWeight } from '@/store/economyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { capitalProvinceOf } from '@/sim/territory';
import { domainOfType } from '@/sim/units';
import { routesHeld, useUnitStore, wayNow } from '@/store/unitStore';
import { useRefugeeStore } from '@/store/refugees';
import { ALL, GATES, coastOf, usualVoyage, ways } from '@/store/tradeLanes';
import { armsBanned, moneyBarred, resetTradeState, sanctionedSectors, sectorOfCategory, setTrade, T, useTradeState } from '@/store/tradeState';
import { doorsOf, hunterOf, leakNow, raidsNow, tradeBooks, tradeDay } from '@/store/tradeTurn';
import { aimSanctions, aimView, helped, letSmuggle, smuggleView, tradeVerbNote } from '@/store/tradeActs';
import { dependence, economyView, tradeRoutes } from '@/store/tradeViews';
import { caseOf } from '@/store/dealCase';
import { quoteDeal, sendDeal, thingsWith } from '@/store/dealDesk';
import { handlerOf } from '@/store/dealItems';
import { linkCheck, tradeFacts } from '@/store/stockTrade';
import { captureCampaign } from '@/lib/saveSlots';
import { flushDeferred } from '@/lib/deferredStorage';
import type { Deal, DealItem } from '@/sim/deals';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|casus belli|\bdays?\b|\bkm\b|\b[A-Z]{2,4}-\d\d\b|\bB:/;

export function tradeChecks({ run, ok, freshCampaign, play }: Kit) {
  const D = () => useDiplomacyStore.getState();
  const near = (a: number, b: number, by = 0.01) => Math.abs(a - b) <= by;
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  let turn = 0;
  /** One more turn of trade, with this much of each country's sea trade stopped and these straits held. */
  const pass = (cuts: Record<string, [number, string]> = {}, held: { cell: number; by: string; against: string; share: number }[] = []) => {
    turn++;
    const h = turn * 168 + 1;
    useSimStore.setState({ gameHours: h });
    publishBlockade(new Map(), new Map(Object.entries(cuts).map(([n, [share, by]]) => [n, { share, by }])), held);
    tradeDay(h);
  };
  const begin = (n: string) => { freshCampaign(n); turn = 0; publishBlockade(new Map()); useDiplomacyStore.setState((s) => ({ sanctions: {}, tariffs: {}, severed: {}, wars: {}, rev: s.rev + 1 })); pass(); };
  const strait = (name: RegExp) => STRAITS.find((s) => name.test(s.name))!.cell;
  const act = (id: string, them: string) => { const r = D().act(id, them); ok(r.ok, `${id} on ${them}${r.ok ? '' : `: ${r.reason}`}`); };
  const kept = (n: string) => tradeKeptOf(n);

  run('trade web: 1. ships find the shortest way through the straits and round a closed one', () => {
    // a made-up sea: a ring of ten stretches, with a gate at 2 and a canal from 5 to 7 across a gap in it
    const at = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], sea: Sea = { size: 10, next: (c) => [(c + 9) % 10, (c + 1) % 10], km: () => 10 };
    const toy = lanesOf(sea, [{ name: 'gate', cells: [2] }, { name: 'canal', cells: [5, 7] }], (n) => (n === 'A' ? [0] : [4]));
    const short = toy.voyage('A', 'B', () => false)!, long = toy.voyage('A', 'B', (g) => g === 0)!, none = toy.voyage('A', 'B', () => true)!;
    ok(at.length === 10 && short.length === 40 && short.gates.join() === '0', 'the short way is through the gate');
    ok(long.length === 40 && long.gates.join() === '1' && none.length === 60 && none.gates.length === 0, 'with the gate shut, the canal; with both shut, all the way round');
    ok(JSON.stringify(toy.voyage('B', 'A', () => false)) === JSON.stringify(short), 'the way back is as long as the way there');
    // a coast that changes hands: only that country's ways are found again, and they come out as if all had been
    let coastA = [0];
    const ports = (n: string) => (n === 'A' ? coastA : n === 'B' ? [4] : [8]), kept_ = lanesOf(sea, [{ name: 'gate', cells: [2] }], ports);
    for (const [a, b] of [['A', 'B'], ['A', 'C'], ['B', 'C']]) kept_.voyage(a, b, () => false);
    coastA = [6]; kept_.forget('A');
    const anew = lanesOf(sea, [{ name: 'gate', cells: [2] }], ports);
    ok([['A', 'B'], ['A', 'C'], ['B', 'C']].every(([a, b]) => JSON.stringify(kept_.voyage(a, b, () => false)) === JSON.stringify(anew.voyage(a, b, () => false))) && kept_.voyage('A', 'B', () => false)!.length === 20, 'when a coast changes hands its ways are found again, and only its own');
    begin('IND');
    const t0 = performance.now(), v = (a: string, b: string) => { const x = usualVoyage(a, b)!; return x.gates.map((g) => GATES[g].name).join(', '); };
    ok(/Malacca/.test(v('CHN', 'IND')), `China to India goes by ${v('CHN', 'IND')}`);
    ok(/Suez/.test(v('IND', 'ITA')) && /Mandeb/.test(v('IND', 'ITA')), `India to Italy goes by ${v('IND', 'ITA')}`);
    ok(/Hormuz/.test(v('KWT', 'IND')), `Kuwait to India goes by ${v('KWT', 'IND')}`);
    ok(/Panama/.test(v('VEN', 'PER')) || /Panama/.test(v('BRA', 'ECU')), `the Panama Canal is used: Venezuela to Peru by ${v('VEN', 'PER') || 'the open sea'}, Brazil to Ecuador by ${v('BRA', 'ECU') || 'the open sea'}`);
    console.log(`        fourteen gates and six countries looked up in ${(performance.now() - t0).toFixed(0)} ms`);
    const P = useWorldStore.getState().provinces;
    for (const c of CANALS) ok(P.get(c.through)?.nationId === c.owner && c.ends.every((e) => P.get(e)?.isSea && [...seaNeighbours(e)].length > 0), `${c.name} runs through ${P.get(c.through)?.name}`);
    let odd = 0;
    for (let c = 0; c < seaCells(); c++) for (const n of seaNeighbours(c)) if (![...seaNeighbours(n)].includes(c) || Math.round(distanceKm(c, n)) !== Math.round(distanceKm(n, c))) odd++;
    ok(odd === 0, 'every stretch of sea is as far there as back');
  });

  run('trade web: 2. a blockade cuts trade by its share, for us and for everyone else', () => {
    begin('JPN');
    ok(kept('JPN') === 1 && kept('AUS') === 1 && ways().calm('JPN'), 'in peace all of it moves');
    const whole = useEconomyStore.getState().ledger!.revenue.trade, aiWhole = nationLedger('AUS')!.revenue.trade;
    setTrade(() => ({ honest: { JPN: true, AUS: true } }));
    for (const share of [0.3, 0.6, 1]) {
      pass({ JPN: [share, 'CHN'] });
      ok(near(kept('JPN'), 1 - share), `${pct(share)} of its sea trade stopped leaves an island ${pct(kept('JPN'))} of its trade`);
      ok(near(useEconomyStore.getState().ledger!.revenue.trade / whole, 1 - share, 0.02), `and ${pct(useEconomyStore.getState().ledger!.revenue.trade / whole)} of what it earns by trade`);
    }
    pass({ AUS: [0.5, 'CHN'] });
    ok(near(nationLedger('AUS')!.revenue.trade / aiWhole, 0.5, 0.02), `a country the computer plays loses the same (${pct(nationLedger('AUS')!.revenue.trade / aiWhole)} left)`);
    pass();
    ok(kept('JPN') === 1 && near(useEconomyStore.getState().ledger!.revenue.trade / whole, 1, 0.02), 'and when the ships leave it all comes back');
    begin('DEU');
    setTrade(() => ({ honest: { DEU: true } }));
    pass({ DEU: [1, 'RUS'] });
    ok(kept('DEU') > 0.2 && kept('DEU') < 0.95, `a country with neighbours keeps what goes by land (${pct(kept('DEU'))})`);
    ok(kept('GBR') < 1 && kept('BRA') < 1 && kept('POL') === 1, `and those who trade with it by sea lose that much too (Britain keeps ${pct(kept('GBR'))}); Poland, by land, loses nothing`);
  });

  run('trade web: 3. a blockade cuts what the market brings by its share, however many sellers there are', () => {
    const free: Link = { blocked: null, distance: 0, bloc: false, sanctioned: false, arrives: 1 };
    const got = (arrives: number, sellers: number) => match([{ id: 'b', want: 100, ceiling: 0.5, money: Infinity, cover: 0 }], Array.from({ length: sellers }, (_, i) => ({ id: `s${i}`, units: 1000, markup: 0 as const })), 1, () => ({ ...free, arrives })).reduce((n, f) => n + f.units, 0);
    ok(near(got(1, 5), 100) && near(got(0.4, 5), 40) && near(got(0.4, 1), 40) && got(0, 5) === 0, 'a buyer behind a 60% blockade gets 40 of the 100 it wants, from one seller or from five');
    const sold = match(['b1', 'b2', 'b3'].map((id) => ({ id, want: 100, ceiling: 0.5, money: Infinity, cover: 0 })), [{ id: 's', units: 120, markup: 0 }], 1, () => ({ ...free, arrives: 0.5 })).reduce((n, f) => n + f.units, 0);
    ok(near(sold, 60), 'and a seller behind a 50% one sells half of what it has');
  });

  run('trade web: 4. a held strait sends ships round at a price, and where there is no way round it cuts', () => {
    begin('IND');
    const w0 = ways().way('IND', 'CHN');
    ok(w0.longer === 1 && w0.legal === 1, 'the way to China is open');
    pass({}, [{ cell: strait(/Malacca/), by: 'IDN', against: 'IND', share: 0.8 }]);
    const w = ways().way('IND', 'JPN');
    ok(w.longer > 1 && w.legal === 1 && w.why.some((x) => /Malacca/.test(x)) && w.why.some((x) => /go round/.test(x)), `India to Japan: ${w.why.join('. ')}`);
    ok(kept('IND') < 1 && kept('IND') > 0.8, `the longer way costs India a little of its trade (${pct(kept('IND'))} moves)`);
    ok(ways().way('CHN', 'BGD').longer === 1, 'ships of others still pass');
    pass({}, [{ cell: strait(/Malacca/), by: 'IDN', against: ALL, share: 0.8 }]);
    ok(ways().way('CHN', 'BGD').longer > 1, 'unless it is shut to everyone');
    pass({}, [{ cell: strait(/Hormuz/), by: 'USA', against: 'KWT', share: 0.7 }]);
    const g = ways().way('KWT', 'IND');
    ok(near(g.legal, 0.3) && g.longer === 1, `Kuwait has no way round Hormuz: ${g.why.join('. ')}`);
    pass({}, [{ cell: strait(/Malacca/), by: 'IDN', against: 'IND', share: LANES.avoid / 2 }]);
    const l = ways().way('IND', 'JPN');
    ok(l.longer === 1 && near(l.legal, 1 - LANES.avoid / 2), 'a strait barely held is worth the risk: ships pass and lose that share');
    const facts = tradeFacts('JPN')!;
    ok(facts.link.distance > 0 && facts.link.arrives < 1, 'the market sees the same way');
  });

  run('trade web: 5. a canal is shut to whoever its holder is against', () => {
    begin('IND');
    const open = ways().way('IND', 'ITA');
    useDiplomacyStore.setState((s) => ({ sanctions: { 'EGY>IND': ['EMBARGO'] }, rev: s.rev + 1 }));
    pass();
    const shut = ways().way('IND', 'ITA');
    ok(open.longer === 1 && shut.longer > 1.3 && shut.why.some((x) => /Suez Canal is shut/.test(x)), `India to Italy: ${shut.why.join('. ')}`);
    ok(ways().way('KOR', 'ITA').longer === 1, 'others still pass');
    // the longer way costs what distance costs, and no more than the most a detour may
    const cost = shut.longer ** -TRADE_MODEL.gravity.distanceDecay;
    ok(cost < 1 && 1 - LANES.detourMost > 0, `being ${shut.longer.toFixed(1)} times as far leaves ${pct(Math.max(cost, 1 - LANES.detourMost))} of that trade`);
  });

  run('trade web: 6. sanctions bite both sides, by the goods they are aimed at', () => {
    begin('DEU');
    setTrade(() => ({ honest: { POL: true, RUS: true } }));
    const share0 = dependencyOn('POL', 'DEU', tradeView()), all = aimView('POL', SECTOR_ORDER), food = aimView('POL', ['FOOD']);
    ok(near(SECTOR_ORDER.reduce((n, s) => n + SECTORS[s].weight, 0), 1), 'the sectors add up to the whole');
    ok(food.regard > all.regard && food.regard < 0, `food alone costs ${-food.regard} points of regard, everything ${-all.regard}`);
    ok(all.sectors.filter((s) => s.id !== 'MONEY').every((s) => s.them >= 0 && s.us >= 0) && all.sectors.some((s) => s.them > s.us), 'each sector says what both sides lose');
    const op0 = D().opinionOf('POL', 'DEU'), r = aimSanctions('POL', ['GOODS']);
    ok(r.ok, r.ok ? r.says : r.reason);
    const drop = op0 - D().opinionOf('POL', 'DEU');
    pass();
    ok(drop > 0 && drop < -all.regard / 3, `narrow sanctions are taken less badly than full ones (${drop.toFixed(1)} points against ${-all.regard})`);
    ok(sanctionedSectors('DEU', 'POL').join() === 'GOODS' && !moneyBarred('DEU', 'POL'), 'only machines are barred');
    const fuel = flowShare('POL', 'DEU', ['FUEL'], tradeView()), goods = flowShare('POL', 'DEU', ['MANUFACTURES'], tradeView());
    ok(dependencyOn('POL', 'DEU', tradeView()) < share0 && goods > 0 && fuel >= 0, `Poland leans on Germany less than before (${pct(share0)} to ${pct(dependencyOn('POL', 'DEU', tradeView()))})`);
    ok(kept('POL') < 1 && kept('DEU') < 1, `both lose trade: Poland keeps ${pct(kept('POL'))}, Germany ${pct(kept('DEU'))}`);
    ok(TRADE_CALIBRATION.pays * (1 - kept('POL')) > 1 - kept('DEU'), 'the smaller side loses the larger share');
    ok(!aimSanctions('POL', SECTOR_ORDER).ok, 'they cannot be changed every turn');
    for (let i = 0; i < VERBS.sanctions.turns; i++) pass();
    const narrow = kept('POL'), wide = aimSanctions('POL', SECTOR_ORDER);
    ok(wide.ok && !T().sectors['DEU>POL'], wide.ok ? 'later they can be widened to everything' : wide.reason);
    pass();
    ok(kept('POL') < narrow && moneyBarred('DEU', 'POL') && sanctionWeight('POL') > 0, `and bite harder (${pct(narrow)} to ${pct(kept('POL'))})`);
    for (let i = 0; i < VERBS.sanctions.turns; i++) pass();
    ok(aimSanctions('POL', []).ok && !(D().sanctions['DEU>POL'] ?? []).length, 'nothing picked lifts them');
    pass();
    ok(kept('POL') === 1, 'and trade comes back');
  });

  run('trade web: 7. a ban on arms and technology sales stops those and nothing else', () => {
    begin('USA');
    const before = kept('TUR');
    ok(!!statecraft().verbBlock('USA', 'TUR', 'lift_controls') && !statecraft().verbBlock('USA', 'TUR', 'export_controls'), 'there is nothing to lift yet');
    const says = D().availability('export_controls', 'TUR').note ?? '';
    act('export_controls', 'TUR'); pass();
    ok(armsBanned('USA', 'TUR') && /no arms/.test(says), says);
    ok(kept('TUR') >= before - 0.02, `ordinary trade goes on (Turkey keeps ${pct(kept('TUR'))})`);
    ok(D().tariffOn('TUR', 'USA') === PRESSURE.controlsAnswer && flowShare('TUR', 'USA', TRADE_CATEGORIES, tradeView()) >= TRADE_MODEL.tariff.retaliationFloor / 2, `they answer with a duty (${pct(D().tariffOn('TUR', 'USA'))})`);
    const c = caseOf('TUR');
    ok(typeof c !== 'string' && /no arms and no technology/.test(handlerOf({ kind: 'units', code: 'AIR-02', count: 1 }).block({ kind: 'units', code: 'AIR-02', count: 1 }, 'us', c) ?? ''), 'and no deal can hand them weapons');
    ok(!D().act('export_controls', 'TUR').ok, 'it cannot be done twice');
    useSimStore.setState({ gameHours: useSimStore.getState().gameHours + 60 * 168 }); turn += 60;
    act('lift_controls', 'TUR'); ok(!armsBanned('USA', 'TUR'), 'and it can be lifted');
  });

  run('trade web: 8. duties: nobody pays them under a trade agreement, and buyers go elsewhere for dear goods', () => {
    const link = (duty: number): Link => ({ blocked: null, distance: 0, bloc: false, sanctioned: false, arrives: 1, duty });
    const buy = (a: number, ceiling: number) => match([{ id: 'b', want: 10, ceiling, money: Infinity, cover: 0 }], [{ id: 'near', units: 10, markup: 0 }, { id: 'zfar', units: 10, markup: 0 }], 5, (_b, s) => link(s === 'near' ? a : 0));
    ok(buy(0, 0)[0].seller === 'near' && buy(0.1, 0.5)[0].seller === 'zfar', 'a 10% duty sends the buyer to another seller');
    const only = match([{ id: 'b', want: 10, ceiling: 0.5, money: Infinity, cover: 0 }], [{ id: 'near', units: 10, markup: 0 }], 5, () => link(0.1));
    ok(only[0].paid === 5 && only[0].units === 10, 'with nobody else to buy from it buys, and the duty goes to its own treasury');
    begin('FRA');
    D().setTariff('FRA', 'CHN', 0.2); D().setTariff('CHN', 'FRA', 0.15);
    ok(D().tariffOn('FRA', 'CHN') === 0.2, 'we put a duty on Chinese goods');
    useDiplomacyStore.setState((s) => ({ treaties: { ...s.treaties, 'CHN|FRA': ['TRADE'] }, rev: s.rev + 1 }));
    pass();
    ok(D().tariffOn('FRA', 'CHN') === 0 && D().tariffOn('CHN', 'FRA') === 0, 'a trade agreement drops both duties');
    D().setTariff('FRA', 'CHN', 0.2);
    ok(D().tariffOn('FRA', 'CHN') === 0 && /agreement/.test(statecraft().dutyBlock('FRA', 'CHN') ?? ''), statecraft().dutyBlock('FRA', 'CHN') ?? 'no reason');
    begin('JPN');
    const free = kept('JPN');
    D().setTariff('USA', 'JPN', 0.2); pass();
    ok(kept('JPN') < free, `a duty on our goods costs us trade (${pct(kept('JPN'))} moves)`);
    const usa = kept('USA');
    D().setTariff('USA', 'JPN', 0); D().setTariff('JPN', 'USA', 0.2); pass();
    ok(usa === 1 && kept('JPN') === 1 && kept('USA') < 1, 'one we levy costs them, and is paid for in what we no longer buy, not here');
  });

  run('trade web: 9. smugglers: more by willing neighbours, less by a strong guard, always some, never all', () => {
    ok(willing(60, -20, 0) > willing(0, 0, 0) && willing(0, 0, 60) < willing(0, 0, 0) && willing(-100, 100, 100) === 0, 'a friend helps more, a frightened country less');
    const one = [{ willing: 0.8, boats: false }];
    ok(leakShare([...one, ...one], 0.5) > leakShare(one, 0.5) && leakShare(one, 1) < leakShare(one, 0.2) && leakShare([], 0) === 0, 'more doors let more in, more guards less');
    const most = leakShare(Array.from({ length: 9 }, () => ({ willing: 1, boats: false })), 1);
    ok(most <= TRADE_CALIBRATION.leakMost && most > 0.1, `round a complete blockade never more than ${pct(most)}`);
    ok(caughtChance(1) === SMUGGLE.caught && caughtChance(0) === 0, 'and the more is stopped, the likelier they are caught');
    begin('IRN');
    setTrade(() => ({ honest: { IRN: true } }));
    pass({ IRN: [1, 'USA'] });
    const without = kept('IRN');
    ok(letSmuggle(true).ok, 'we let our traders try');
    pass({ IRN: [1, 'USA'] });
    const v = smuggleView('IRN');
    ok(v.needed && v.on && v.by === 'USA' && v.doors.length > 0 && v.share > 0, `${pct(v.share)} of it comes in by ${v.doors.map((d) => d.name).join(', ')}`);
    ok(kept('IRN') > without, `trade rises from ${pct(without)} to ${pct(kept('IRN'))}`);
    const l = tradeFacts('BRA')!.link;
    ok(l.arrives > 0 && l.arrives < 0.3 && near(l.smuggled ?? 0, SMUGGLE.price), `what comes by sea is ${pct(l.arrives)}, and costs ${pct(l.smuggled ?? 0)} more`);
    ok(deliveredPrice(10, l) > deliveredPrice(10, { ...l, smuggled: 0 }) * 1.4, 'the market charges for it');
    // now and then a route is found, and shuts
    const reg0 = D().opinionOf('USA', 'IRN');
    let found = 0;
    for (let i = 0; i < 60 && !found; i++) { pass({ IRN: [1, 'USA'] }); found = Object.keys(T().doors).filter((k) => k.startsWith('IRN>')).length; }
    const door = Object.keys(T().doors)[0]?.slice(4) ?? '';
    ok(found > 0 && !doorsOf('IRN', 'USA', useSimStore.getState().gameHours).some((d) => d.id === door), `a route is found in time, and ${door} shuts`);
    ok(D().opinionOf('USA', 'IRN') <= reg0 && useNotificationStore.getState().log.some((n) => /smugglers are caught/.test(n.headline)), 'the blockader thinks worse of us, and we are told');
    for (let i = 0; i <= SMUGGLE.shut; i++) pass();
    ok(!T().doors[`IRN>${door}`], 'and opens again');
  });

  run('trade web: 10. a neighbour can be pressed to stop the smugglers', () => {
    begin('USA');
    pass({ IRN: [0.8, 'USA'] });
    const h = useSimStore.getState().gameHours, doors = doorsOf('IRN', 'USA', h);
    ok(hunterOf('IRN')?.id === 'USA' && doors.length > 1, `goods for Iran slip through ${doors.map((d) => d.id).join(', ')}`);
    ok(!!statecraft().verbBlock('USA', 'NZL', 'press_smugglers'), statecraft().verbBlock('USA', 'NZL', 'press_smugglers') ?? '');
    const helpers = doors.filter((d) => helped('USA', d.id).includes('IRN')), a = helpers[0].id, b = helpers[1].id;
    useDiplomacyStore.setState((s) => ({ deltas: { ...s.deltas, [`${a}>USA`]: 30, [`${a}>IRN`]: -10, [`${b}>USA`]: -90, [`${b}>IRN`]: 80 }, rev: s.rev + 1 }));
    ok(/Iran/.test(tradeVerbNote('USA', a, 'press_smugglers') ?? ''), tradeVerbNote('USA', a, 'press_smugglers') ?? '');
    const share = () => leakShare(doorsOf('IRN', 'USA', h), 0.8), leak0 = share();
    act('press_smugglers', a);
    ok(!doorsOf('IRN', 'USA', h).some((d) => d.id === a), `${a} likes us more and stops`);
    act('press_smugglers', b);
    ok(doorsOf('IRN', 'USA', h).some((d) => d.id === b), `${b} likes Iran more and does not`);
    ok(share() < leak0 && leakNow('IRN', h) <= leak0 + 0.025, `less gets in (${pct(leak0)} to ${pct(share())})`);
    const log = useNotificationStore.getState().log.map((n) => n.headline).join(' ');
    ok(/stops the smugglers/.test(log) && /will not stop/.test(log), 'and we are told both answers');
  });

  run('trade web: 11. a closed border stops goods and refugees, and is a weak reason for war', () => {
    begin('IND');
    const land = ways().way('IND', 'BGD');
    ok(!!statecraft().verbBlock('IND', 'FRA', 'close_border'), 'only a neighbour has a border to close');
    const g0 = groundOf('NPL', 'IND').good;
    act('close_border', 'BGD'); act('close_border', 'NPL'); pass();
    const by = ways().way('IND', 'BGD'), hard = ways().way('IND', 'NPL');
    ok(land.mode === 'land' && land.legal === 1 && by.mode === 'sea' && near(by.legal, LANES.closed.bySea), `with Bangladesh what can goes by sea (${pct(by.legal)})`);
    ok(near(hard.legal, LANES.closed.none) || hard.legal === 0, `with Nepal hardly anything moves (${pct(hard.legal)})`);
    ok(kept('BGD') < 1, 'both feel it');
    ok(groundOf('NPL', 'IND').good >= g0 && statecraft().liveGround('NPL', 'IND') !== null, `Nepal has a reason: ${groundOf('NPL', 'IND').words}`);
    // refugees
    const camps = () => { const c = useRefugeeStore.getState().camps; return c['MMR>IND'] ?? 0; };
    setTrade((s) => ({ borders: { ...s.borders, 'IND>MMR': true } }));
    useDiplomacyStore.getState().aiAct('CHN', 'MMR', 'attack'); useSimStore.setState({ gameHours: 24 * 90 });
    useRefugeeStore.getState().tick(24 * 90);
    ok(camps() === 0, 'nobody fleeing Myanmar gets into India');
    useSimStore.setState({ gameHours: 24 * 200 });
    act('open_border', 'BGD'); ok(!T().borders['IND>BGD'], 'and it opens again');
  });

  run('trade web: 12. warships at sea hunt trade, and warships of ours keep them off', () => {
    const r = (n: number) => Array.from({ length: n }, () => ({ type: 'SUBMARINE', strength: 1 }));
    ok(raidLoss([], []) === 0 && raidLoss(r(4), []) > raidLoss(r(1), []) && raidLoss(r(400), []) < RAIDS.most, `four submarines take ${pct(raidLoss(r(4), []))} of sea trade, any number less than ${pct(RAIDS.most)}`);
    ok(raidLoss(r(4), Array.from({ length: 5 }, () => ({ type: 'DESTROYER', strength: 1 }))) === 0, 'five destroyers keep four submarines off');
    begin('JPN');
    useDiplomacyStore.getState().aiAct('CHN', 'JPN', 'attack');
    useUnitStore.getState().ensureOrbat('CHN'); useUnitStore.getState().ensureOrbat('JPN');
    const sea = usualVoyage('JPN', 'USA') && portCell(coastProvince('JPN')!)!;
    let sent = 0;
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.nation === 'CHN' && u.type === 'SUBMARINE' && sent < 6 ? (sent++, { ...u, location: sea as number, order: undefined, strength: 1 }) : u)), rev: s.rev + 1 }));
    ok(sent > 0, `${sent} Chinese submarines go to sea`);
    const raid = raidsNow().get('JPN');
    ok(!!raid && raid.by === 'CHN' && raid.share > 0, `Japan loses ${pct(raid?.share ?? 0)} of its sea trade to them`);
    setTrade(() => ({ honest: { JPN: true } })); pass();
    ok((T().picture.raid.JPN ?? 0) > 0 && kept('JPN') < 1 && useNotificationStore.getState().log.some((n) => /hunts our merchant ships/.test(n.headline)), 'the books feel it and we are told');
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.nation === 'JPN' && (u.type === 'DESTROYER' || u.type === 'FRIGATE') ? { ...u, location: sea as number, order: undefined, strength: 1 } : u)), rev: s.rev + 1 }));
    ok((raidsNow().get('JPN')?.share ?? 0) < raid!.share, `with our escorts at sea it is ${pct(raidsNow().get('JPN')?.share ?? 0)}`);
    function coastProvince(n: string): number | undefined { return [...useWorldStore.getState().provinces.values()].find((p) => p.nationId === n && !p.isSea && portCell(p.id) !== null)?.id; }
  });

  run('trade web: 13. who depends on whom, and what that is worth at the table', () => {
    begin('USA');
    const d = dependence('CAN');
    ok(d.weNeed.some((x) => x.partner === 'USA') && d.weNeed.every((x) => x.share >= PRESSURE.depends), d.weNeed.map((x) => x.says).join('. '));
    const ours = dependence('USA');
    ok(ours.theyNeed.some((x) => x.partner === 'CAN' || x.partner === 'MEX'), ours.theyNeed.slice(0, 3).map((x) => x.says).join('. '));
    const c = caseOf('CAN'), far = caseOf('MNG');
    ok(typeof c !== 'string' && typeof far !== 'string' && /depend on us/i.test(c.ask(1, 1, false).parts.find((x) => x.id === 'position')!.says), 'a country that depends on us asks less of us');
    useDiplomacyStore.setState((s) => ({ sanctions: { 'USA>CAN': ['EMBARGO'] }, rev: s.rev + 1 })); pass();
    ok(statecraft().liveGround('CAN', 'USA') === 'cutOff', `cutting it off gives it a reason for war: ${groundOf('CAN', 'USA').words}`);
    useDiplomacyStore.setState((s) => ({ sanctions: { 'USA>MNG': ['EMBARGO'] }, rev: s.rev + 1 }));
    ok(statecraft().liveGround('MNG', 'USA') !== 'cutOff', 'cutting off a country that buys little from us gives none');
  });

  run('trade web: 14. duties dropped and sanctions lifted can be put in a deal', () => {
    begin('FRA');
    const them = 'BRA', one = (give: DealItem[], get: DealItem[]): Deal => ({ partner: them, turns: 1, give, get });
    D().setTariff('FRA', them, 0.2);
    useDiplomacyStore.setState((s) => ({ sanctions: { [`FRA>${them}`]: ['SANCTIONS'] }, deltas: { ...s.deltas, [`${them}>FRA`]: 40 }, rev: s.rev + 1 }));
    pass();
    const list = thingsWith(them, 'us').map((t) => t.item.kind);
    ok(list.includes('duty') && list.includes('lift') && !thingsWith(them, 'them').some((t) => t.item.kind === 'duty'), 'what we do to them now can be offered, and only that');
    const c = caseOf(them) as Exclude<ReturnType<typeof caseOf>, string>;
    const duty = handlerOf({ kind: 'duty' }).worth({ kind: 'duty' }, 'us', c, 1, 0), lift = handlerOf({ kind: 'lift', what: 'sanctions' }).worth({ kind: 'lift', what: 'sanctions' }, 'us', c, 1, 0);
    ok(duty > 0 && lift > 0, `they value the duty at ${(duty / 1e6).toFixed(0)} million dollars and the sanctions at ${(lift / 1e6).toFixed(0)}`);
    const d = one([{ kind: 'duty' }, { kind: 'lift', what: 'sanctions' }], [{ kind: 'money', amount: Math.floor(((duty + lift) * 0.3) / 1e6) * 1e6 }]), q = quoteDeal(d);
    ok(q.ok, q.says);
    const r = sendDeal(d);
    ok(r.ok, r.ok ? 'signed' : r.reason ?? 'no');
    {
      ok(!r.waits && D().tariffOn('FRA', them) === 0 && !(D().sanctions[`FRA>${them}`] ?? []).length, 'the duty and the sanctions are gone');
      D().setTariff('FRA', them, 0.1);
      ok(D().tariffOn('FRA', them) === 0 && /promised/.test(statecraft().dutyBlock('FRA', them) ?? ''), statecraft().dutyBlock('FRA', them) ?? 'no reason');
    }
  });

  run('trade web: 15. a country with no coast ships through a neighbour, and waits on its goodwill', () => {
    begin('ETH');
    ok(coastOf('ETH').length === 0 && !!ways().outlet('ETH'), `Ethiopia ships through ${ways().outlet('ETH')}`);
    const stuck = [...useWorldStore.getState().nations.keys()].filter((n) => ways().outlet(n) === null);
    ok(stuck.length === 0, `in peace no country anywhere is cut off from the sea (${stuck.join(', ') || 'none'})`);
    const port = ways().outlet('ETH')!;
    ok(ways().way('ETH', 'ITA').legal === 1, 'and in peace all of it moves');
    pass({ [port]: [1, 'USA'] });
    ok(ways().outlet('ETH') !== port && ways().open('ETH') === 1, `with that coast blockaded it turns to ${ways().outlet('ETH')}`);
    const all = Object.fromEntries([...useWorldStore.getState().nations.keys()].filter((n) => n !== 'ETH').map((n) => [`${n}>ETH`, true as const]));
    setTrade(() => ({ borders: all })); pass();
    ok(ways().outlet('ETH') === null && kept('ETH') < 0.5, `with every border shut it is cut off (${pct(kept('ETH'))} moves)`);
  });

  run('trade web: 16. markets sell what is asked for: the demand of a country is a share of its output', () => {
    // the buildings' own rule (a second market in a province adds nothing) is held by the development checks; here, that nothing sells past demand
    begin('DEU');
    const view = tradeView();
    for (const n of ['DEU', 'IND', 'CHN']) {
      const t = tradeOf(n, view), gdp = nationLedger(n)!.gdp, bought = tradeOf(n, view).partners.length;
      ok(t.imports < gdp * (MANUFACTURES.demandShare + 0.25) && bought > 0, `${n} buys ${pct(t.imports / gdp)} of its output abroad, no more than it can use`);
    }
  });

  run('trade web: 17. saved, reloaded and played again, it is the same', () => {
    const story = () => {
      begin('GBR');
      aimSanctions('RUS', ['ENERGY', 'MONEY']); act('export_controls', 'CHN');
      pass({ RUS: [0.4, 'GBR'] }, [{ cell: strait(/Danish/), by: 'GBR', against: 'RUS', share: 0.4 }]);
      for (let i = 0; i < 10; i++) pass({ RUS: [0.4, 'GBR'] });
      const t = T();
      return JSON.stringify([t.sectors, t.controls, t.doors, t.picture, t.sign, Math.round(useEconomyStore.getState().ledger!.revenue.trade)]);
    };
    const a = story(), b = story();
    ok(a === b, 'the same moves give the same trade');
    flushDeferred();
    const saved = JSON.stringify(captureCampaign(localStorage));
    ok(/aetherion-trade/.test(saved), 'it is in the save');
    const before = JSON.stringify(T().picture), k = kept('RUS');
    const keep = { ...T() };
    resetTradeState(); ok(kept('RUS') === 1 && !Object.keys(T().sectors).length, 'a new campaign starts clean');
    useTradeState.setState(keep);
    ok(JSON.stringify(T().picture) === before && kept('RUS') === k, 'and a loaded one tells the books at once');
    const m = JSON.stringify(ways().way('GBR', 'RUS'));
    tradeRoutes('GBR'); economyView('RUS'); dependence('GBR'); smuggleView('RUS'); tradeBooks();
    ok(JSON.stringify(ways().way('GBR', 'RUS')) === m && JSON.stringify(T().picture) === before, 'looking at the screens changes nothing');
  });

  run('trade web: 20. a ship that is stopped says what it carried and whose goods they were', () => {
    begin('IND');
    const view = tradeView(), best = topGoods('CHN', 'PAK', view);
    ok(!!best && TRADE_CATEGORIES.includes(best), `China sends Pakistan mostly ${SECTORS[sectorOfCategory(best!)].label.toLowerCase()}`);
    ok(topGoods('CHN', 'XXX', view) === null, 'and a country outside the model sends nothing');
    useDiplomacyStore.getState().aiAct('IND', 'PAK', 'attack');
    useUnitStore.getState().ensureOrbat('IND');
    const port = [...useWorldStore.getState().provinces.values()].find((p) => p.nationId === 'PAK' && !p.isSea && portCell(p.id) !== null)!, cell = portCell(port.id)!;
    const ids = [1, 2, 3].map((i) => `IND:DESTROYER:cargo${i}`), base = useUnitStore.getState().units[0];
    useUnitStore.setState((s) => ({ units: [...s.units.filter((u) => u.nation !== 'PAK'), ...ids.map((id) => ({ ...base, id, nation: 'IND', type: 'DESTROYER' as const, model: undefined, zone: undefined, location: cell, strength: 1, order: undefined, supply: undefined, skills: undefined, carrier: undefined }))], rev: s.rev + 1 }));
    const said = blockadeOrder(ids, [cell], 'PAK');
    ok(said.ok, said.ok ? said.says : said.reason);
    let told: string[] = [];
    for (let t = 1; t <= 120 && !told.length; t++) { useSimStore.setState({ gameHours: 170 + t * 168 }); blockadeDay(170 + t * 168); told = useNotificationStore.getState().log.filter((n) => /a ship of/.test(n.headline)).map((n) => `${n.headline}: ${n.detail}`); }
    ok(told.length > 0 && told.every((x) => / sold by .+ to Pakistan/.test(x) && !WORDS.test(x)), told[0] ?? 'no ship was stopped');
  });

  run('trade web: 18. two years of a living world: trade moves, and nothing runs away', () => {
    freshCampaign('BRA');
    let least = 1, worst = '';
    play(1, (day) => { if (day % 60 === 0) for (const [n, v] of Object.entries(T().picture.kept)) if (v < least) { least = v; worst = n; } });
    ok(T().turn >= 50, `the turn of trade ran (${T().turn})`);
    ok(Object.values(T().picture.kept).every((v) => v >= 0 && v <= 1), `every share is a share; the least was ${pct(least)} (${worst || 'nobody'})`);
    ok(Object.keys(T().told).length < 40 && Object.keys(T().doors).length < 60, 'and its records stay small');
  });

  run('trade web: 19. everything it says is in plain words', () => {
    begin('IRN');
    useDiplomacyStore.setState((s) => ({ sanctions: { 'USA>IRN': ['SANCTIONS', 'EMBARGO'], 'IRN>SAU': ['SANCTIONS'] }, tariffs: { 'IRN>IND': 0.1 }, rev: s.rev + 1 }));
    setTrade(() => ({ sectors: { 'IRN>SAU': ['ENERGY', 'FOOD'] }, borders: { 'IRN>AFG': true } }));
    pass({ IRN: [0.5, 'USA'] }, [{ cell: strait(/Hormuz/), by: 'USA', against: 'IRN', share: 0.6 }, { cell: strait(/Malacca/), by: 'USA', against: ALL, share: 0.6 }]);
    for (let i = 0; i < 40; i++) pass({ IRN: [0.5, 'USA'] });
    const out: string[] = [];
    for (const r of tradeRoutes('IRN')) out.push(...r.why);
    out.push(...economyView('IRN').drivers);
    for (const n of ['IND', 'CHN', 'AFG', 'ITA', 'KAZ']) out.push(...ways().way('IRN', n).why);
    const d = dependence('IRN'); out.push(...d.weNeed.map((x) => x.says), ...d.theyNeed.map((x) => x.says));
    const s = smuggleView('IRN'); out.push(s.risk, ...s.doors.map((x) => x.name));
    for (const n of ['TUR', 'PAK', 'AFG', 'SAU']) for (const v of ['sanctions', 'embargo', 'export_controls', 'lift_controls', 'close_border', 'open_border', 'press_smugglers']) { const a = D().availability(v, n); out.push(a.note ?? '', a.reason ?? ''); }
    out.push(aimView('SAU', ['METALS']).says, aimView('TUR', SECTOR_ORDER).says, aimView('SAU', []).says, aimView('SAU', ['ENERGY', 'FOOD']).block ?? '');
    out.push(...SECTOR_ORDER.map((x) => SECTORS[x].label), sectorOfCategory('FUEL') ? '' : 'none');
    for (const n of useNotificationStore.getState().log) if (n.category === 'ECONOMIC' || n.category === 'DIPLOMATIC') out.push(n.headline, n.detail ?? '');
    const bad = out.filter((x) => WORDS.test(x));
    ok(out.filter(Boolean).length > 40 && bad.length === 0, bad.length ? `not plain: ${bad.slice(0, 5).join(' / ')}` : `${out.filter(Boolean).length} lines read as plain words, like "${out.filter(Boolean)[0]}"`);
  });

  // The market keeps what it knows of each pair and does again only those something changed for: it must never differ from a table built afresh.
  run('trade: the kept table of who trades with whom is the one built afresh', () => {
    begin('IND');
    const who = [...useWorldStore.getState().nations.keys()], pairs = who.flatMap((a) => who.filter((b) => b !== a).map((b) => [a, b] as const));
    const same = (when: string) => { const was = linkCheck(pairs, false), now = linkCheck(pairs, true), n = was.filter((x, i) => x !== now[i]); ok(was.length > 10000 && n.length === 0, `${when}: ${was.length} pairs alike${n.length ? `, but ${n.length} are not, like ${n[0]}` : ''}`); return was; };
    const calm = same('nothing between anyone');
    useDiplomacyStore.setState((s) => ({ sanctions: { ...s.sanctions, 'IND>PAK': ['EMBARGO'], 'USA>IRN': ['SANCTIONS'] }, tariffs: { ...s.tariffs, 'CHN>IND': 0.2 }, rev: s.rev + 1 }));
    const hard = same('an embargo, sanctions and a duty');
    ok(hard.filter((x, i) => x !== calm[i]).length >= 5, 'and those pairs did change');
    setTrade((s) => ({ sectors: { ...s.sectors, 'USA>IRN': ['ENERGY'] } }));
    same('the sanctions aimed at fuel only');
    useDiplomacyStore.setState((s) => ({ sanctions: {}, tariffs: {}, severed: { 'EGY|ISR': true }, rev: s.rev + 1 }));
    same('all lifted, and ties cut elsewhere');
    freshCampaign('CHN');
    let looks = 0, moved = 0, last = '';
    play(2, (d) => { if (d % 45) return; const now = same(`day ${d}`).join(); if (last && now !== last) moved++; last = now; looks++; });
    ok(looks === 16 && moved > 0, `two years of the world's own quarrels: ${looks} looks, ${moved} of them after a change`);
  });

  // An army remembers where no road leads, so it does not search every day of a big war: what it remembers must still be so.
  /** Can one walk from a to b without leaving the country? */
  const joined = (a: number, b: number, n: string): boolean => { const own = new Set(provincesOf(n)), seen = new Set([a]), todo = [a]; while (todo.length) { const p = todo.pop()!; if (p === b) return true; for (const q of neighbours(p)) if (own.has(q) && !seen.has(q)) { seen.add(q); todo.push(q); } } return false; };
  run('roads: a way remembered as shut is shut', () => {
    freshCampaign('IND');
    D().aiAct('RUS', 'EST', 'declare_war', 'testing the alliance');
    let held = 0, wrong = 0, days = 0, what = '';
    // countries in two parts with a neutral between them send a brigade across every few days: what the search finds shut is remembered
    const parted = ['AZE', 'AGO', 'OMN', 'RUS'].flatMap((n) => { const own = provincesOf(n), cap = capitalProvinceOf(n), away = cap === null ? undefined : own.find((p) => landmass(p) === landmass(cap) && !joined(cap, p, n)); useUnitStore.getState().ensureOrbat(n); return away === undefined ? [] : [{ n, away }]; });
    ok(parted.length >= 2, `${parted.map((x) => x.n).join(', ')} are countries in two parts`);
    play(1, (d) => {
      if (d % 3 !== 1) return;
      for (const { n, away } of parted) { const u = useUnitStore.getState().units.find((x) => x.nation === n && domainOfType(x.type) === 'land' && !x.order && !x.posture); if (u) useUnitStore.getState().order(u.id, away); }
      const l = routesHeld(); if (l.length) days++;
      for (const { nation, region } of l.slice(0, 12)) {
        const inside = [...region], from = inside[d % inside.length], edge = inside.flatMap((p) => [...neighbours(p)]).filter((p) => !region.has(p)).slice(0, 4);
        for (const to of edge) { held++; if (wayNow(nation, 'INFANTRY', from, to)) { wrong++; what ||= `${nation} from ${from} to ${to} on day ${d}`; } }
      }
    });
    ok(held > 100 && days >= 10 && wrong === 0, `${held} shut ways on ${days} days of a war between alliances, all of them shut${wrong ? ` but ${wrong}, like ${what}` : ''}`);
  });
}
