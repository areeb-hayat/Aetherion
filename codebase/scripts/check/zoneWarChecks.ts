/** Slice 8 of "Clear play": what a brigade is worth, and battles by zones, whose odds are the battle itself played forward. Registered from run.ts. */
import { useStockpiles } from '@/store/stockpiles';
import { raisedAs, useUnitStore, controllerOf } from '@/store/unitStore';
import { countsOf, rivalsOf } from '@/sim/orbat';
import { domainOfType, type Unit } from '@/sim/units';
import { gearOf, landWorth } from '@/sim/worth';
import { classOfZone } from '@/store/zoneFight';
import { ZONE_WAR } from '@/config/zoneWar';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWarLedger } from '@/store/warLedger';
import { battleOn, battlesIn, frontierWith, landWarDay } from '@/store/landWar';
import { aimOf, mainZone, standsOn } from '@/store/zonePlace';
import { assaultPlan, chanceWords, launchAssault, lossWords, partWords } from '@/store/assault';
import { resetSieges } from '@/store/siegeWar';
import { attackZone, litZones, mapClick } from '@/store/clickStrike';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { neighbours } from '@/sim/graph';
import { landZones } from '@/sim/zones';
import { isSovereign } from '@/sim/sovereignty';
import { ROLES } from '@/config/combat';
type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };

export function zoneWarChecks({ run, ok, freshCampaign }: Kit) {
  const U = () => useUnitStore.getState(), hours = () => useSimStore.getState().gameHours, get = (id: string) => U().units.find((u) => u.id === id);
  const land = (n: string) => U().units.filter((u) => u.nation === n && domainOfType(u.type) === 'land' && u.strength > 0);
  const day = (n = 1) => { for (let i = 0; i < n; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); useWarLedger.getState().sync(h); landWarDay(h); } };
  const name = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';

  /** Pakistan (ours) at war with India, nobody else; both armies on the map. */
  function war(): void {
    freshCampaign('PAK'); U().ensureOrbat('PAK'); U().ensureOrbat('IND');
    const d = useDiplomacyStore.getState(); d.addCasusBelli('PAK', 'IND', 'testing'); d.act('declare_war', 'IND');
    const key = Object.keys(useDiplomacyStore.getState().wars).find((k) => k.includes('IND') && k.includes('PAK'))!;
    useDiplomacyStore.setState((s) => ({ wars: { [key]: { ...s.wars[key], attackerAllies: [], defenderAllies: [] } } }));
  }
  /** Only these fight; one brigade of each country far away keeps its army on the map, and no staff gives orders. */
  function only(list: readonly Unit[]): void {
    const far = (n: string) => { const f = new Set(frontierWith(n, n === 'IND' ? 'PAK' : 'IND')), p = provincesOf(n).filter((q) => !f.has(q) && ![...neighbours(q)].some((x) => f.has(x)) && !useWorldStore.getState().provinces.get(q)?.isSea); return p[p.length - 1]; };
    const parked = ['PAK', 'IND'].map((n) => ({ ...raisedAs(n, rivalsOf(n)).find((u) => u.type === 'INFANTRY')!, id: `${n}-far`, location: far(n), zone: undefined, aim: undefined, order: undefined, posture: 'ENTRENCH' as const }));
    useUnitStore.setState((s) => ({ units: [...list, ...parked], control: {}, contest: {}, rev: s.rev + 1 }));
  }

  run('zonewar: 1. a brigade is worth what it is, and the great armies keep their order', () => {
    freshCampaign('PAK'); const all: { n: string; b: number; w: number }[] = [];
    useWorldStore.getState().nations.forEach((_x, n) => { if (!isSovereign(n)) return; const u = raisedAs(n, rivalsOf(n)).filter((x) => domainOfType(x.type) === 'land'); if (u.length) all.push({ n, b: u.length, w: u.reduce((q, x) => q + landWorth(x), 0) }); });
    const of = (n: string) => all.find((x) => x.n === n)!, one = (n: string) => of(n).w / of(n).b, gap = one('USA') / one('PAK');
    ok(gap >= 1.7 && gap <= 3, `one brigade of the USA is worth ${gap.toFixed(1)} of Pakistan's: better equipped, not ${(42).toFixed(0)} times as many`);
    const sorted = all.filter((x) => x.b >= 5).sort((a, b) => b.w / b.b - a.w / a.b), top = sorted[0], low = sorted[sorted.length - 1];
    ok(top.w / top.b / (low.w / low.b) <= 7, `the best equipped army (${top.n}) against the worst (${low.n}): ${(top.w / top.b / (low.w / low.b)).toFixed(1)} to 1, brigade for brigade`);
    const big = [...all].sort((a, b) => b.w - a.w).slice(0, 6).map((x) => x.n);
    ok(big.slice(0, 4).join() === 'USA,CHN,RUS,IND', `the greatest armies: ${big.map((n) => `${n} ${of(n).w.toFixed(0)}`).join(', ')}`);
    for (const [a, b] of [['IND', 'PAK'], ['RUS', 'UKR'], ['CHN', 'TWN'], ['ISR', 'JOR'], ['USA', 'MEX'], ['SAU', 'YEM']] as const) if (of(a) && of(b)) ok(of(a).w > of(b).w, `${a} ${of(a).w.toFixed(0)} is stronger than ${b} ${of(b).w.toFixed(0)}`);
    ok(raisedAs('PAK', rivalsOf('PAK')).filter((u) => domainOfType(u.type) === 'land').every((u) => u.gen !== undefined && Math.abs(gearOf(u) - u.gen) < 1e-9), 'every brigade carries the age of its own equipment');
    ok(countsOf('PAK').brigades > 0, 'and the counts can be read');
  });

  run('zonewar: 2. only the zone that is attacked defends itself, and the main zone takes the province', () => {
    war();
    const order = U().order; useUnitStore.setState({ order: () => false }); // (no staff moves anybody while we look)
    try {
      const pid = frontierWith('IND', 'PAK').filter((p) => landZones(p).length >= 6 && [...neighbours(p)].some((q) => controllerOf(q) === 'PAK')).sort((a, b) => landZones(b).length - landZones(a).length)[0], from = [...neighbours(pid)].find((q) => controllerOf(q) === 'PAK')!;
      const main = mainZone(pid), side = landZones(pid).filter((z) => z.id !== main).map((z) => z.id);
      const inf = (n: string) => land(n).filter((u) => u.type === 'INFANTRY' || u.type === 'MECHANISED').map((u) => ({ ...u, order: undefined, aim: undefined, posture: undefined }));
      const P = inf('PAK').slice(0, 5), I = inf('IND').slice(0, 4), set = () => { resetSieges(); only([...P.map((u) => ({ ...u, location: from, zone: undefined })), { ...I[0], location: pid, zone: side[0] }, ...I.slice(1, 4).map((u) => ({ ...u, location: pid, zone: main }))]); };
      set();
      const r = U().move(P[0].id, pid, side[0]); ok(r.ok && aimOf(get(P[0].id)!) === side[0] && get(P[0].id)!.zone !== side[0], `sent at a zone one of theirs holds, it comes up beside it and attacks (${r.reason ?? 'ok'})`);
      const w = U().move(P[1].id, pid, side[2]); ok(w.ok && (get(P[1].id)!.zone === side[2] || (get(P[1].id)!.order as { zone?: number }).zone === side[2]) && aimOf(get(P[1].id)!) === undefined, 'sent to a zone nobody holds, it walks in');
      day();
      const fight = battlesIn(pid);
      ok(fight.length === 1 && fight[0].zone === side[0] && fight[0].defenders.size === 1 && fight[0].defenders.has(I[0].id), `one battle, for that zone alone, and ${fight[0]?.defenders.size ?? 0} of their 4 brigades in it`);
      ok(get(P[1].id)!.strength === P[1].strength || !battleOn(side[2]), 'whoever stands beside it and was not told to attack does not fight');
      ok(controllerOf(pid) === 'IND', 'and the province is still theirs');
      // now the main zone, with everybody, against one weak brigade
      set(); useUnitStore.setState((s) => ({ units: s.units.map((u) => (I.slice(2, 4).some((x) => x.id === u.id) ? { ...u, location: from, zone: undefined, strength: 0 } : u.id === I[1].id ? { ...u, strength: 0.35 } : u)) }));
      const go = launchAssault(P.map((u) => u.id), pid); ok(go.ok, `five brigades go for the main zone of ${name(pid)}: ${lossWords(go.plan!)}`);
      let n = 0; while (n++ < 30 && controllerOf(pid) !== 'PAK') day();
      const on = P.filter((u) => get(u.id)?.zone === main).length;
      ok(controllerOf(pid) === 'PAK' && n <= 15, `it falls after ${n} days, and the province with it`);
      ok(on >= 1 && on <= ZONE_WAR.moveIn, `${on} of ours move into the zone, no more than it holds; the others stay beside it`);
      const cut = get(I[0].id); ok(!cut || cut.lost === pid || cut.location !== pid, 'their brigade left in another zone is cut off');
      if (cut?.lost === pid) { day(2); ok((get(I[0].id)?.supply ?? 0) === 0, 'nothing reaches it any more'); let k = 0; while (get(I[0].id)?.location === pid && k++ < 26) day(); ok(!get(I[0].id) || get(I[0].id)!.location !== pid, `after ${k + 2} days it has given up or is gone`); }
    } finally { useUnitStore.setState({ order }); }
  });

  run('zonewar: 3. at war the towns are held first, in peace the fields', () => {
    freshCampaign('PAK'); U().ensureOrbat('PAK'); U().ensureOrbat('IND');
    const share = (n: string) => { const by = new Map<number, Unit[]>(); for (const u of land(n)) if (ROLES[u.type]?.holds && !u.order && controllerOf(u.location) === n) (by.get(u.location) ?? by.set(u.location, []).get(u.location)!).push(u); const l = [...by]; return l.filter(([p, us]) => us.some((u) => standsOn(u, mainZone(p)))).length / Math.max(1, l.length); };
    const before = share('IND'); war(); const after = [share('IND'), share('PAK')];
    ok(before < 0.5 && after.every((x) => x > 0.98), `towns with a brigade in them: ${Math.round(before * 100)}% in peace, ${after.map((x) => `${Math.round(x * 100)}%`).join(' and ')} on the first day of the war`);
  });

  run('zonewar: 4. the odds are the battle: a thousand fought battles against what was promised', () => {
    war();
    const st = U(), order = st.order; useUnitStore.setState({ order: () => false });
    // a thousand battles are fought out of one store: it is filled up before each of them
    const full = () => useStockpiles.setState((s) => ({ stock: { ...s.stock, ...Object.fromEntries(['IND', 'PAK'].map((n) => [n, { ...s.stock[n], AMMO: 1e6, OIL: 1e6, FOOD: 1e6 }])) } })); full();
    const fronts = frontierWith('IND', 'PAK').filter((p) => [...neighbours(p)].some((q) => controllerOf(q) === 'PAK')), base = hours();
    const kinds = new Map<string, number>(); for (const p of fronts) { const c = classOfZone(mainZone(p)); if (!kinds.has(c)) kinds.set(c, p); }
    const holds = (n: string) => land(n).filter((u) => ROLES[u.type]?.holds).map((u) => ({ ...u, order: undefined, aim: undefined, posture: undefined, stoodSince: base - 24 * 20 })), A = holds('PAK'), D = holds('IND');
    const places = [...kinds.values(), ...fronts.filter((p) => ![...kinds.values()].includes(p))];
    const sets = [[2, 1], [3, 2], [4, 3], [6, 3], [3, 1], [5, 3], [4, 2], [6, 2], [8, 3], [5, 2]]; let worst = 0, sum = 0, fought = 0, off = 0; const said: string[] = []; let took = 0;
    try {
      sets.forEach(([a, d], i) => {
        const pid = places[i % places.length], main = mainZone(pid), from = [...neighbours(pid)].find((q) => controllerOf(q) === 'PAK')!, mine = A.slice(i * 2, i * 2 + a), theirs = D.slice(i * 3, i * 3 + d);
        const stage = () => { full(); resetSieges(); only([...mine.map((u) => ({ ...u, location: pid, zone: undefined, aim: main })), ...theirs.map((u) => ({ ...u, location: pid, zone: main }))]); };
        // a day of the war first, so that their supply is what it is there
        useSimStore.setState({ gameHours: base - 24 }); resetSieges(); only([...mine.map((u) => ({ ...u, location: from, zone: undefined })), ...theirs.map((u) => ({ ...u, location: pid, zone: main }))]); day();
        const fed = new Map(U().units.map((u) => [u.id, { ...u, order: undefined, aim: undefined, posture: undefined, strength: 1, stoodSince: base - 480 }])); mine.forEach((u, k) => (mine[k] = fed.get(u.id) ?? u)); theirs.forEach((u, k) => (theirs[k] = fed.get(u.id) ?? u));
        useSimStore.setState({ gameHours: base }); stage();
        const t0 = performance.now(), plan = assaultPlan(mine.map((u) => u.id), pid, undefined, undefined, ZONE_WAR.plays); took = Math.max(took, performance.now() - t0);
        ok(plan.ok, `${a} against ${d} at ${name(pid)}: ${plan.ok ? lossWords(plan) : plan.reason}`);
        let won = 0, lost = 0; const N = 100;
        for (let k = 0; k < N; k++) {
          useSimStore.setState({ gameHours: base + k * 0.01 }); stage();
          let n = 0; while (n++ < ZONE_WAR.longest) { day(); if (controllerOf(pid) === 'PAK') { won++; break; } if (!battleOn(main) && !U().units.some((u) => aimOf(u) === main)) break; }
          lost += 1 - mine.reduce((q, u) => q + (get(u.id)?.strength ?? 0), 0) / mine.reduce((q, u) => q + u.strength, 0); fought++;
          // the day before the next one: they stand and look at each other
          useSimStore.setState({ gameHours: base }); resetSieges(); only([...mine.map((u) => ({ ...u, location: from, zone: undefined })), ...theirs.map((u) => ({ ...u, location: pid, zone: main }))]); landWarDay(base - 24);
        }
        const e = Math.abs(won / N - plan.win); worst = Math.max(worst, e); sum += won / N - plan.win; off += Math.abs(lost / N - plan.us.mean);
        said.push(`${a}:${d} ${classOfZone(main).toLowerCase()} said ${Math.round(plan.win * 100)}, won ${won}, loss ${Math.round(plan.us.mean * 100)}/${Math.round((lost / N) * 100)}`);
      });
    } finally { useUnitStore.setState({ order }); }
    ok(true, said.join('; '));
    ok(Math.abs(sum / sets.length) <= 0.05, `over ${fought} battles the promise is ${(Math.abs(sum / sets.length) * 100).toFixed(1)} points in 100 from what happened`);
    ok(worst <= 0.15, `the worst single match-up is ${(worst * 100).toFixed(0)} points off (100 battles each: luck alone makes 10)`);
    ok(off / sets.length <= 0.05, `and the losses we were told are ${((off / sets.length) * 100).toFixed(1)} points off on average`);
    ok(took < 400, `the odds of one attack take ${took.toFixed(0)} ms to work out`);
  });

  run('zonewar: 6. the enemy can be hit wherever he stands, on our own ground too', () => {
    war(); const order = U().order; useUnitStore.setState({ order: () => false });
    try {
      const pid = frontierWith('PAK', 'IND').filter((p) => controllerOf(p) === 'PAK' && landZones(p).length >= 4)[0], main = mainZone(pid), side = landZones(pid).filter((z) => z.id !== main).map((z) => z.id), next = [...neighbours(pid)].find((q) => controllerOf(q) === 'PAK')!;
      const hold = (n: string, t: string) => land(n).filter((u) => u.type === t).map((u) => ({ ...u, order: undefined, aim: undefined, posture: undefined })), P = hold('PAK', 'INFANTRY').slice(0, 3), G = land('PAK').find((u) => u.type === 'ARTILLERY')!, I = hold('IND', 'INFANTRY').slice(0, 3);
      // they stand on one field of a province that is still ours, and on nothing else
      resetSieges(); only([{ ...P[0], location: pid, zone: main }, { ...P[1], location: next, zone: undefined }, { ...P[2], location: pid, zone: side[1] }, { ...G, location: pid, zone: landZones(pid).find((z) => z.id === side[0])!.nb.find((q) => side.includes(q) && q !== side[0]) ?? main, order: undefined }, ...I.map((u) => ({ ...u, location: pid, zone: side[0] }))]); landWarDay(hours());
      ok(controllerOf(pid) === 'PAK', `${name(pid)} is ours, and they stand on a field of it`);
      useZoneSelect.setState({ pid, zone: null }); ok(attackZone(pid, 'PAK') === side[0], 'a click on the province means the zone they stand on');
      useZoneSelect.setState({ pid, zone: side[1] }); ok(attackZone(pid, 'PAK') === null, 'a click on a zone of ours is no attack');
      useZoneSelect.setState({ pid, zone: side[0] });
      for (const [who, from] of [[P[1], 'next door'], [P[2], 'the same province']] as const) { const pl = assaultPlan([who.id], pid, undefined, side[0]); ok(pl.ok && pl.zone === side[0] && pl.facing === '3 brigades', `a brigade in ${from} may attack them there: ${pl.ok ? lossWords(pl) : pl.reason}`); }
      useUnitMarkerStore.getState().selectUnit(P[2].id); ok(mapClick(pid) && aimOf(get(P[2].id)!) === side[0], 'and one click orders it'); day(); ok(battleOn(side[0])?.attackers.has(P[2].id) === true, 'it is fought there'); useUnitMarkerStore.getState().selectUnit(null);
      ok(litZones([G.id], pid).some((l) => l.zone.id === side[0]), 'our guns can shell them there');
      // the town falls: the province is theirs, and is enemy ground in everything
      useUnitStore.setState((s) => ({ control: { ...s.control, [pid]: 'IND' }, units: s.units.map((u) => (I.some((x) => x.id === u.id) ? { ...u, zone: main, aim: undefined } : u.nation === 'PAK' && u.location === pid ? { ...u, location: next, zone: undefined, aim: undefined } : u)), rev: s.rev + 1 }));
      useZoneSelect.setState({ pid: null, zone: null }); const back = assaultPlan([P[1].id], pid); ok(back.ok && back.zone === main, `lost, it can be attacked like any ground of theirs: ${back.ok ? lossWords(back) : back.reason}`);
      ok(litZones([G.id], pid).length > 0, 'and shelled'); ok(frontierWith('IND', 'PAK').includes(pid), 'and the front runs round it');
    } finally { useUnitStore.setState({ order }); useZoneSelect.setState({ pid: null, zone: null }); }
  });

  run('zonewar: 5. the words of the odds', () => {
    ok(chanceWords(0.7) === 'Good chance: about 7 in 10' && chanceWords(0.5) === 'Even chance: about 5 in 10' && chanceWords(1) === 'Nearly certain' && chanceWords(0) === 'No chance', `${chanceWords(0.7)} / ${chanceWords(0.2)}`);
    ok(partWords(0.21) === '1 in 5' && partWords(0) === 'hardly any' && partWords(1) === 'all', 'losses are said in parts, not in points');
    war(); const front = frontierWith('IND', 'PAK').filter((p) => U().units.some((u) => u.nation === 'IND' && u.location === p && standsOn(u, mainZone(p)))); const pid = front.find((p) => land('PAK').some((u) => ROLES[u.type]?.holds && neighbours(u.location).includes(p)))!;
    const ids = land('PAK').filter((u) => ROLES[u.type]?.holds && neighbours(u.location).includes(pid)).slice(0, 3).map((u) => u.id), plan = assaultPlan(ids, pid);
    ok(plan.ok && plan.forUs.length + plan.against.length > 0, `${name(pid)}: for us ${plan.forUs.join(', ') || 'nothing'}; against us ${plan.against.join(', ') || 'nothing'}`);
    ok(!/undefined|NaN|\d+ days?|zone \d/.test([plan.says, plan.facing, lossWords(plan), ...plan.forUs, ...plan.against].join(' ')), `"${plan.says}"`);
  });
}
