/** Conquered land (docs/SPEC_REALISM.md 7): soldiers calm it, three ways make it ours, and it can be let go as a country. */
import { ASSIMILATE, SOLDIERS_CALM, WAYS, type Way } from '@/config/assimilate';
import { domainOfType } from '@/sim/units';
import { nationLedger } from '@/sim/nationLedger';
import { capitalProvinceOf } from '@/sim/territory';
import { neighbours } from '@/sim/graph';
import { isSovereign, isUnfounded, SPARE_COUNTRIES } from '@/sim/sovereignty';
import { statecraft } from '@/sim/statecraftChannel';
import { getNationStat } from '@/features/menu/nationStats';
import { captureCampaign } from '@/lib/saveSlots';
import { flushDeferred } from '@/lib/deferredStorage';
import * as A from '@/store/assimilation';
import { flagKey, useMarks } from '@/store/marks';
import { prestigeOf } from '@/store/prestige';
import * as R from '@/store/release';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { poolOf } from '@/store/manpower';
import { usePoliticsStore } from '@/store/politicsStore';
import { useSimStore } from '@/store/simStore';
import { infamyOf, lordOf, nextTribute, transferByTreaty } from '@/store/statecraft';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { takenShare } from '@/store/zoneHold';
import { useEconomyStore } from '@/store/economyStore';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
const TURN = 168;
const sovereign = () => [...useWorldStore.getState().nations.keys()].filter((n) => isSovereign(n));
export function landChecks({ run, ok, freshCampaign }: Tools) {
  const W = () => useWorldStore.getState(), hours = () => useSimStore.getState().gameHours, U = () => useUnitStore.getState();
  const unrest = (p: number) => usePoliticsStore.getState().unrestOf(W().provinces.get(p)!);
  const later = (turns: number) => { for (let i = 0; i < turns; i++) { useSimStore.setState({ gameHours: hours() + TURN }); A.assimilationWeek(hours()); } };
  /** Ten provinces of Pakistan that came to India by treaty, with nobody's soldiers in them. */
  const won = (): number[] => { const cap = capitalProvinceOf('PAK'), pids = provincesOf('PAK').filter((p) => p !== cap && !W().provinces.get(p)!.isSea && (W().provinces.get(p)!.data.population || 0) > 1e5).slice(0, 10); transferByTreaty('PAK', 'IND', pids, true); useUnitStore.setState((s) => ({ units: s.units.filter((u) => !pids.includes(u.location)) })); return pids; };
  const guard = (pid: number, n: number) => { let k = 0; useUnitStore.setState((s) => ({ units: s.units.map((u) => (k < n && u.nation === 'IND' && u.location !== pid && domainOfType(u.type) === 'land' ? (k++, { ...u, location: pid }) : u)) })); };

  run('real: land 1. a brigade of ours or an ally\'s calms a province, a second a little more, ships and aircraft not at all, at home too', () => {
    freshCampaign('IND');
    const [p] = won(), home = provincesOf('IND').find((x) => !U().units.some((u) => u.location === x) && unrest(x) > 25 && useDiplomacyStore.getState().annexations[x] === undefined)!;
    const none = unrest(p); guard(p, 1); const one = unrest(p); guard(p, 1); const two = unrest(p);
    ok(none - one === SOLDIERS_CALM[0] && one - two === SOLDIERS_CALM[1], `${none} with nobody, ${one} with a brigade, ${two} with two`);
    const h0 = unrest(home); guard(home, 1); ok(unrest(home) < h0, `at home too: ${h0} to ${unrest(home)}`);
    const why: { label: string; points: number }[] = []; usePoliticsStore.getState().unrestOf(W().provinces.get(p)!, why); ok(why.some((x) => x.label === 'Our soldiers stand there' && x.points < 0), 'the list of reasons names them');
    const jet = U().units.find((u) => u.nation === 'IND' && domainOfType(u.type) === 'air')!, q = won()[0]; const before = unrest(q);
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === jet.id ? { ...u, location: q } : u)) })); ok(unrest(q) === before, 'a squadron calms nobody');
  });

  run('real: land 2. each way makes a province ours in about the time it says, at its price, and calms it as it goes', () => {
    const table: string[] = [], at: Record<string, number[]> = {};
    for (const w of WAYS) {
      freshCampaign('IND'); const pids = won(); A.chooseWay(pids, w.id); if (w.id === 'hard') ok(infamyOf('IND') > 0, 'the world takes the hard way ill');
      const mean = () => pids.reduce((n, p) => n + unrest(p), 0) / pids.length, line = [mean()]; let ours: number | null = null;
      for (let y = 1; y <= 8; y++) { later(52); if ([1, 3, 5].includes(y)) line.push(mean()); if (ours === null && pids.every((p) => A.wonOver(p))) ours = y; }
      at[w.id] = line; table.push(`${w.label}: ${line.map((v) => v.toFixed(0)).join(', ')}, all ours after ${ours ?? 'more than 8'} years`);
      ok(ours !== null && Math.abs(ours - w.years) <= 2, `${w.label}: every one ours after ${ours} years, the card says about ${w.years}`);
    }
    ok(at.hard[0] > at.gentle[0] + 15 && at.hard[2] < at.gentle[2] && at.gentle[3] < at.gentle[0] - 15, `unrest at once, after 1, 3 and 5 years. ${table.join('; ')}`);
    ok(WAYS[1].share > WAYS[2].share && WAYS[2].share > WAYS[0].share, 'settling costs most, the gentle way least');
  });

  run('real: land 3. land that is not yet ours at heart gives less: goods, output and soldiers; at the end all of it', () => {
    freshCampaign('IND'); const pids = won(), p = pids[0], s0 = takenShare(p, 'IND'), g0 = nationLedger('IND')!.gdp, m0 = poolOf('IND').cap;
    useEconomyStore.getState().recompute(); const bill = A.settlingBill('IND'); ok(bill > 0, 'the way costs a sum each year');
    ok(Math.abs(s0 - (1 - ASSIMILATE.lost)) < 1e-9, `it gives ${Math.round(s0 * 100)} of 100 at first`);
    A.useAssimilation.setState((s) => ({ land: { ...s.land, ...Object.fromEntries(pids.map((x) => [x, { by: 'IND', way: 'gentle' as Way, done: 1 }])) } }));
    ok(takenShare(p, 'IND') === 1 && nationLedger('IND')!.gdp > g0 && poolOf('IND').cap > m0 && A.settlingBill('IND') === 0, 'once ours it gives everything and costs nothing more');
    ok(useDiplomacyStore.getState().occupationUnrest(p, hours()) === 0, 'and the grudge is gone');
  });

  run('real: land 4. war close by, hunger and cruelty turn it back; soldiers, schools, work and roads speed it', () => {
    freshCampaign('IND'); const pids = won(), p = pids[0], x = () => A.settlingAt(p)!, slow = A.paceOf(p, x()).year; guard(p, 1);
    ok(A.paceOf(p, x()).year > slow, 'a brigade there speeds it');
    A.useAssimilation.setState((s) => ({ land: { ...s.land, [p]: { by: 'IND', way: 'gentle', done: 0.5 } } }));
    usePoliticsStore.setState((s) => ({ resentment: { ...s.resentment, [p]: 40 } })); later(10);
    ok(x().done < 0.5 && A.paceOf(p, x()).harms.includes('They were treated cruelly'), `cruelty takes it back to ${(x().done * 100).toFixed(0)} of 100`);
    usePoliticsStore.setState((s) => ({ resentment: { ...s.resentment, [p]: 0 } }));
    useDiplomacyStore.getState().aiAct('IND', 'PAK', 'declare_war', 'test'); const edge = pids.find((q) => A.paceOf(q, A.settlingAt(q)!).harms.length);
    ok(edge !== undefined && A.paceOf(edge, A.settlingAt(edge)!).year < 0, 'and so does a war at its door');
    A.setStandingWay('settle'); ok(A.settlingLand('IND').every(([, y]) => y.way === 'settle'), 'one choice for all of it');
    A.chooseWay([p], 'gentle'); ok(A.settlingAt(p)!.way === 'gentle' && A.settlingAt(pids[1])!.way === 'settle', 'and another for one place');
    transferByTreaty('IND', 'PAK', [p], true); later(1); ok(A.settlingAt(p) === null && A.useAssimilation.getState().land[p] === undefined, 'given back, nothing is left of it');
  });

  run('real: land 5. conquered land is let go as a country: our vassal, calm at once, with a name and a flag, and it stands again after loading', () => {
    freshCampaign('IND'); const pids = won(), here = R.landAround(pids[0]), cands = R.candidates(here), angry = here.reduce((n, p) => n + unrest(p), 0) / here.length;
    ok(here.length > 1 && here.every((p) => pids.includes(p)), `${here.length} provinces hang together`);
    ok(cands.length > 0 && cands.every((c) => c.name && (c.real || c.design)), `offered: ${cands.map((c) => c.name).join(', ')}`);
    ok(cands.some((c) => c.key.startsWith('old:')), 'one of them once stood there');
    ok(R.releaseWhyNot([here[0], provincesOf('IND').find((p) => !here.some((q) => [...neighbours(q)].includes(p)) && p !== capitalProvinceOf('IND'))!]) !== null && R.releaseWhyNot([capitalProvinceOf('IND')!]) !== null, 'land that does not hang together is refused, and so is our capital');
    const count = sovereign().length, r = R.release(here, { name: 'Sindhudesh', design: cands[0].design }); ok(r.ok, r.reason ?? 'released');
    const id = r.id!, D = useDiplomacyStore.getState, calm = here.reduce((n, p) => n + unrest(p), 0) / here.length;
    ok(W().nations.get(id)?.name === 'Sindhudesh' && W().nations.get(id)!.flag === flagKey(id) && !!useMarks.getState().flags[id] && sovereign().length === count + 1, 'one country more in the world, with its name and flag');
    ok(provincesOf(id).length === here.length && getNationStat(id)!.population > 1e6 && getNationStat(id)!.gdpPerCapita === getNationStat('PAK')!.gdpPerCapita, 'it has its land and its people, as rich as they were');
    ok(lordOf(id) === 'IND' && nextTribute('IND') > 0 && !!statecraft().warBlock(id, 'CHN'), 'it is our vassal: it pays tribute and starts no war');
    ok(calm < angry - 8, `its unrest falls at once: ${angry.toFixed(0)} to ${calm.toFixed(0)}`);
    flushDeferred(); const kept = Object.keys(captureCampaign(localStorage as never)); ok(kept.includes('aetherion-countries') && kept.includes('aetherion-marks'), 'it is in the save');
    // the world as it was shipped, then the save dealt out over it, as on loading
    W().restoreBorders(); ok(provincesOf(id).length === 0, 'the shipped world knows nothing of it'); R.restoreCountries(); D().applyAnnexations();
    ok(provincesOf(id).length === here.length && W().nations.get(id)!.name === 'Sindhudesh', 'and after loading it stands there again');
  });

  run('real: land 6. a country we let go can be set free or taken back in; our own old land costs standing; a new game knows nothing of it', () => {
    freshCampaign('IND'); let here = R.landAround(won()[0]), id = R.release(here, { name: 'Sindhudesh', design: null }).id!;
    ok(!R.takeBackOffer(id).ok && /too short/.test(R.takeBackOffer(id).reason!), R.takeBackOffer(id).reason!);
    useSimStore.setState({ gameHours: hours() + 30 * TURN }); const f0 = infamyOf('IND'), t = R.takeBack(id);
    ok(t.ok && provincesOf(id).length === 0 && here.every((p) => W().provinces.get(p)!.nationId === 'IND') && (t.willing || infamyOf('IND') > f0), `taken back, ${t.willing ? 'and it wanted to' : 'and the world minds'}`);
    ok(isUnfounded(id) && here.every((p) => useDiplomacyStore.getState().annexations[p]?.from === 'PAK'), 'its place in the world is free again, and the land is Pakistan\'s old land');
    id = R.release(here, { name: 'Sindhudesh', design: null }).id!; const p0 = prestigeOf();
    const sf = R.setFree(id), op = useDiplomacyStore.getState().opinionOf(id, 'IND');
    ok(sf.ok && lordOf(id) === null && op > 20 && prestigeOf() > p0, `(${sf.reason ?? ''} ${lordOf(id)} ${op.toFixed(0)} ${p0} ${prestigeOf()}) set free it is nobody's vassal, thinks well of us, and the world thinks better of us`);
    const cap = capitalProvinceOf('IND')!, own = provincesOf('IND').find((p) => p !== cap && useDiplomacyStore.getState().annexations[p] === undefined && (W().provinces.get(p)!.data.population || 0) > 1e6)!, p1 = prestigeOf();
    ok(R.ownCost([own]) > 0 && R.release(R.landAround(own), { name: 'Old Land', design: null }).ok && prestigeOf() < p1, 'letting our own old land go costs standing');
    freshCampaign('IND'); ok(R.useCountries.getState().list.length === 0 && SPARE_COUNTRIES.every((x) => isUnfounded(x) && provincesOf(x).length === 0) && W().provinces.get(own)!.nationId === 'IND', 'a new game starts without them');
  });
}
