/** Slice 13f (docs/SPEC_DOMINATION.md 14C): seasons, snow, the harvest, and disasters. Registered from run.ts. */
import { DISASTER, DISASTERS, DISASTER_KINDS } from '@/config/disasters';
import { SNOW } from '@/config/seasons';
import { coolingOf, harvestOf, heatingOf, iceOn, latOfNation, seasonWord, snowIn, snowOn, spotOf, warmthAt } from '@/sim/seasons';
import { cropsLost, helpingAt, marchThrough } from '@/sim/hazards';
import { seasonLeg } from '@/sim/movement';
import { seasonOf } from '@/sim/zoneMove';
import { badWeather } from '@/sim/weather';
import { zonesOf } from '@/sim/zones';
import { computeFlows, STOCK_AT } from '@/sim/stockpiles';
import { useBuildingStore } from '@/store/buildings';
import { useCensus } from '@/store/census';
import { disasterById, landsOf, useDisasters, type Disaster } from '@/store/disasterState';
import { answer, answersTo, begin, calls, disastersWeek, hazardAt, helperFor, wordsOf } from '@/store/disasters';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useHome } from '@/store/home';
import { peopleOf, shareOf } from '@/store/provinceLife';
import { useSimStore } from '@/store/simStore';
import { flowsNow, stockOf, touchStockpiles } from '@/store/stockpiles';
import { goWhyNot, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

export function seasonChecks({ run, ok, freshCampaign }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void }) {
  const W = () => useWorldStore.getState().provinces, D = 24, JAN = 15 * D, APR = 105 * D, JUL = 196 * D, OCT = 288 * D, at = (h: number) => useSimStore.setState({ gameHours: h }), land = (n: string) => provincesOf(n).filter((p) => { const x = W().get(p)!; return !x.isSea && x.data.population > 0; });
  const where = (n: string, t: string) => land(n).filter((p) => W().get(p)!.data.terrain === t), dead = (n: string) => useCensus.getState().dead[`${n}|disaster`] ?? 0;
  const worst = (n: string, kind: Disaster['kind'], h: number) => land(n).map((p) => [p, hazardAt(kind, p, h) * W().get(p)!.data.population] as const).sort((a, b) => b[1] - a[1])[0][0];

  run('seasons: 1. winter lies where it lies in the real world: snow in Siberia and on the heights in January, none in July but on the highest, none in the tropics, and the south turned round', () => {
    freshCampaign('IND'); const t = (lat: number, lon: number, h: number) => warmthAt(lat, lon, h);
    ok(snowOn('TAIGA', t(60, 90, JAN)) > 0.95 && snowOn('TAIGA', t(60, 90, JUL)) === 0, 'Siberia is white in January and green in July'); ok(snowOn('GRASSLAND', t(51, 0, JAN)) < 0.3 && snowOn('GRASSLAND', t(51, 60, JAN)) > 0.9, 'London stays green, the Kazakh steppe does not');
    ok(snowOn('MOUNTAINS', t(34, 75, JAN)) > 0.8 && snowOn('MOUNTAINS', t(34, 75, JUL)) === 0 && snowOn('ALPINE', t(34, 75, JUL)) > 0.4, 'the Himalaya: snow on the slopes in winter, on the peaks always'); ok(snowOn('GRASSLAND', t(19, 73, JAN)) === 0, 'Bombay never sees any');
    ok(snowOn('MOUNTAINS', t(-45, 169, JUL)) > 0.8 && snowOn('MOUNTAINS', t(-45, 169, JAN)) === 0, 'New Zealand has its snow in July'); ok(seasonWord(28, JUL) === 'Summer' && seasonWord(19, JUL) === 'Rainy season' && seasonWord(19, JAN) === 'Dry season' && seasonWord(-35, JUL) === 'Winter' && seasonWord(50, OCT) === 'Autumn', 'each is called by its name');
    const y = 10 * 365.2425 * D; ok(Math.abs(t(50, 60, JAN) - t(50, 60, JAN + y)) < 0.4 && seasonOf(50, JAN + y) === 'winter', 'ten years on, January is still winter');
  });
  run('seasons: 2. snow makes the march long, less so on good roads and for mountain troops, and takes from an attack', () => {
    freshCampaign('IND'); const p = where('IND', 'MOUNTAINS').concat(where('IND', 'HIGHLANDS')).sort((a, b) => snowIn(b, JAN) - snowIn(a, JAN))[0]; ok(snowIn(p, JAN) > 0.5, `${W().get(p)!.name}: ${Math.round(snowIn(p, JAN) * 100)}% snow in January`);
    ok(seasonLeg(p, JAN) > seasonLeg(p, JUL) * 1.5, `the way in takes ${seasonLeg(p, JAN).toFixed(2)} times as long as in summer (${seasonLeg(p, JUL).toFixed(2)})`); ok(seasonLeg(p, JAN, true) < seasonLeg(p, JAN) && seasonLeg(p, JAN, true) > 1, 'mountain troops go faster');
    const seas = [...W().values()].filter((x) => x.isSea), gulf = seas.find((x) => { const s = spotOf(x.centroid); return s.lat > 59 && s.lat < 61 && s.lon > 21 && s.lon < 29; }), bay = seas.find((x) => { const s = spotOf(x.centroid); return s.lat > 10 && s.lat < 18 && s.lon > 82 && s.lon < 92; })!; ok(!gulf || (iceOn(gulf.id, JAN) && !iceOn(gulf.id, JUL)), 'the northern Baltic freezes over and is open in summer'); ok(!iceOn(bay.id, JAN), 'the Bay of Bengal never'); ok(SNOW.fire.high > SNOW.fire.plain, 'and an attack loses more in the heights than on the plain');
  });
  run('seasons: 3. the fields give most in late summer, little in spring, the same over the year; whoever eats every turn needs a store', () => {
    freshCampaign('IND'); for (const n of ['USA', 'RUS', 'ARG', 'IDN', 'IND']) { let sum = 0, warm = 0, cool = 0; for (let d = 0; d < 365; d++) { sum += harvestOf(n, d * D); warm += heatingOf(n, d * D); cool += coolingOf(n, d * D); } ok(Math.abs(sum / 365 - 1) < 0.005 && Math.abs(warm / 365 - 1) < 0.005 && Math.abs(cool / 365 - 1) < 0.005, `${n}: the year's sum is the same`); }
    ok(harvestOf('RUS', JUL + 50 * D) > 1.25 && harvestOf('RUS', APR - 30 * D) < 0.75, 'Russia harvests in September'); ok(harvestOf('ARG', APR - 30 * D) > 1.1, 'Argentina in March'); ok(Math.abs(harvestOf('IDN', JAN) - 1) < 0.03, 'Indonesia all year'); ok(heatingOf('RUS', JAN) > 1.2 && coolingOf('IND', JUL) > 1.01, 'fuel in the cold, Power in the heat');
    const food = (h: number) => { at(h); touchStockpiles(); return flowsNow().get('UKR')!.made[STOCK_AT.FOOD]; }; ok(food(JUL + 50 * D) > food(APR - 30 * D) * 1.5, 'and the stores fill and empty with it'); ok(Math.abs(latOfNation('UKR') - 49) < 3 && spotOf([0, 0]).lat === 0, 'by where the people live');
    freshCampaign('UKR'); const barn = stockOf('UKR', 'FOOD'), f = flowsNow().get('UKR')!, short = Array.from({ length: 26 }, (_, w) => (harvestOf('UKR', 0) - harvestOf('UKR', w * 168)) * 0 + (1 - harvestOf('UKR', w * 168)) * (f.made[STOCK_AT.FOOD] / harvestOf('UKR', 0))).reduce((t, v) => t + Math.max(0, v), 0); ok(barn > short * 0.8, `the barns hold ${barn.toFixed(0)}, winter takes ${short.toFixed(0)}`);
    void computeFlows;
  });
  run('seasons: 4. every disaster comes only in its season and on its ground', () => {
    freshCampaign('IND'); const no = (kind: Disaster['kind'], n: string, h: number) => land(n).every((p) => hazardAt(kind, p, h) === 0), yes = (kind: Disaster['kind'], n: string, h: number) => land(n).some((p) => hazardAt(kind, p, h) > 0.3);
    ok(yes('flood', 'IND', JUL + 10 * D) && no('flood', 'IND', JAN), 'floods in the rains'); ok(land('IND').filter((p) => hazardAt('flood', p, JUL) > 0).every((p) => zonesOf(p).some((z) => z.g.includes('river'))), 'only where a river runs'); ok(yes('storm', 'PHL', 230 * D) && no('storm', 'PHL', 80 * D) && no('storm', 'DEU', 230 * D) && yes('storm', 'BGD', 130 * D), 'storms on warm coasts in their months');
    ok(yes('quake', 'JPN', 0) && yes('quake', 'TUR', 0) && yes('quake', 'CHL', 0) && no('quake', 'POL', 0) && no('quake', 'BRA', 0) && no('quake', 'AUS', 0), 'the ground shakes on the great faults'); ok(yes('volcano', 'ITA', 0) && yes('volcano', 'IDN', 0) && no('volcano', 'FRA', 0), 'and mountains wake where they stand'); ok(yes('blizzard', 'RUS', JAN) && no('blizzard', 'RUS', JUL) && no('blizzard', 'BRA', JAN), 'blizzards in the cold');
    ok(yes('drought', 'IND', JUL - 90 * D) || yes('drought', 'IND', APR + 30 * D), 'droughts in the hot dry months'); ok(no('drought', 'FIN', JUL), 'not in Finland'); ok(yes('slide', 'NPL', JUL) && no('slide', 'NLD', JUL), 'slopes give way where there are slopes'); ok(yes('fever', 'NGA', JUL) && land('CHE').every((p) => hazardAt('fever', p, JUL) < 0.3), 'fevers where people live close and hospitals are few');
  });
  run('seasons: 5. a flood takes from what stands there: people of its zones, their homes, buildings, fields and roads, each counted once; a river wall and shelters take most of it away', () => {
    freshCampaign('IND'); at(JUL); const p = worst('IND', 'flood', JUL), was = peopleOf(p), out = shareOf(p).output, z = zonesOf(p).filter((x) => x.g.includes('river')).map((x) => x.id), d = begin('flood', p, JUL, 1, false)!; ok(!!d.struck && d.zones.every((q) => z.includes(q)), 'only zones on the river stand under water');
    ok(d.dead > 0 && Math.abs(landsOf(d).reduce((t, q) => t + 0 * q, 0) + dead('IND') - d.dead) < 1 && was - peopleOf(p) <= d.dead + 1, `${Math.round(d.dead)} dead, each once`); ok(d.homeless > d.dead && shareOf(p).output < out, `${d.homeless} without a home, and the province makes less`); ok((cropsLost().get(p) ?? 0) > 0.2 && marchThrough(p) === DISASTERS.flood.march, 'fields under water, roads as well'); ok(wordsOf(d).includes('died'), wordsOf(d));
    const zone = d.zones[0], stand = (code: string) => useBuildingStore.setState((s) => ({ seq: s.seq + 1, sites: { ...s.sites, [p]: [...(s.sites[p] ?? []), { id: `${p}:${code}#${s.seq + 1}`, code, pid: p, nation: 'IND', since: 0, doneAt: 0, zone, cost: 1e8, days: 100 } as never] } }));
    freshCampaign('IND'); at(JUL); stand('CIV-10'); stand('CIV-05'); const safe = begin('flood', p, JUL, 1, false)!; ok(safe.dead < d.dead * 0.25 && safe.homeless < d.homeless * 0.25, `behind the wall ${Math.round(safe.dead)} die and ${safe.homeless} lose their homes`);
  });
  run('seasons: 6. what we do counts: people brought out before a storm live, soldiers and bread save more, friends send money, homes rise again, and the brigade stays where it helps', () => {
    freshCampaign('IND'); const h = 130 * D; at(h); const p = worst('IND', 'storm', h), bad = begin('storm', p, h, 1, false)!, n0 = bad.dead + bad.rest; freshCampaign('IND'); at(h); const d = begin('storm', p, h, 1, true)!; ok(!d.struck && !!d.sea && badWeather(p, h) !== undefined, 'it is seen a turn ahead, out at sea');
    ok(answersTo(d).map((a) => a.id).join() === 'leave' && answer(d.id, 'leave').ok, 'people are brought out'); useDisasters.setState({ week: Math.floor(h / 168) }); at(h + 168); disastersWeek(h + 168); const s = disasterById(d.id)!; ok(!!s.struck && s.dead + s.rest < n0 * 0.45, `${Math.round(s.dead + s.rest)} in place of ${Math.round(n0)}`); ok(badWeather(p, h + 168), 'and nothing flies well under it');
    useSimStore.setState({ treasury: 1e13 }); useUnitStore.setState((x) => ({ units: x.units.map((u, i) => (u.nation === 'IND' && u.type === 'INFANTRY' && i % 2 === 0 ? { ...u, location: p, order: undefined } : u)), rev: x.rev + 1 })); const u = helperFor(s)!, credit = () => useHome.getState().credit, c0 = credit(), money = useSimStore.getState().treasury; ok(!!u, 'a brigade stands near');
    ok(answer(d.id, 'army').ok && !!helpingAt(u.id, h + 168 + 1) && !!goWhyNot(u.id, [...land('IND')].find((q) => q !== p)!)?.includes('helps the people'), goWhyNot(u.id, land('IND').find((q) => q !== p)!) ?? 'it could march'); const food = stockOf('IND', 'FOOD'); ok(answer(d.id, 'food').ok && stockOf('IND', 'FOOD') < food, 'bread from our stores'); ok(!answer(d.id, 'food').ok, 'not twice');
    useDiplomacyStore.setState((x) => ({ deltas: { ...x.deltas, 'JPN>IND': 90, 'FRA>IND': 90 }, rev: x.rev + 1 })); ok(answer(d.id, 'ask').ok && useSimStore.getState().treasury > money && (disasterById(d.id)!.helped ?? []).length > 0, 'friends send money'); const o = shareOf(p).output; ok(answer(d.id, 'rebuild').ok && shareOf(p).output > o && !disasterById(d.id)!.homeless, 'homes rise again');
    for (let i = 2; i < 7; i++) { at(h + 168 * i); disastersWeek(h + 168 * i); } ok(!!disasterById(d.id)!.over && credit() > c0 && marchThrough(p) === 1 && !helpingAt(u.id, h + 168 * 6), 'and it is remembered; then the roads are free and the brigade as well');
    freshCampaign('IND'); at(h); const q = begin('storm', p, h, 0, false)!; useDisasters.setState({ week: Math.floor(h / 168) }); const c1 = credit(); for (let i = 1; i < 6; i++) { at(h + 168 * i); disastersWeek(h + 168 * i); } ok(!!disasterById(q.id)!.over && credit() < c1, 'whoever does nothing is blamed');
  });
  run('seasons: 7. seldom, as in life: a large country has one that needs it once in twenty turns or more, a terrible one once in some years; a small quiet one hardly ever', () => {
    freshCampaign('IND'); const count = new Map<string, { n: number; big: number }>(), kinds = new Set<string>(); let peak = 0;
    const years = 6, spent = { all: 0, n: 0 }; for (let w = 4; w < years * 52; w++) { const h = w * 168; useSimStore.setState({ gameHours: h }); useDisasters.setState((s) => ({ week: w - 1, list: s.list.filter((d) => h - d.from < 50 * 168) })); const t0 = performance.now(), had = new Set(useDisasters.getState().list.map((d) => d.id)); disastersWeek(h); const ms = performance.now() - t0; peak = Math.max(peak, ms); spent.all += ms; spent.n++; for (const d of useDisasters.getState().list) if (!had.has(d.id)) { const c = count.get(d.nation) ?? { n: 0, big: 0 }; c.n++; c.big += d.big; count.set(d.nation, c); kinds.add(d.kind); } }
    const every = (n: string) => (years * 52) / Math.max(0.5, count.get(n)?.n ?? 0), big = ['IND', 'CHN', 'USA', 'RUS', 'BRA', 'IDN'], mean = big.reduce((t, n) => t + 1 / every(n), 0) / big.length; ok(1 / mean >= 20 && 1 / mean < 60, `large countries: one in ${(1 / mean).toFixed(0)} turns (${big.map((n) => `${n} ${every(n).toFixed(0)}`).join(', ')})`);
    const all = [...count.values()], share = all.reduce((t, x) => t + x.big, 0) / all.reduce((t, x) => t + x.n, 0); ok(share > 0.07 && share < 0.22, `${Math.round(share * 100)}% of them are terrible`); ok(every('CHE') > 60 && every('IRL') > 60, `Switzerland (one in ${every('CHE').toFixed(0)}) and Ireland (${every('IRL').toFixed(0)}) live quietly`); ok(kinds.size >= 7, [...kinds].join()); ok(calls('JPN', JUL).level > calls('IRL', JUL).level, 'Japan more than Ireland'); ok(spent.all / spent.n < 90, `a turn of it takes ${(spent.all / spent.n).toFixed(1)} ms, ${peak.toFixed(1)} ms at most`); ok(DISASTER_KINDS.length === 9 && DISASTER.odds < 0.05, 'nine kinds');
  });
}
