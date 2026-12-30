/** docs/SPEC_REALISM.md held to the real rules: small countries and prices (4). Each section would fail again if the old nonsense came back. */
import { populationFactor } from '@/sim/growth';
import { populationNow } from '@/sim/nationLedger';
import { freePurse, owed } from '@/store/works';
import { armyShare } from '@/store/aiPlans';
import { unitOf } from '@/config/armsDictionary';
import { modelByCode, PLAIN, UNIT_PRICE } from '@/config/models';
import type { UnitType } from '@/config/units';
import { nationCoastal } from '@/sim/geography';
import { forcesOf } from '@/sim/military';
import { isSovereign } from '@/sim/sovereignty';
import { domainOfType, isActive, unitPower, domainWeight, powerDomain } from '@/sim/units';
import { addMade } from '@/store/plants';
import { keepPerYear, NO_SEA, priceOf, recruitOptions } from '@/store/recruit';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { isCoastal } from '@/sim/infrastructure';
import { flushDeferred } from '@/lib/deferredStorage';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { zonesOf } from '@/sim/zones';
import { publish, useBuildingStore } from '@/store/buildings';
import { useEconomyStore } from '@/store/economyStore';
import { useOccupation } from '@/store/occupation';
import { bookOf, provinceBooks, wouldEarn } from '@/store/provinceBooks';
import { aheadOf, growthOfProvince, movingOf, peopleOf, provincesDay, shareOf, useProvinceLife } from '@/store/provinceLife';
import { useRoadStore } from '@/store/roadStore';
import { outputOfProvince } from '@/store/townLife';
import { neighbours } from '@/sim/graph';
import { lookFurther, sayYes, stepsFor, useAllSteps, within } from '@/store/nextSteps';
import { AIM, AIMS } from '@/config/aims';
import { RECOMMENDED } from '@/config/start';
import { inDefencePact, isRival } from '@/sim/diplomacy';
import { legitimacyOf } from '@/sim/regime';
import { hasNoGovernment } from '@/sim/sovereignty';
import { aimsFor, aimsNow, aimsWeek, gloryOf, rankOfEconomy, useAims } from '@/store/aims';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { sharesBorder } from '@/store/pretexts';
import { useRegimeStore } from '@/store/regimeStore';
import { startCard } from '@/store/startCard';

interface Tools { run: (name: string, fn: () => void) => void; ok: (cond: boolean, msg: string) => void; freshCampaign: (id: string) => void; play: (years: number, onDay?: (d: number) => void) => void }

export function realismChecks({ run, ok, freshCampaign, play }: Tools) {
  const U = () => useUnitStore.getState(), W = () => useWorldStore.getState(), free = () => [...W().nations.keys()].filter(isSovereign).sort();
  const bn = (v: number) => `$${(v / 1e9).toFixed(2)}bn`;

  run('real: small countries 1. any country with a coast can start a navy, and any country at all an air force', () => {
    freshCampaign('ISL');
    const shut = free().filter((n) => (nationCoastal(n) ? recruitOptions(n) : recruitOptions(n).filter((o) => o.domain !== 'naval')).some((o) => o.reason === NO_SEA || !Number.isFinite(priceOf(n, o.type, o.code))));
    ok(shut.length === 0, `${free().length} countries, ${free().filter(nationCoastal).length} with a coast; shut out: ${shut.join(', ') || 'none'}`);
    ok(recruitOptions('CHE').filter((o) => o.domain === 'naval').every((o) => !o.ok), 'and Switzerland still builds no ships');
    for (const [n, type, kind, code] of [['ISL', 'FRIGATE', 'NAVAL_YARD', 'NAV-04'], ['EST', 'FIGHTER', 'AIR_BASE', 'AIR-02']] as const) {
      freshCampaign(n); useSimStore.setState({ treasury: 1e12 });
      const dom = powerDomain(domainOfType(type)), pid = provincesOf(n).find((p) => { const x = W().provinces.get(p)!; return !x.isSea && (kind === 'AIR_BASE' || isCoastal(x)); })!, had = U().units.filter((u) => u.nation === n && domainOfType(u.type) === domainOfType(type)).length;
      useUnitStore.setState((s) => ({ installations: [...s.installations, { id: `t:${kind}`, nation: n, province: pid, kind, level: 1 }] })); addMade(n, code, unitOf(code)!.size * 2);
      const before = forcesOf(n)[dom], r = U().raise(type, pid, code === PLAIN[type] ? undefined : code); ok(had === 0 && r.ok, `${n}: its first ${type.toLowerCase()} ${r.reason ?? 'forms'}`);
      play(unitOf(code)!.turns * 7 / 360 + 0.01);
      const one = U().units.find((u) => u.nation === n && u.type === type)!; ok(!!one && isActive(one) && one.strength > 0 && (one.raised ?? 0) > 0 && forcesOf(n)[dom] > before, `it serves, and is worth ${(one?.raised ?? 0).toFixed(2)} (before: ${before.toFixed(2)})`);
      ok(unitPower(one, forcesOf(n)[dom], domainWeight(U().units, n, dom)) > 0 && (one.upkeep ?? 0) > 0, `it can fight, and costs ${bn(one.upkeep ?? 0)} a year`);
      ok(U().raise(type, pid, code === PLAIN[type] ? undefined : code).ok, 'and a second one can follow');
    }
  });

  run('real: small countries 2. a unit costs what it is, with a small spread between rich and poor', () => {
    freshCampaign('IND'); for (const n of ['USA', 'EGY']) U().ensureOrbat(n); const all = free(), of = (t: UnitType) => all.map((n) => priceOf(n, t)).filter(Number.isFinite);
    const inf = of('INFANTRY'); ok(Math.min(...inf) >= 0.8e9 && Math.max(...inf) <= 3.2e9, `a brigade: ${bn(Math.min(...inf))} to ${bn(Math.max(...inf))}, the same thing everywhere`);
    const wide = (Object.keys(UNIT_PRICE) as UnitType[]).map((t) => ({ t, by: Math.max(...of(t)) / Math.min(...of(t)) })).filter((x) => !(x.by <= 3.05)); ok(!wide.length, `nobody pays over three times what another pays${wide.map((x) => ` ${x.t} ${x.by.toFixed(1)}`)}`);
    ok(priceOf('USA', 'INFANTRY') > priceOf('EGY', 'INFANTRY') && priceOf('EGY', 'INFANTRY') < 1.8e9, `America ${bn(priceOf('USA', 'INFANTRY'))}, Denmark ${bn(priceOf('DNK', 'INFANTRY'))}, Egypt ${bn(priceOf('EGY', 'INFANTRY'))}`);
    ok(keepPerYear('USA', 'INFANTRY') > keepPerYear('EGY', 'INFANTRY') * 3, `but keeping one costs America ${bn(keepPerYear('USA', 'INFANTRY'))} a year and Egypt ${bn(keepPerYear('EGY', 'INFANTRY'))}: that is what holds the rich back`);
    ok([...modelByCode.values()].every((x) => priceOf('USA', x.type, x.code) > 0), 'and nothing is free');
  });

  run('real: small countries 3. cheap brigades do not flood the map: rich armies stay about the size they were', () => {
    freshCampaign('PAK'); const who = ['USA', 'DEU', 'JPN', 'GBR', 'FRA', 'KOR'], n = (id: string) => U().units.filter((u) => u.nation === id && domainOfType(u.type) === 'land').length;
    for (const id of who) U().ensureOrbat(id); const was = who.map(n); play(3); const now = who.map(n);
    // since 15 a country may mean to arm itself, a share of its first army (store/aiPlans): what it fields follows that, and nothing besides
    ok(who.every((id, i) => now[i] <= was[i] * Math.max(1, armyShare(id)) * 1.15 + 2 && armyShare(id) <= 1.6), `three years: ${who.map((id, i) => `${id} ${was[i]} to ${now[i]} (means to be ${Math.round(armyShare(id) * 100)}%)`).join(', ')}`);
  });

  const DAY = 24, settled = (n: string) => provincesOf(n).filter((p) => { const x = W().provinces.get(p)!; return !x.isSea && x.data.population > 0; });
  /** Only the provinces' own clock runs: every day of so many years. */
  const run_ = (years: number, from = 0) => { for (let d = 0; d <= years * 364; d++) { const h = (from + d) * DAY; useSimStore.setState({ gameHours: h }); provincesDay(h); } };
  /** Stand something there, finished long ago. */
  const stand = (nation: string, pid: number, code: string, i = 0) => {
    const def = BUILDING_BY_CODE.get(code)!, z = zonesOf(pid).filter((x) => !x.g.includes('urban'))[i] ?? zonesOf(pid)[0];
    useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), { id: `t${pid}${code}`, code, pid, nation, cost: def.cost, days: 1, since: -9e4, doneAt: -8e4, zone: z.id }] } }));
  };

  run('real: provinces 1. their books add up to the country\'s, line by line', () => {
    const adds = (what: string) => {
      const l = useEconomyStore.getState().ledger!, all = [...provinceBooks().values()], sum = (f: (b: (typeof all)[number]) => number) => all.reduce((a, b) => a + f(b), 0), near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 1e-9);
      ok(near(sum((b) => b.earns), l.revenue.total), `${what}: ${all.length} provinces bring ${bn(sum((b) => b.earns))} a year, the treasury books ${bn(l.revenue.total)}`);
      ok(near(sum((b) => b.output), l.gdp) && near(sum((b) => b.works), l.spending.infrastructure) && near(sum((b) => b.resources), l.revenue.resource), `...and what they make (${bn(l.gdp)}), their works (${bn(l.spending.infrastructure)}) and royalties too`);
    };
    for (const n of ['EST', 'PAK', 'USA']) { freshCampaign(n); useEconomyStore.getState().recompute(); adds(n); }
    // built on, with a road, a building and a landmark's visitors; and some of a neighbour's land taken
    freshCampaign('PAK'); const mine = settled('PAK').sort((a, b) => shareOf(b).output - shareOf(a).output), pid = mine[3];
    useSimStore.setState({ gameHours: 400 * DAY }); stand('PAK', pid, 'IND-01'); stand('PAK', mine[5], 'LIF-01'); publish(400 * DAY);
    const had = bookOf(pid).built; useEconomyStore.setState((s) => ({ built: { ...s.built, [pid]: { industry: 2 } } }));
    const theirs = settled('IND').sort((a, b) => shareOf(b).output - shareOf(a).output)[8], was = wouldEarn(theirs); useUnitStore.setState((s) => ({ control: { ...s.control, [theirs]: 'PAK' } }));
    const lost = mine[1]; useUnitStore.setState((s) => ({ control: { ...s.control, [lost]: 'IND' } }));
    publish(401 * DAY); useOccupation.setState((s) => ({ ...s })); useEconomyStore.getState().recompute(); adds('after building, taking and losing ground');
    ok(bookOf(pid).built > had, `what was built shows on its own province (${bn(bookOf(pid).built)} a year)`); ok(bookOf(lost).earns === 0, 'ground an enemy holds brings us nothing');
    const b = bookOf(theirs); ok(b.earns > 0 && b.earns < was.ours * 0.6 && b.earns > was.taken * 0.4, `taken ground brings ${bn(b.earns)} a year, as its own card said (${bn(was.taken)} at once, ${bn(was.ours)} as ours)`);
  });

  run('real: provinces 2. of two alike, the one with a road, a school and a factory is clearly ahead after ten years, and its card says why', () => {
    freshCampaign('PAK'); const all = settled('PAK').filter((p) => W().provinces.get(p)!.data.population > 3e5);
    let a = 0, b = 0, least = Infinity; // the two that push alike and are about as rich
    const own = new Map(all.map((p) => [p, growthOfProvince(p).own]));
    for (const x of all) for (const y of all) if (x < y && !neighbours(x).includes(y)) { const d = Math.abs(own.get(x)! - own.get(y)!) + Math.abs(Math.log(peopleOf(x) / peopleOf(y))) * 0.3; if (d < least) { least = d; a = x; b = y; } }
    const name = (p: number) => W().provinces.get(p)!.name, from = { a: outputOfProvince(a), b: outputOfProvince(b) };
    stand('PAK', a, 'LIF-01'); stand('PAK', a, 'IND-01', 1); useRoadStore.setState((s) => ({ links: { ...s.links, [[a, neighbours(a).find((q) => !W().provinces.get(q)!.isSea)!].sort((p, q) => p - q).join('|')]: 1 as never } })); publish(0);
    const says = growthOfProvince(a).pushes.map((x) => x.says); run_(10);
    const times = (outputOfProvince(a) / from.a) / (outputOfProvince(b) / from.b);
    ok(times > 1.05, `${name(a)} was built up, ${name(b)} was not: ten years on it makes ${((times - 1) * 100).toFixed(0)}% more against the other than it did`);
    ok(['Schools', 'New roads to its neighbours', 'Jobs in what was built here'].every((x) => says.includes(x)), `and its card names all three: ${says.join(', ')}`);
    ok(peopleOf(a) / W().provinces.get(a)!.data.population > peopleOf(b) / W().provinces.get(b)!.data.population, 'people moved to where the work is');
  });

  run('real: provinces 2b. every province has births of its own, a hospital and a school raise them, and the country is their sum', () => {
    freshCampaign('PAK'); const all = settled('PAK'), a = all.find((p) => { const n = W().provinces.get(p)!.data.population; return n > 1e6 && n < 2e6; })!, was = growthOfProvince(a), people = populationNow('PAK');
    stand('PAK', a, 'CIV-01'); stand('PAK', a, 'LIF-01'); publish(0); const now = growthOfProvince(a);
    ok(now.births > was.births + 0.3 && now.birthWhy.some((x) => x.says === 'Hospitals') && now.birthWhy.some((x) => x.says === 'Schools'), `births less deaths go from ${was.births.toFixed(2)} to ${now.births.toFixed(2)} in a hundred a year`);
    const alone = populationFactor('PAK', 6); run_(6); const sum = all.reduce((t, p) => t + peopleOf(p), 0), real = populationNow('PAK');
    ok(Math.abs(sum / real - 1) < 0.002, `the provinces add up to the header: ${(sum / 1e6).toFixed(1)} and ${(real / 1e6).toFixed(1)} million`); ok(Math.abs(real / (people * alone) - 1) > 1e-6, 'and what they do moves the country');
  });

  run('real: provinces 2c. people move inside a country to where a person earns more; the poorest places empty, nobody crosses a border, and the page says who, where and why', () => {
    freshCampaign('PAK'); for (const n of ['PAK', 'IND', 'USA']) { const l = settled(n).map((p) => ({ p, m: movingOf(p), g: growthOfProvince(p), n: peopleOf(p) })), net = l.reduce((t, x) => t + x.m.net, 0), all = l.reduce((t, x) => t + Math.abs(x.m.net), 0);
      ok(all > 0 && Math.abs(net) < all * 0.001, `${n}: as many come as leave (${Math.round(all / 2)} a turn)`); ok(l.some((x) => x.g.people < 0), `${n}: ${l.filter((x) => x.g.people < 0).length} of ${l.length} provinces lose people`);
      ok(l.every((x) => x.m.with.every((q) => W().provinces.get(q.pid)!.nationId === n && q.pid !== x.p && Number.isFinite(q.n))), 'only inside the country'); const out = l.filter((x) => x.m.net < 0), poor = l.filter((x) => x.g.draw < 0); ok(out.filter((x) => x.g.draw < 0).length > out.length * 0.7 && poor.length > 0, 'most who leave, leave poorer places');
      ok(out.every((x) => x.m.with.length > 0), 'everybody who leaves goes somewhere'); ok(out.filter((x) => x.m.keep.length > 0).length > out.length * 0.9, 'and it says what would keep them'); }
    const l = settled('PAK').sort((x, y) => growthOfProvince(x).people - growthOfProvince(y).people), low = l[0], top = l[l.length - 1], had = [peopleOf(low), peopleOf(top)]; run_(5);
    ok(peopleOf(low) < had[0] && peopleOf(top) > had[1], `five years on ${W().provinces.get(low)!.name} has ${Math.round((100 * peopleOf(low)) / had[0])}% of its people and ${W().provinces.get(top)!.name} ${Math.round((100 * peopleOf(top)) / had[1])}%`);
  });

  run('real: provinces 3. thirty years in ten countries: nothing explodes and nothing dies out, and the parts stay the whole', () => {
    freshCampaign('PAK'); const who = ['PAK', 'USA', 'CHN', 'RWA', 'DEU', 'BRA', 'EGY', 'NGA', 'JPN', 'EST'], pids = who.map(settled); let slow = 0;
    for (let d = 0; d <= 30 * 364; d++) { const h = d * DAY; useSimStore.setState({ gameHours: h }); const t = performance.now(); provincesDay(h); if (d > 14) slow = Math.max(slow, performance.now() - t); }
    who.forEach((n, i) => {
      const at = pids[i].map((p) => aheadOf(p)), lo = Math.min(...at.map((x) => x.output)), hi = Math.max(...at.map((x) => x.output)), few = Math.min(...at.map((x) => x.people)), sum = pids[i].reduce((x, p) => x + shareOf(p).output, 0);
      ok(lo > 0.5 && hi < 2.2 && few > 0.6 && Math.abs(sum - 1) < 1e-6, `${n}: from ${lo.toFixed(2)} to ${hi.toFixed(2)} times its first share, people never under ${few.toFixed(2)}`);
    });
    ok(new Set(pids[0].map((p) => aheadOf(p).output.toFixed(2))).size > 10, 'and they do differ'); ok(slow < 60, `the slowest day of it took ${slow.toFixed(0)} ms`);
    const p = pids[0][7], was = [aheadOf(p).output, peopleOf(p), growthOfProvince(p).rate]; flushDeferred(); const raw = localStorage.getItem('aetherion-provinces')!; useProvinceLife.setState({ week: -1, data: '' }); const gone = aheadOf(p).output;
    flushDeferred(); localStorage.setItem('aetherion-provinces', raw); (useProvinceLife as unknown as { persist: { rehydrate: () => unknown } }).persist.rehydrate();
    ok(gone === 1 && [aheadOf(p).output, peopleOf(p), growthOfProvince(p).rate].every((x, i) => Math.abs(x - was[i]) < 1e-9 * Math.abs(was[i]) + 1e-12), 'a loaded game has the same numbers');
  });

  run('real: advice 1. every province names its best next step, for the whole country at once, and nothing starts without a yes', () => {
    for (const n of ['USA', 'PAK', 'RWA']) {
      freshCampaign(n); useEconomyStore.getState().recompute(); const t = performance.now(); while (!lookFurther(8)); const { steps, of } = useAllSteps.getState(), ms = performance.now() - t;
      ok(steps.length > of * 0.5 && steps.every((s) => s.why && s.text && s.worth > 0 && s.cost >= 0), `${n}: ${steps.length} steps for ${of} provinces in ${ms.toFixed(0)} ms, best: ${steps[0].text} (${W().provinces.get(steps[0].pid)!.name})`);
      ok(new Set(steps.filter((s) => s.id.startsWith('road:')).map((s) => s.id.split(':').slice(1).sort().join('|'))).size === steps.filter((s) => s.id.startsWith('road:')).length, 'no road is asked for from both ends');
    }
    freshCampaign('PAK'); useEconomyStore.getState().recompute(); while (!lookFurther(1e3)); const begun = () => Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === 'PAK' && s.cost > 0 && !s.seed).length + useRoadStore.getState().projects.length + useEconomyStore.getState().projects.length;
    const had = begun(), purse = useSimStore.getState().treasury; for (let d = 1; d < 30; d++) useSimStore.setState({ gameHours: d * DAY }); ok(begun() === had && useSimStore.getState().treasury === purse, 'read, left alone, and a month later nothing has been begun');
    useSimStore.setState({ gameHours: 0 }); const pick = within(useAllSteps.getState().steps, purse / 4), sum = pick.reduce((a, s) => a + s.cost, 0), r = sayYes(pick);
    ok(pick.length > 5 && sum <= purse / 4 && r.done >= pick.length * 0.8 && Math.abs(purse - useSimStore.getState().treasury + owed('PAK') - r.spent) < 1 + r.spent * 1e-6 && purse - useSimStore.getState().treasury < r.spent / 2, `one yes to ${pick.length} steps begins ${r.done} for ${bn(r.spent)}, within the quarter of the purse it was given`);
    ok(begun() - had === r.done, 'each is a work of ours like any other'); ok(useAllSteps.getState().steps.every((s) => !pick.some((q) => q.id === s.id)), 'and they are not asked for again');
  });

  run('real: advice 2. what a step promises is what the treasury gets', () => {
    const rate = () => useEconomyStore.getState().ledger!.balance, L = (n: string) => settled(n).sort((a, b) => shareOf(b).output - shareOf(a).output);
    for (const [n, at] of [['PAK', 0], ['USA', 2], ['EST', 0]] as const) for (const kind of ['slot:', 'road:'] as const) {
      freshCampaign(n); useSimStore.setState({ treasury: 1e13, gameHours: 200 * DAY }); useEconomyStore.getState().recompute(); const pid = L(n)[at], s = stepsFor(pid, 9).find((x) => x.id.startsWith(kind)); if (!s) continue;
      const was = rate(); if (kind === 'road:') { const [, a, b] = s.id.split(':'); useRoadStore.setState((x) => ({ links: { ...x.links, [[Number(a), Number(b)].sort((p, q) => p - q).join('|')]: { tier: 1, since: -9e4, cost: s.cost, nation: n } as never } })); }
      else { const slot = s.id.split(':')[1]; useEconomyStore.setState((x) => ({ built: { ...x.built, [pid]: { [slot]: 1 } } })); }
      useEconomyStore.getState().recompute(); const got = rate() - was;
      ok(Math.abs(got - s.gain) < Math.abs(s.gain) * 0.15, `${n}, ${s.text.toLowerCase()} in ${W().provinces.get(pid)!.name}: promised ${(s.gain / 1e6).toFixed(1)}M a year for ${(s.cost / 1e6).toFixed(0)}M, the books gain ${(got / 1e6).toFixed(1)}M`);
      ok(s.cost / s.gain > 1.5, `...and no work pays for itself in under a year and a half (${(s.cost / s.gain).toFixed(1)} years)`);
    }
  });

  /* ---- the country is the difficulty (16), aims (18.2), glory (18.3) ---- */
  const support = (n: string) => legitimacyOf(useRegimeStore.getState().factsFor(n, useSimStore.getState().gameHours)), spare = () => { const l = useEconomyStore.getState().ledger; return Math.max(0, freePurse() - (l?.spending.total ?? 0) / 12); };
  run('real: start 1. ten countries played the same simple way are as hard as their cards say, and each has a way forward in its first ten turns', () => {
    const seen = ['USA', 'BRA', 'DEU', 'CHN', 'FRA', 'IND', 'EST', 'EGY', 'PAK', 'RWA'].map((n) => {
      freshCampaign(n); const card = startCard(n)!; let spent = 0, done = 0, low = 100;
      play((12 * 7) / 360, (d) => { if (d % 7 !== 1) return; low = Math.min(low, support(n)); if (d % 14 !== 1) return; while (!lookFurther(1e3)); const r = sayYes(within(useAllSteps.getState().steps, spare() / 2)); spent += r.spent; done += r.done; });
      const friends = free().filter((x) => x !== n && inDefencePact(n, x)), mine = Math.max(1e-9, forcesOf(n).total + 0.1 * friends.reduce((t, x) => t + forcesOf(x).total, 0)), D = useDiplomacyStore.getState(), over = Math.max(0, ...free().filter((x) => x !== n && sharesBorder(n, x) && !inDefencePact(n, x) && (isRival(n, x) || D.opinionOf(x, n) < 25)).map((x) => Math.log10(forcesOf(x).total / mine)));
      ok(done > 0 && spare() > 0 && support(n) > 25, `${n}: ${done} works begun in twelve weeks, money left, ${Math.round(support(n))} of 100 behind it`);
      return { n, card, room: spent + spare(), over: Math.min(2, over), low };
    });
    // what the play itself showed: the money a player could move, the strongest neighbour who does not like us (beside what we have, and the tenth that sworn friends send at first), the lowest support
    const top = Math.max(...seen.map((x) => x.room)), hard = (x: (typeof seen)[number]) => 1.1 * Math.log10(top / x.room) + x.over + Math.max(0, 60 - x.low) / 25;
    const played = [...seen].sort((a, b) => hard(a) - hard(b)), told = [...seen].sort((a, b) => a.card.points - b.card.points), off = seen.reduce((t, x) => t + (played.indexOf(x) - told.indexOf(x)) ** 2, 0), rank = 1 - (6 * off) / (10 * 99);
    ok(rank >= 0.85, `card ${told.map((x) => `${x.n} ${x.card.points.toFixed(1)}`).join(', ')}; played ${played.map((x) => `${x.n} ${hard(x).toFixed(1)}`).join(', ')}: they agree by ${rank.toFixed(2)}`);
    for (const a of seen) for (const b of seen) if (b.card.points - a.card.points > 1.5) ok(hard(b) > hard(a), `${b.n} is harder than ${a.n}, on the card and in play`);
  });
  run('real: start 2. the six suggested go from the easiest to the hardest, and every card says why', () => {
    freshCampaign('USA'); const p = RECOMMENDED.map((r) => startCard(r.id)!.points); ok(p.every((x, i) => i === 0 || x >= p[i - 1]), RECOMMENDED.map((r, i) => `${r.id} ${p[i].toFixed(1)}`).join(', '));
    const cards = free().filter((n) => !hasNoGovernment(n)).map((n) => [n, startCard(n)] as const); ok(cards.every(([, c]) => !c || (/^[A-Z].{8,}[.]$/.test(c.why) && !/undefined|NaN|\bnull\b/.test(c.why))), `${cards.length} countries say why in a sentence`);
    ok(!/little money/.test(startCard('DEU')!.why + startCard('CHE')!.why) && !/United States/.test(startCard('CAN')!.why), 'nobody calls Germany poor, or America a danger to Canada');
  });
  run('real: aims 1. every country sets out to do three to five things that fit it, and none is done on the first day', () => {
    freshCampaign('USA'); const all = free().filter((n) => !hasNoGovernment(n)); const wrong = all.filter((n) => { const a = aimsFor(n); return a.length < AIM.least || a.length > AIM.most; }); ok(!wrong.length, `${all.length} countries${wrong.length ? `, but not ${wrong.join()}` : ''}`);
    ok(Object.keys(AIMS).length >= 60, `${Object.keys(AIMS).length} have aims written for them`);
    for (const n of ['USA', 'IND', 'PAK', 'RWA', 'EST', 'UKR', 'GRC', 'KAZ', 'BOL', 'NPL', 'CHE', 'MLI']) { freshCampaign(n); useEconomyStore.getState().recompute(); const a = aimsNow(); ok(a.length >= AIM.least && a.every((x) => !x.done && x.progress < 1 && x.stands.length > 5), `${n}: ${a.map((x) => `${x.says} (${Math.round(x.progress * 100)}%)`).join('; ')}`); }
  });
  run('real: aims 2. an aim reached is told once, lifts our name and our support, and is still reached after a save', () => {
    freshCampaign('PAK'); useEconomyStore.getState().recompute(); aimsNow(); const D = useDiplomacyStore.getState(), was = support('PAK'); D.applyDelta('IND', 'PAK', 200); D.applyDelta('PAK', 'IND', 200);
    const told = () => useNotificationStore.getState().log.filter((x) => /^We did it/.test(x.headline)).length, k = told(); aimsWeek(8 * DAY); ok(told() === k + 1 && aimsNow().filter((x) => x.done).length === 1, 'peace with India is told'); ok(support('PAK') > was, 'the people are proud of it');
    aimsWeek(16 * DAY); aimsWeek(24 * DAY); ok(told() === k + 1, 'and told once'); flushDeferred(); const kept = JSON.stringify(useAims.getState().aims); void useAims.persist.rehydrate(); ok(JSON.stringify(useAims.getState().aims) === kept && /"done":/.test(kept), 'it is in the save');
  });
  run('real: glory 1. a small poor country that rose has more glory than a great one that stood still', () => {
    const richer = (n: string, by: number) => { freshCampaign(n); useEconomyStore.getState().recompute(); aimsNow(); const l = useEconomyStore.getState().ledger!; useEconomyStore.setState({ ledger: { ...l, gdp: l.gdp * by } }); useSimStore.setState({ gameHours: 9 * 365 * DAY }); return gloryOf(n); };
    const still = richer('USA', 1), rose = richer('RWA', 2.4), rank = rankOfEconomy('RWA'); ok(rose.total > still.total + 10, `Rwanda, earning 2.4 times as much and now number ${rank}: ${rose.total}; America, unchanged: ${still.total}`); ok(rose.parts.length === 5 && rose.parts.every((x) => x.points >= 0 && x.points <= x.of && x.says), rose.parts.map((x) => `${x.label} ${x.points}/${x.of}`).join(', '));
  });
}
