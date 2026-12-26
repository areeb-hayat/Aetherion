/** The towns on the living map follow the people and the wealth of their province; and a first discovery takes about as long as a design in a factory. */
import { TECHS } from '@/config/research';
import { greatCities, sizeFrom } from '@/features/living/world/spill';
import { standsIn, watchStands } from '@/features/living/world/stands';
import { cityPeople, zonesOf } from '@/sim/zones';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { useBuildingStore } from '@/store/buildings';
import { researchRate, startResearch, studyTurns, techTree, tickResearch, useResearchStore } from '@/store/research';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { incomeOf, peopleTimes, wealthFrom, wealthOf } from '@/store/townLife';
import { useNotificationStore } from '@/store/notificationStore';
import { flushDeferred } from '@/lib/deferredStorage';
import { useWorldStore } from '@/store/worldStore';

interface Tools { run: (name: string, fn: () => void) => void; ok: (cond: boolean, msg: string) => void; freshCampaign: (id: string) => void }

export function townChecks({ run, ok, freshCampaign }: Tools) {
  const WEEK = 7 * 24, at = (h: number) => useSimStore.setState({ gameHours: h });
  const named = (nation: string, name: string) => [...useWorldStore.getState().provinces.values()].find((p) => p.nationId === nation && p.name === name)!;
  const city = (pid: number) => [...standsIn(pid).values()].find((s) => s.id === 'city');

  run('towns: they look as rich as their province, and grow with its people', () => {
    freshCampaign('BRA'); at(0); const off = watchStands(() => undefined);
    try {
      const big = named('BRA', 'São Paulo'), small = [...useWorldStore.getState().provinces.values()].filter((p) => p.nationId === 'BRA' && !p.isSea && city(p.id)).sort((a, b) => incomeOf(a.id) - incomeOf(b.id))[0];
      ok(wealthOf(big.id) > wealthOf(small.id) + 0.5, `one country, two looks: ${big.name} at $${Math.round(incomeOf(big.id))} a head (${wealthOf(big.id)}), ${small.name} at $${Math.round(incomeOf(small.id))} (${wealthOf(small.id)})`);
      const land = [...useWorldStore.getState().provinces.values()].filter((p) => p.nationId === 'BRA' && !p.isSea && p.data.population > 0), people = land.reduce((n, p) => n + p.data.population, 0), mean = land.reduce((n, p) => n + incomeOf(p.id) * p.data.population, 0) / people, plain = land.reduce((n, p) => n + p.data.economy.resourceOutput, 0);
      ok(mean > 5000 && mean < 20000 && Number.isFinite(plain), `and the country as a whole stays as rich as it is ($${Math.round(mean)} a head)`);
      ok(wealthFrom(0) === 0 && wealthFrom(1000) === 0 && wealthFrom(5000) === 0.5 && wealthFrom(10000) === 1 && wealthFrom(20000) === 1.5 && wealthFrom(9e4) === 2, 'poor, getting by, rich, and the steps between');
      let last = -1, up = true; for (let n = 1000; n < 4e7; n *= 1.3) { const s = sizeFrom(n); if (s < last || s > 9) up = false; last = s; } ok(up && last === 9 && sizeFrom(1000) === 0, 'more people never make a smaller town');

      freshCampaign('IND'); at(0); const town = named('IND', 'Kolkata'), before = city(town.id)!, had = incomeOf(town.id); at(20 * 52 * WEEK); const after = city(town.id)!;
      ok(incomeOf(town.id) > had * 1.3 && after.wealth > before.wealth && peopleTimes(town.id) > 1.1, `twenty years on ${town.name} is richer ($${Math.round(had)} to $${Math.round(incomeOf(town.id))}) and looks it (${before.wealth} to ${after.wealth}), with ${peopleTimes(town.id).toFixed(2)} times the people`);
      at(0); const was = incomeOf(town.id), def = [...BUILDING_BY_CODE.values()].filter((b) => (b.eff.gdp ?? 0) > 0).sort((a, b) => (b.eff.gdp ?? 0) - (a.eff.gdp ?? 0))[0], z = zonesOf(town.id).find((q) => !q.g.includes('urban'))!;
      useBuildingStore.setState((s) => ({ sites: { ...s.sites, [town.id]: [...(s.sites[town.id] ?? []), { id: 'check', code: def.code, nation: 'IND', cost: def.cost, startedAt: -9e4, doneAt: -8e4, zone: z.id } as never] } })); at(10 * 52 * WEEK); const with_ = incomeOf(town.id);
      useBuildingStore.setState((s) => ({ sites: { ...s.sites, [town.id]: (s.sites[town.id] ?? []).filter((x) => (x as { id?: string }).id !== 'check') } })); ok(with_ > incomeOf(town.id) && was > 0, `what is built there makes it richer: a ${def.name.toLowerCase()} lifts $${Math.round(incomeOf(town.id))} to $${Math.round(with_)}`);
    } finally { off(); at(0); }
  });

  run('towns: a great city on a sliver of ground is still a great city', () => {
    freshCampaign('FRA'); at(0); const by = greatCities();
    for (const [nation, name] of [['FRA', 'Paris'], ['IND', 'Kolkata'], ['PHL', 'NCR, City of Manila, First District'], ['SGP', 'DOWNTOWN CORE']] as const) {
      const p = named(nation, name), parts = [...by].filter(([, x]) => x.pid === p.id), own = Math.max(...zonesOf(p.id).map(cityPeople));
      ok(parts.length >= 4 && parts.filter(([, x]) => x.mark).length === 1 && parts.every(([, x]) => x.size === sizeFrom(Math.min(own, p.data.population))), `${name.slice(0, 20)}: ${(own / 1e6).toFixed(1)}M people over ${parts.length} zones, one landmark`);
      ok(parts.every(([id]) => useWorldStore.getState().provinces.get(id >> 4)?.nationId === nation), '...and never over a border');
    }
    const t = performance.now(); useSimStore.setState({ gameHours: 60 * WEEK }); greatCities(); const ms = performance.now() - t; ok(ms < 400, `worked out once a year, in ${ms.toFixed(0)} ms`); at(0);
  });

  run('research: a first discovery takes about as long as a design in a factory, everywhere', () => {
    const design = studyTurns(TECHS.find((t) => t.branch === 'Arms' && t.cost === 150) ?? { ...TECHS[0], cost: 150 }), weeks: Record<string, number> = {};
    for (const n of ['USA', 'IND', 'BRA', 'PAK', 'EST']) { freshCampaign(n); useSessionStore.setState((s) => ({ options: { ...s.options, pace: 'evenings' } })); weeks[n] = (150 / researchRate(n)) * 52; }
    ok(weeks.USA < weeks.IND && weeks.IND < weeks.PAK && weeks.PAK < weeks.EST, `the rich are faster: ${Object.entries(weeks).map(([n, w]) => `${n} ${Math.round(w)}`).join(', ')} weeks`);
    ok(weeks.USA > design * 0.5 && weeks.IND < design * 1.6 && weeks.EST < 60, `a factory needs ${design} for a design of that size, and even the smallest finishes one in about a year`);
    freshCampaign('IND'); at(0); useSessionStore.setState((s) => ({ options: { ...s.options, pace: 'evenings' } })); const first = techTree('IND').filter((t) => t.state === 'available' && !t.at).sort((a, b) => a.cost - b.cost)[0]; ok(startResearch(first.id, 'IND').ok, `India starts on ${first.name}`);
    let n = 0; while (n < 60 && !(useResearchStore.getState().done.IND ?? []).includes(first.id)) { n++; at(n * WEEK); tickResearch(n * WEEK); }
    ok(Math.abs(n - Math.ceil((first.years ?? 0) * 52)) <= 2, `and it is finished when it says: ${n} weeks, ${Math.ceil((first.years ?? 0) * 52)} promised`);
    const said = useNotificationStore.getState().log.find((e) => e.headline === `Research complete: ${first.name}`)?.detail ?? ''; ok(said.length > 0 && !/[A-Z]{2,}-\d|undefined/.test(said), `the news names what it opens: "${said}"`);
    const next = techTree('IND').find((t) => t.state === 'available' && !t.at)!; startResearch(next.id, 'IND'); at((n + 1) * WEEK); tickResearch((n + 1) * WEEK); flushDeferred();
    const points = () => useResearchStore.getState().current.IND?.points ?? -1, before = points(); (useResearchStore as unknown as { persist: { rehydrate: () => unknown } }).persist.rehydrate(); tickResearch((n + 1) * WEEK);
    ok(before > 0 && points() === before, 'loading a game gives no week of research for nothing'); at(0);
  });
}
