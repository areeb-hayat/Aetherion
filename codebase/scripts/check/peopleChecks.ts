/** Slice 13a (docs/SPEC_DOMINATION.md 14B): where people live, what places are called, and that the dead are counted once. Registered from run.ts. */
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { standsAtBase } from '@/store/baseRoom';
import { developmentsAt, useBuildingStore } from '@/store/buildings';
import { usePoliticsStore } from '@/store/politicsStore';
import { shadeAmount, shadeOf } from '@/store/shades';
import { placesOf } from '@/store/sources';
import { stockOf } from '@/store/stockpiles';
import { tearDown, tearOf } from '@/store/tearDown';
import { allZones, isLake, townPeople, zoneById, zoneName, zonesOf } from '@/sim/zones';
import { nationLedger, populationNow } from '@/sim/nationLedger';
import { census } from '@/sim/censusChannel';
import { deadOf, die, fallen, move, outputByZone, peopleByZone, resetCensus, sharesOf, useCensus, zonePeople } from '@/store/census';
import { grossOf, madeIn, peopleOf, shareOf } from '@/store/provinceLife';
import { outputOfProvince } from '@/store/townLife';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { flushDeferred } from '@/lib/deferredStorage';
import { mainZone } from '@/store/zonePlace';

export function peopleChecks({ run, ok, freshCampaign, play }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play?: (years: number) => void }) {
  void play; const W = () => useWorldStore.getState().provinces, near = (a: number, b: number, f = 1e-6) => Math.abs(a - b) <= f * Math.max(1, Math.abs(a), Math.abs(b)), sum = (l: Iterable<number>) => { let n = 0; for (const x of l) n += x; return n; };
  const total = (n: string) => sum(provincesOf(n).filter((p) => !W().get(p)!.isSea).map(peopleOf));

  run('people: 1. every zone holds its own; most live in the town, nobody in a lake, and zones, provinces and country add up', () => {
    freshCampaign('IND'); let town = 0, all = 0, odd = 0, bad = 0;
    for (const p of W().values()) if (!p.isSea && p.data.population > 0 && zonesOf(p.id).length) {
      const by = peopleByZone(p.id); if (!near(sum(by.values()), peopleOf(p.id), 1e-4)) bad++; const inTown = sum([...by].filter(([z]) => zoneById(z)!.g.includes('urban')).map(([, n]) => n)); town += inTown; all += peopleOf(p.id); if (inTown < 0.5 * peopleOf(p.id) && zonesOf(p.id).some((z) => z.g.includes('urban') && !isLake(z))) odd++;
      if ([...by].some(([z, n]) => isLake(zoneById(z)!) && n > 0)) bad++;
    }
    ok(bad === 0, `${bad} provinces whose zones do not add up`); ok(odd === 0 && town / all > 0.58, `${Math.round((100 * town) / all)}% live in towns; ${odd} provinces with fewer than half`);
    for (const n of ['IND', 'USA', 'NGA', 'JPN']) ok(near(total(n), populationNow(n), 0.002), `${n}: ${Math.round(total(n) / 1e4) / 100} million in its provinces, ${Math.round(populationNow(n) / 1e4) / 100} in the header`);
    const pid = provincesOf('IND')[40]; ok(near(sum(outputByZone(pid).values()), outputOfProvince(pid), 1e-6), 'and what the zones make adds up to the province');
  });

  run('people: 2. the dead are gone from their zone, their province and their country, once; those who move are only elsewhere', () => {
    freshCampaign('IND'); resetCensus(); const [a, b] = provincesOf('IND').filter((p) => peopleOf(p) > 1e6), z = mainZone(a), before = { z: zonePeople(z), a: peopleOf(a), b: peopleOf(b), n: populationNow('IND'), made: madeIn(a), all: sum(provincesOf('IND').map((p) => shareOf(p).output)) };
    ok(die(a, 50_000, 'war', z) === 50_000 && near(zonePeople(z), before.z - 50_000) && near(peopleOf(a), before.a - 50_000) && near(populationNow('IND'), before.n - 50_000), 'fifty thousand fewer in all three'); ok(madeIn(a) < before.made && near(sum(provincesOf('IND').map((p) => shareOf(p).output)), before.all, 1e-9), 'the place makes less, and the shares still add up to one');
    ok(deadOf('IND').war === 50_000, 'they are in the count of the dead'); const n = populationNow('IND'); ok(move(a, b, 20_000, z) === 20_000 && near(peopleOf(b), before.b + 20_000) && near(populationNow('IND'), n), 'who moves is counted where he arrives, and the country is as large as before');
    const most = zonePeople(z); ok(near(die(a, 1e12, 'massacre', z), Math.round(most)) && zonePeople(z) < 1 && die(a, 5, 'war', z) === 0, 'nobody dies who does not live there'); const m = populationNow('IND'); fallen('IND', 3000, 5); ok(near(m - populationNow('IND'), 3000, 1e-6) && deadOf('IND').fallen === 3000, 'the fallen are missed at home');
    flushDeferred(); const raw = JSON.parse(localStorage.getItem('aetherion-census')!).state, had = census.lostOf('IND'); useCensus.setState({ gone: {}, dead: {}, rev: 99 }); ok(near(populationNow('IND'), before.n), 'without the list everybody is back'); useCensus.setState(raw); ok(near(census.lostOf('IND'), had), 'a saved game has the same dead'); ok(grossOf(a) > peopleOf(a), 'and it knows how many there would be');
    const first = nationLedger('IND')!.gdp; die(b, peopleOf(b) * 0.9, 'nuclear'); ok(nationLedger('IND')!.gdp < first, 'the country makes less without them');
  });

  run('people: 3. provinces bear the names of their towns, and zones of theirs', () => {
    freshCampaign('PAK'); const all = [...W().values()].filter((p) => !p.isSea && p.nationId), names = new Map<string, number>(); for (const p of all) names.set(`${p.nationId}|${p.name}`, (names.get(`${p.nationId}|${p.name}`) ?? 0) + 1);
    ok([...names.values()].every((n) => n === 1), 'no two of a country are called the same'); const known = all.filter((p) => zonesOf(p.id).some((z) => townPeople(z.id) > 0)), by = known.filter((p) => zonesOf(p.id).some((z) => zoneName(z) && p.name.startsWith(zoneName(z)!))).length;
    ok(by / known.length > 0.8, `${by} of ${known.length} provinces with a town are called after one`); ok([...allZones()].filter((z) => zoneName(z)).length > 30_000, 'zones have names too'); ok(['Karachi', 'Lahore', 'Multan', 'Sukkur'].every((n) => all.some((p) => p.nationId === 'PAK' && p.name === n)), 'the cities everybody knows are there'); void controllerOf; void sharesOf;
  });

  run('people: 4. the map of people and of money: every province and zone in its step, and the figures are the real ones', () => {
    freshCampaign('IND'); for (const id of ['people', 'money'] as const) { const s = shadeOf(id), ours = provincesOf('IND').filter((p) => !W().get(p)!.isSea);
      ok(s.cuts.length === 4 && s.cuts.every((c, i) => !i || c > s.cuts[i - 1]) && s.zoneCuts.length === 4, `${id}: five steps, ${s.cuts.join(', ')}`); ok(ours.every((p) => s.provinces.has(p)), 'no province is left out');
      const big = placesOf(id, 'IND', 1)[0]; ok(s.provinces.get(big.pid) === 4 && near(sum(ours.map((p) => shadeAmount(id, p))), sum(s.amounts.values()), 0.001), 'the greatest is darkest, and the zones add up to the provinces'); }
    ok(placesOf('people', 'IND', 5).some((x) => W().get(x.pid)!.name === 'Mumbai') && peopleOf(placesOf('people', 'IND', 1)[0].pid) < 4e7, 'most live round the great cities, not in a wrong place');
  });

  run('people: 5. anything of ours can be torn down: goods back, jobs gone, anger there; nothing of others, nothing half built, no base with units in it', () => {
    freshCampaign('IND'); const sites = Object.values(useBuildingStore.getState().sites).flat(), s = sites.find((x) => x.nation === 'IND' && x.code === 'IND-04')!, t = tearOf(s.id)!, steel = stockOf('IND', 'STEEL'), angry = usePoliticsStore.getState().unrestOf(W().get(s.pid)!);
    ok(t.ok && t.jobs > 0 && (t.goods.STEEL ?? 0) > 0, `${t.name}: ${t.jobs} jobs, ${JSON.stringify(t.goods)}`); const r = tearDown(s.id); ok(r.ok && !developmentsAt(s.pid).some((x) => x.id === s.id) && near(stockOf('IND', 'STEEL'), steel + t.goods.STEEL!, 1e-4), 'it is gone and its steel is in the store');
    ok(usePoliticsStore.getState().unrestOf(W().get(s.pid)!) > angry, 'people there are angry'); ok(!tearDown(s.id).ok, 'not twice'); const other = sites.find((x) => x.nation === 'PAK')!; ok(!tearDown(other.id).ok, `not theirs: ${tearOf(other.id)?.reason}`);
    const st = useUnitStore.getState(), full = st.installations.find((i) => i.nation === 'IND' && !i.lease && st.units.some((u) => u.nation === 'IND' && u.strength > 0 && standsAtBase(u, i)))!, free = st.installations.find((i) => i.nation === 'IND' && !i.lease && controllerOf(i.province) === 'IND' && !st.units.some((u) => u.nation === 'IND' && u.strength > 0 && standsAtBase(u, i)));
    ok(!tearDown(`base:${full.province}:${full.kind}`).ok, 'a base with units stays'); if (free) ok(tearDown(`base:${free.province}:${free.kind}`).ok && !useUnitStore.getState().installations.some((i) => i.id === free.id), 'an empty one goes');
  });
}
