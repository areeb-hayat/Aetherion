/** docs/SPEC_REALISM.md held to the real rules: small countries and prices (4). Each section would fail again if the old nonsense came back. */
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
    ok(who.every((_, i) => now[i] <= was[i] * 1.15 + 2), `three years: ${who.map((id, i) => `${id} ${was[i]} to ${now[i]}`).join(', ')}`);
  });
}
