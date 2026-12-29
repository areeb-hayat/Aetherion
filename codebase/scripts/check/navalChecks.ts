/** Slice S6: the war at sea (rules and engine). Blockade of a port, a strait and a coast by the share stopped; neutral ships; phases of a sea battle; convoys, landings and drops. Registered from run.ts. */
import { BLOCKADE, SEA_WAR, SEA_CALIBRATION, WAR_SCORE, WEATHER } from '@/config/combatDictionary';
import { STRAITS } from '@/config/straits';
import { AIRLIFT_KM } from '@/config/models';
import { blockadeSelfCheck, cutBySea, forceNeeded, freeWater, holdOf, neutralRun, stationForce } from '@/sim/blockade';
import { breaksOff, convoyLoss, firstSight, isFound, seaFightSelfCheck, sonarOdds } from '@/sim/seaFight';
import { blockadeCut } from '@/sim/damageChannel';
import { seaNeighbours } from '@/sim/graph';
import { badWeather } from '@/sim/weather';
import { legHoursAtSea, portCell, seaRoute, isSea } from '@/sim/naval';
import { distanceKm } from '@/sim/movement';
import { domainOfType, type Unit } from '@/sim/units';
import type { UnitType } from '@/config/units';
import { blockadeOrder, blockadesNow, endBlockade, EVERYONE, openOcean, portsOf, previewBlockade, republishBlockade, straitsNow, tradeCut, useBlockades } from '@/store/blockades';
import { convoyAt, navalWarDay, seaBattle } from '@/store/navalWar';
import { landWarDay } from '@/store/landWar';
import { useWarLedger } from '@/store/warLedger';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { prestigeOf } from '@/store/prestige';
import { useStockpiles } from '@/store/stockpiles';
import { useSimStore } from '@/store/simStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useUnitStore, liftOf, usableBases, controllerOf } from '@/store/unitStore';
import { captureCampaign } from '@/lib/saveSlots';
import { flushDeferred } from '@/lib/deferredStorage';

const WORDS = /\b(km|kilomet\w*|\d+ days?|ids?|undefined|NaN|null|cell|ASW)\b|[a-z]_[a-z]|[A-Z]{3}-\d\d|:[A-Z]+:/;

export function navalChecks({ run, ok, freshCampaign }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void }) {
  const U = () => useUnitStore.getState();
  const hours = () => useSimStore.getState().gameHours;
  const get = (id: string) => U().units.find((u) => u.id === id);
  const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
  const nameOf = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
  const day = (n = 1, land = false) => { for (let i = 0; i < n; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); useWarLedger.getState().sync(h); navalWarDay(h); if (land) landWarDay(h); } };
  const until = (pid: number, bad: boolean) => { for (let i = 0; i < 200 && badWeather(pid, hours() + 24) !== bad; i++) useSimStore.setState({ gameHours: hours() + 24 }); };
  const put = (id: string, x: Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...x } : u)), rev: s.rev + 1 }));
  const news = () => useNotificationStore.getState().log;
  const karachi = () => provincesOf('PAK').find((p) => /karachi/i.test(nameOf(p)))!;
  /** A ship made for the occasion: a copy of one of ours with another type, standing at `at`. */
  let made = 0;
  const ship = (nation: string, type: UnitType, at: number, x: Partial<Unit> = {}): string => {
    const base = U().units.find((u) => u.nation === nation) ?? U().units[0], id = `${nation}:${type}:test${++made}`;
    useUnitStore.setState((s) => ({ units: [...s.units, { ...base, id, nation, type, model: undefined, zone: undefined, location: at, strength: 1, order: undefined, supply: undefined, skills: undefined, carrier: undefined, ...x } as Unit], rev: s.rev + 1 }));
    return id;
  };
  function stage(war: boolean, keep: (u: Unit) => boolean = () => false) {
    freshCampaign('IND');
    U().ensureOrbat('IND'); U().ensureOrbat('PAK');
    if (war) {
      const dip = useDiplomacyStore.getState();
      dip.addCasusBelli('IND', 'PAK', 'testing');
      dip.act('declare_war', 'PAK');
      const key = Object.keys(useDiplomacyStore.getState().wars).find((k) => k.includes('IND') && k.includes('PAK'))!;
      useDiplomacyStore.setState((s) => ({ wars: { [key]: { ...s.wars[key], attackerAllies: [], defenderAllies: [] } } }));
    }
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.nation === 'IND' ? domainOfType(u.type) === 'land' || keep(u) : u.nation === 'PAK' && keep(u)).map((u) => ({ ...u, order: undefined, strength: 1 })), rev: s.rev + 1 }));
    useStockpiles.setState((x) => ({ rev: x.rev + 1, stock: { ...x.stock, PAK: { ...x.stock.PAK, AMMO: 1e4, OIL: 1e4 }, IND: { ...x.stock.IND, AMMO: 1e4, OIL: 1e4 } } }));
  }

  run('naval: the rules of the naval table (ports, escorts, submarines), and the straits are where the map says', () => {
    ok(blockadeSelfCheck() && seaFightSelfCheck(), 'the pure rules hold');
    const two = stationForce([1, 2].map(() => ({ type: 'DESTROYER' as const, strength: 1, supply: 1, skill: 1 })));
    ok(1 - holdOf(two, 0, forceNeeded(5)) >= SEA_CALIBRATION.openAtTwo, `two destroyers leave a great harbour ${pct(1 - holdOf(two, 0, forceNeeded(5)))} open`);
    ok(holdOf(two * 1.5, 0, forceNeeded(0)) === 1 && holdOf(two * 3.5, 0, forceNeeded(5)) === 1, 'three close a bare coast, seven close a great harbour');
    ok(holdOf(3, 1, 4) < holdOf(3, 0, 4) && holdOf(3, 0, 4, BLOCKADE.badWeather) < holdOf(3, 0, 4), 'defenders and storms open it');
    freshCampaign('IND');
    const hull = (id: string, type: UnitType): Unit => ({ ...U().units[0], id, type, model: undefined, strength: 1, order: undefined } as Unit);
    // a hundred fights of three submarines against two ships that cannot hunt them, to half strength
    const fight = (seed: string, a: Unit[], b: Unit[], days: number) => {
      for (let d = 0; d < days; d++) {
        const hunt = b.reduce((n, u) => n + (u.type === 'FRIGATE' || u.type === 'DESTROYER' ? u.strength : 0), 0), odds = sonarOdds(hunt, false);
        const l = seaBattle(a, b, 1, 1, { found: (u) => isFound(`${seed}|${d}`, u.id, odds) });
        for (const g of [a, b]) for (let i = 0; i < g.length; i++) g[i] = { ...g[i], strength: g[i].strength * (1 - (l.get(g[i].id) ?? 0)) };
      }
      return [a, b].map((g) => g.reduce((n, u) => n + u.strength, 0) / g.length);
    };
    let won = 0;
    for (let k = 0; k < 100; k++) { const [s, t] = fight(`w${k}`, ['a', 'b', 'c'].map((i) => hull(i, 'SUBMARINE')), ['x', 'y'].map((i) => hull(i, 'AMPHIBIOUS')), 90); if (t < 0.5 && s > t) won++; }
    ok(won >= SEA_CALIBRATION.submarinesWin, `three submarines beat two ships that cannot hunt them ${won} times in 100`);
    let alone = 0, screened = 0;
    for (let k = 0; k < 60; k++) {
      const go = (escorts: UnitType[]) => { const subs = ['a', 'b'].map((i) => hull(i, 'SUBMARINE')), fleet = [hull('cv', 'CARRIER'), ...escorts.map((t, i) => hull(`e${i}`, t))]; fight(`c${k}`, subs, fleet, 12); return 1 - fleet[0].strength; };
      alone += go([]); screened += go(['FRIGATE', 'DESTROYER']);
    }
    ok(alone >= SEA_CALIBRATION.escortsMatter * screened, `two submarines take ${pct(alone / 60)} off a carrier alone and ${pct(screened / 60)} off one with two escorts, in twelve days`);
    ok(breaksOff('q1', 1, 2, 1) === false && Array.from({ length: 200 }, (_, i) => breaksOff(`q${i}`, 1, 5, 1.5)).filter(Boolean).length > Array.from({ length: 200 }, (_, i) => breaksOff(`q${i}`, 1, 5, 0.6)).filter(Boolean).length, 'the badly outmatched get away, faster ships more often');
    // neutral ships: seized or sunk only at war (the owner's rule)
    const tries = (war: boolean) => Array.from({ length: 1000 }, (_, i) => neutralRun(`n${i}`, 0.6, war));
    const calm = tries(false), hot = tries(true);
    ok(!calm.some((x) => x === 'seized' || x === 'sunk') && Math.abs(calm.filter((x) => x !== 'none').length - 600) < 60, `at peace, neutral ships are only turned back (${calm.filter((x) => x === 'turned back').length} of 1000 at a 60% blockade)`);
    ok(hot.some((x) => x === 'seized') && hot.some((x) => x === 'sunk') && hot.filter((x) => x === 'sunk').length < hot.filter((x) => x === 'seized').length, `at war some are seized (${hot.filter((x) => x === 'seized').length}) and a few sunk (${hot.filter((x) => x === 'sunk').length})`);
    // the narrow waters
    const { cell, linked } = openOcean();
    for (const s of STRAITS) {
      const behind = cutBySea(new Map([[s.cell, 1]]), linked.length, seaNeighbours, cell, (c) => linked[c] === 1).size - 1;
      ok(isSea(s.cell) && (s.behind ? behind >= 3 : behind <= 2), s.behind ? `${s.name} shuts in ${s.behind} (${behind} stretches of sea)` : `there is another way round ${s.name}`);
    }
  });

  run('naval: the quick look at whether ships shut anything in says what the whole sea says', () => {
    const { cell: open, linked } = openOcean(), cells = [...linked.keys()].filter((c) => linked[c]);
    let shut = 0, wrong = 0, seed = 7; const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let t = 0; t < 400; t++) {
      // a few fleets side by side, half of the time at a narrow water, sometimes in a ring round one stretch
      const held = new Map<number, number>();
      for (let g = 0; g < 1 + pick(3); g++) { let c = pick(2) ? STRAITS[pick(STRAITS.length)].cell : cells[pick(cells.length)]; if (pick(3) === 0) for (const n of seaNeighbours(c)) held.set(n, 1); else for (let k = 0; k <= pick(5); k++) { held.set(c, 1); const near = seaNeighbours(c); c = near[pick(near.length)] ?? c; } }
      held.delete(open);
      const slow = new Uint8Array(linked.length), todo = [open]; slow[open] = 1;
      while (todo.length) for (const n of seaNeighbours(todo.pop()!)) if (!slow[n] && !held.has(n)) { slow[n] = 1; todo.push(n); }
      const quick = freeWater(held, linked.length, seaNeighbours, open);
      if (quick.some((v, i) => v !== slow[i])) wrong++;
      if (cells.some((c) => !slow[c] && !held.has(c))) shut++;
    }
    ok(wrong === 0 && shut > 40 && shut < 360, `400 placings of ships, ${shut} of them shut something in, ${wrong} seen wrongly`);
  });

  run('naval: a blockade stops the share its ships can, and the economy loses that share', () => {
    stage(true);
    const port = karachi(), cell = portCell(port)!;
    until(cell, false);
    const cutWith = (n: number, x: Partial<Unit> = {}, guard = 0) => {
      const ids = [...Array.from({ length: n }, () => ship('IND', 'DESTROYER', cell, x)), ...Array.from({ length: guard }, () => ship('PAK', 'DESTROYER', cell))];
      republishBlockade();
      const c = blockadeCut(port);
      useUnitStore.setState((s) => ({ units: s.units.filter((u) => !ids.includes(u.id)), rev: s.rev + 1 }));
      return c;
    };
    useSimStore.setState({ gameHours: hours() + 24 });
    const one = cutWith(1), three = cutWith(3), many = cutWith(9);
    ok(one > 0 && one < three && three < many && many === 1, `off ${nameOf(port)} one destroyer stops ${pct(one)}, three ${pct(three)}, nine all of it`);
    ok(cutWith(3, { strength: 0.6 }) < three && cutWith(3, {}, 1) < three && cutWith(2, {}, 2) === 0, 'damaged ships stop less, defenders open it, and equal forces stop nothing');
    ok(cutWith(3, { order: { kind: 'SAIL', path: [cell, cell], legEnd: 1e9, arrive: 1e9 } as never }) === 0, 'ships passing through stop nothing');
    const gun = ship('PAK', 'COASTAL', port);
    ok(cutWith(3) < three, 'a battery on the shore keeps them farther off');
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.id !== gun) }));
    // the stormy season opens it
    const calm = cutWith(2), at = hours();
    let worst = calm;
    for (let q = 0; q < 12; q++) { useSimStore.setState({ gameHours: at + q * 30 * 24 }); worst = Math.min(worst, cutWith(2)); }
    useSimStore.setState({ gameHours: at });
    ok(worst < calm || calm < 2 / forceNeeded(3), `the stormy season opens it (two destroyers stop ${pct(calm)} now, ${pct(worst)} at worst in the year)`);
    // the war ledger and the news
    for (let i = 0; i < 3; i++) ship('IND', 'DESTROYER', cell);
    day(8);
    const b = blockadesNow(U().units, hours()).find((x) => x.target === 'PAK');
    ok(!!b && b.by[0] === 'IND' && tradeCut(b) > 0 && tradeCut(b) <= 1, `Pakistan loses ${pct(b ? tradeCut(b) : 0)} of its sea trade`);
    const rec = Object.values(useWarLedger.getState().wars)[0], side = rec?.attacker === 'IND' ? 'attacker' : 'defender';
    ok((rec?.score[side].blockade ?? 0) > 0 && (rec?.score[side].blockade ?? 0) <= 2 * WAR_SCORE.blockadeTurn, `and each turn of it counts in the war score (${rec?.score[side].blockade?.toFixed(2)})`);
    ok(news().some((n) => /^We blockade Pakistan$/.test(n.headline)), 'the player is told when it starts');
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.location !== cell) }));
    day();
    ok(blockadeCut(port) === 0 && Object.keys(useBlockades.getState().running).length > 0 && !news().some((n) => /is over/.test(n.headline)), 'the port opens the day they leave, but a day off does not end a blockade');
    day(4);
    ok( news().some((n) => /blockade of Pakistan is over/.test(n.headline)), 'and when it ends');
  });

  run('naval: a line along a coast is as good as its weakest link, and a strait closes everything behind it', () => {
    stage(true);
    const port = karachi(), cell = portCell(port)!;
    until(cell, false);
    useSimStore.setState({ gameHours: hours() + 24 });
    // every stretch of sea round the port's own
    const ring = [...seaNeighbours(cell)].filter((c) => !badWeather(c, hours()));
    const all = [...seaNeighbours(cell)];
    const { cell: ocean, linked } = openOcean();
    const cut = (held: Map<number, number>) => cutBySea(held, linked.length, seaNeighbours, ocean, (c) => linked[c] === 1).get(cell) ?? 0;
    const line = new Map(all.map((c, i) => [c, i === 0 ? 0.4 : 0.9]));
    ok(cut(line) === 0.4, `a line of ${all.length} stretches round ${nameOf(port)} holds back as much as its weakest (${pct(cut(line))})`);
    line.delete(all[0]);
    ok(cut(line) === 0, 'and one gap leaks everything');
    for (const c of all) for (let i = 0; i < 4; i++) ship('IND', 'DESTROYER', c); // (four, not three: on the real coast one of these stretches has a port of its own to close)
    republishBlockade();
    ok(ring.length < all.length || blockadeCut(port) > 0.5, `with four destroyers on each, the port loses ${pct(blockadeCut(port))} though no ship is off it`);
    // Hormuz, at peace with everybody
    stage(false);
    const hormuz = STRAITS[0];
    until(hormuz.cell, false);
    const ids = [1, 2, 3].map(() => ship('IND', 'DESTROYER', hormuz.cell));
    ok(!blockadeOrder(ids, [cell], EVERYONE).ok, 'open water cannot be closed to everyone');
    const said = blockadeOrder(ids, [hormuz.cell], EVERYONE);
    ok(said.ok && /Persian Gulf/.test(said.says), `closing it: "${said.ok ? said.says : said.reason}"`);
    const regard = useDiplomacyStore.getState().deltas['KWT>IND'] ?? 0, prestige = prestigeOf();
    day();
    const hit = blockadesNow(U().units, hours()).map((b) => b.target);
    ok(['IRQ', 'KWT', 'QAT', 'BHR'].every((n) => hit.includes(n)) && !hit.includes('PAK') && !hit.includes('IND'), `the countries on the Gulf lose their way out (${hit.join(', ')}); Pakistan does not`);
    const kuwait = portsOf('KWT')[0][0];
    ok(blockadeCut(kuwait) === 1 || badWeather(hormuz.cell, hours()), `Kuwait loses ${pct(blockadeCut(kuwait))}`);
    ok(straitsNow().some((s) => s.name === hormuz.name && s.by === 'IND' && s.share > 0), 'the trade routes can read which strait is held, and by whom');
    const d = useDiplomacyStore.getState();
    ok(d.hasCasusBelli('KWT', 'IND') && (d.deltas['KWT>IND'] ?? 0) <= regard - BLOCKADE.peace.regard + 1, 'blockading a country at peace with us gives it grounds for war and costs us its regard');
    ok(prestigeOf() < prestige, `and our prestige (${prestige.toFixed(0)} to ${prestigeOf().toFixed(0)})`);
    day(28);
    const run4 = Object.values(useBlockades.getState().running);
    ok(run4.some((r) => r.turned > 0) && run4.every((r) => r.seized === 0 && r.sunk === 0), `in four turns ${run4.reduce((n, r) => n + r.turned, 0)} neutral ships are turned back and none seized: we are at war with nobody`);
    endBlockade(ids);
    day();
    ok(blockadeCut(kuwait) === 0, 'told to stand down, the ships let everyone through');
  });

  run('naval: the order to blockade says what it will do, and why not', () => {
    stage(true);
    const port = karachi(), cell = portCell(port)!;
    const yard = usableBases('IND', 'NAVAL_YARD').map((i) => i.province).find((p) => portCell(p) !== null && seaRoute(portCell(p)!, cell))!;
    const ids = [1, 2].map(() => ship('IND', 'DESTROYER', yard));
    const would = previewBlockade(ids, [cell], 'PAK');
    const said = blockadeOrder(ids, [cell], 'PAK');
    ok(said.ok && would.ports > 0 && said.says.includes(pct(would.share)) && ids.every((id) => get(id)!.order?.kind === 'SAIL' || get(id)!.location === cell), `"${said.ok ? said.says : said.reason}"`);
    const no = (r: ReturnType<typeof blockadeOrder>, re: RegExp, what: string) => ok(!r.ok && re.test(r.reason) && !WORDS.test(r.reason), `${what}: "${r.ok ? 'accepted' : r.reason}"`);
    no(blockadeOrder(ids, [cell], 'IND'), /our side/, 'our own country');
    no(blockadeOrder(ids, [cell], 'NPL'), /no coast/, 'a country with no coast');
    no(blockadeOrder(ids, [port], 'PAK'), /from the sea/, 'from the land');
    no(blockadeOrder(ids, [openOcean().cell], 'PAK'), /nearest of its ports/, 'the middle of the ocean');
    no(blockadeOrder(ids, [cell, ...seaNeighbours(cell)], 'PAK'), /one for each/, 'a line longer than the ships');
    no(blockadeOrder([U().units.find((u) => domainOfType(u.type) === 'land')!.id], [cell], 'PAK'), /Only warships/, 'a brigade');
    put(ids[0], { strength: 0.3 });
    no(blockadeOrder(ids, [cell], 'PAK'), /badly damaged/, 'a wreck');
  });

  run('naval: a battle has phases, fleets that are badly outmatched break off, and it is remembered', () => {
    stage(true);
    const cell = portCell(karachi())!;
    until(cell, false);
    const ours = [1, 2, 3, 4].map(() => ship('IND', 'DESTROYER', cell)), theirs = [1, 2, 3].map(() => ship('PAK', 'FRIGATE', cell));
    day();
    const lost = (ids: string[]) => ids.reduce((n, id) => n + 1 - (get(id)?.strength ?? 0), 0);
    ok(lost(ours) > 0 && lost(theirs) > 0, `both fleets are hurt (ours ${lost(ours).toFixed(2)}, theirs ${lost(theirs).toFixed(2)} ships' worth)`);
    ok(Object.keys(useBlockades.getState().battles).length === 1, 'the battle is remembered: only its first day has a first sight');
    ok((get(ours[0])!.skills?.antiShip ?? 0) > 0, 'crews learn from it');
    const told = news().find((n) => n.headline === 'Fighting at sea');
    ok(!!told && !WORDS.test(told.detail ?? ''), `the player reads: "${told?.detail}"`);
    let firsts = 0;
    for (let i = 0; i < 400; i++) if (firstSight(`f${i}`, 4, 2) === 'a') firsts++;
    let stormy = 0;
    for (let i = 0; i < 400; i++) if (firstSight(`f${i}`, 4, 2, WEATHER.sight) === 'a') stormy++;
    ok(stormy < firsts, `in a storm it does so only ${pct(stormy / 400)} of the time`);
    const sailor = get(ours[0]) ?? U().units[0], to = [...seaNeighbours(cell)][0];
    until(to, true);
    ok(Math.abs(legHoursAtSea(sailor, cell, to, hours() + 24) * WEATHER.shipSpeed / legHoursAtSea(sailor, cell, to) - 1) < 1e-9, 'and a storm slows ships');
    until(cell, false);
    ok(firsts > 120, `the side with twice the eyes sees first ${pct(firsts / 400)} of the time`);
    // one frigate against a fleet gets away or goes down; it does not stand there
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.nation !== 'PAK') }));
    const lone = ship('PAK', 'FRIGATE', cell);
    let left = false;
    for (let i = 0; i < 12 && !left; i++) { day(); left = !get(lone) || get(lone)!.order?.kind === 'SAIL'; }
    ok(left, get(lone) ? 'a lone frigate breaks off and makes for port' : 'a lone frigate goes down');
    // sinking counts
    const wreck = ship('PAK', 'FRIGATE', cell, { strength: 0.101 });
    for (let i = 0; i < 10 && get(wreck); i++) { put(wreck, { order: undefined, location: cell }); day(); }
    const rec = Object.values(useWarLedger.getState().wars)[0], side = rec?.attacker === 'IND' ? 'attacker' : 'defender';
    ok(!get(wreck) && (rec?.score[side].battle ?? 0) >= WAR_SCORE.shipSunk, `a ship sunk counts in the war score (${rec?.score[side].battle?.toFixed(1)})`);
    flushDeferred();
    ok(/aetherion-blockades/.test(JSON.stringify(captureCampaign(localStorage))), 'orders, tallies and battles are in the save');
  });

  run('naval: troops at sea can be caught, amphibious ships carry more, paratroops jump from an air base', () => {
    stage(true);
    const port = karachi(), cell = portCell(port)!;
    const from = portsOf('IND').map(([p]) => p).filter((p) => controllerOf(p) === 'IND').map((p) => ({ p, r: seaRoute(portCell(p)!, cell) })).filter((x) => x.r && x.r.path.length >= 14).sort((a, b) => a.r!.km - b.r!.km || a.p - b.p)[0];
    ship('IND', 'DESTROYER', cell);
    const men = U().units.filter((u) => u.nation === 'IND' && u.type === 'INFANTRY').slice(0, 6).map((u) => u.id);
    men.forEach((id) => put(id, { location: from.p, zone: undefined, strength: 1, supply: 1 }));
    ok(liftOf(U().units, 'IND') === SEA_WAR.convoy.pressed, 'without amphibious ships three brigades can be at sea, on hired ships between friendly ports');
    ok(/needs landing ships of our own/.test(U().land(men[0], port).reason ?? ''), 'and none lands on an enemy beach (docs/SPEC_REALISM.md 2.5)');
    ship('IND', 'AMPHIBIOUS', from.p);
    const sent = men.map((id) => U().land(id, port)), carried = SEA_WAR.convoy.perShip;
    ok(sent.filter((r) => r.ok).length === carried && /carry 2 brigades at once/.test(sent[carried].reason ?? '') && !WORDS.test(sent[carried].reason ?? ''), `the third is refused: "${sent[carried].reason}"`);
    ship('IND', 'AMPHIBIOUS', from.p);
    ok(liftOf(U().units, 'IND') === SEA_WAR.convoy.pressed + 2 * carried && U().land(men[2], port).ok && U().land(men[3], port).ok, 'an amphibious ship carries two more');
    // an enemy squadron on their way
    const mid = convoyAt(get(men[0])!, hours() + 24)!;
    ok(from.r!.path.includes(mid), 'a brigade at sea is somewhere along its way');
    const raiders = [1, 2].map(() => ship('PAK', 'DESTROYER', mid));
    day();
    const hurt = 1 - (get(men[0])?.strength ?? 0);
    ok(Math.abs(hurt - convoyLoss(2 / 4)) < 0.03, `two destroyers take ${pct(hurt)} a day off each of four brigades sailing together`);
    raiders.forEach((id) => put(id, { strength: 1 }));
    put(men[1], { strength: 0.31 });
    const next = convoyAt(get(men[1])!, hours() + 24)!;
    raiders.forEach((id) => put(id, { location: next, order: undefined }));
    day();
    ok(!get(men[1]) && news().some((n) => /is lost at sea/.test(n.headline)), 'one already worn down is lost with its transports');
    // escorted
    const w = get(men[3])!, cell3 = convoyAt(w, hours() + 24)!;
    raiders.forEach((id) => put(id, { location: cell3, order: undefined, strength: 1 }));
    [1, 2, 3].forEach(() => ship('IND', 'DESTROYER', cell3));
    const s3 = get(men[3])!.strength;
    day();
    ok(get(men[3])!.strength === s3, 'escorts in the same water keep them off');
    // paratroops
    stage(true);
    const base = usableBases('IND', 'AIR_BASE').map((i) => i.province).sort((a, b) => distanceKm(a, port) - distanceKm(b, port))[0];
    const para = U().units.find((u) => u.nation === 'IND' && u.type === 'AIRBORNE')!.id;
    const goal = provincesOf('PAK').filter((p) => distanceKm(base, p) < AIRLIFT_KM).sort((a, b) => distanceKm(base, b) - distanceKm(base, a) || a - b)[0];
    put(para, { location: men[0] ? from.p : from.p, zone: undefined });
    if (!usableBases('IND', 'AIR_BASE').some((i) => i.province === from.p)) ok(/air base/.test(U().drop(para, goal).reason ?? ''), 'they take off only from an air base');
    put(para, { location: base }); U().ensureOrbat('PAK'); useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.nation === 'IND' || u.type !== 'FIGHTER' ? u : { ...u, strength: 0.05 })), rev: s.rev + 1 })); // (their fighters guard by themselves and would turn it back)
    ok(/Too far/.test(U().drop(para, provincesOf('BRA')[0]).reason ?? '') || /Drop only/.test(U().drop(para, provincesOf('BRA')[0]).reason ?? ''), 'and only on the enemy, within reach');
    const r = U().drop(para, goal);
    ok(r.ok, `a drop on ${nameOf(goal)} is ordered (${r.reason ?? 'accepted'})`);

    day(2, true);
    ok(get(para)?.location === goal && (get(para)!.cutDays ?? 0) <= 0 && (get(para)!.supply ?? 0) > 0, `a day later they are on the ground, with what they carried (${JSON.stringify({ at: get(para)?.location, goal, cut: get(para)?.cutDays, fed: get(para)?.supply, order: get(para)?.order?.kind, s: get(para)?.strength, said: useNotificationStore.getState().log.slice(-3).map((x) => x.headline) })})`);
    day(9, true);
    ok(!get(para) || get(para)!.location !== goal || (get(para)!.cutDays ?? 0) > 0 || controllerOf(goal) === 'IND', 'and after a turn they are out of supply unless somebody reaches them');
    ok(!news().some((n) => WORDS.test(n.headline) || WORDS.test(n.detail ?? '')), `the news is in plain words${(() => { const x = news().find((n) => WORDS.test(n.headline) || WORDS.test(n.detail ?? '')); return x ? `: "${x.headline}. ${x.detail}"` : ''; })()}`);
  });
}
