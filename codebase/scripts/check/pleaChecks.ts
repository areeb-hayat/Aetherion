/** What places ask for (docs/SPEC_DOMINATION.md 14.1): only what is really missing there, never more than three at once; a kept word pays for years, a broken one is remembered next door. */
import { peoples } from '@/sim/peoples';
import { poolOf } from '@/store/manpower';
import { actsAt } from '@/store/peoples';
import { HOME } from '@/config/home';
import { LACKS, PLEA } from '@/config/placeNeeds';
import { startBlock, useBuildingStore } from '@/store/buildings';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useHome } from '@/store/home';
import { beginPlea, lacksAt, mindOf, noHolds, placeName, pleaViews, pleasWeek, promisePlea, refusePlea, worstLacks } from '@/store/placeNeeds';
import { usePleas, type Plea } from '@/store/pleaState';
import { usePoliticsStore } from '@/store/politicsStore';
import { enginesOf, peopleOf } from '@/store/provinceLife';
import { useSimStore } from '@/store/simStore';
import { neighbours } from '@/sim/graph';
import { provincesOf, useWorldStore } from '@/store/worldStore';

interface Kit { run(name: string, f: () => void): void; ok(c: boolean, what: string): void; freshCampaign(n: string): void; play(years: number, onDay?: (d: number) => void): unknown }
const WEEK = 168, WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|[A-Z]{3}-\d/;
export function pleaChecks({ run, ok, freshCampaign, play }: Kit): void {
  const S = () => usePleas.getState(), hours = () => useSimStore.getState().gameHours, step = (n = 1) => { for (let i = 0; i < n; i++) { useSimStore.setState({ gameHours: hours() + WEEK }); pleasWeek(hours()); } };
  /** The worst lack of the country with a building behind it, on the table. */
  const ask = (n: string): Plea => { freshCampaign(n); useSimStore.setState({ gameHours: WEEK, treasury: 5e11 }); const l = [...worstLacks().values()].filter((x) => x.code && x.id !== 'repair' && startBlock(x.code, x.pid, n) === null).sort((a, b) => peopleOf(b.pid) - peopleOf(a.pid))[0], p: Plea = { id: 'P1', pid: l.pid, lack: l.id, code: l.code, at: hours(), until: hours() + PLEA.stands * WEEK }; usePleas.setState({ list: [p], seq: 1, last: 9999, week: 1 }); return p; };
  const finish = (p: Plea) => useBuildingStore.setState((s) => ({ sites: { ...s.sites, [p.pid]: (s.sites[p.pid] ?? []).map((x) => (x.code === p.code ? { ...x, doneAt: hours() } : x)) } }));

  run('pleas: 1. a place asks for what it lacks and could have, in plain words, and not everywhere for the same', () => {
    for (const n of ['PAK', 'NGA', 'DEU', 'BRA', 'CHE']) {
      freshCampaign(n); useSimStore.setState({ gameHours: WEEK }); const own = provincesOf(n), all = own.flatMap((p) => lacksAt(p, n)), kinds = new Map<string, number>(); for (const l of worstLacks().values()) kinds.set(l.id, (kinds.get(l.id) ?? 0) + 1);
      const top = Math.max(...kinds.values()) / Math.max(1, worstLacks().size), bad = all.find((l) => WORDS.test(l.says) || l.says.length > 200 || (l.id !== 'road' && l.id !== 'repair' && !l.code));
      ok(!bad, bad ? `${placeName(bad.pid)}: ${bad.says}` : `${n}: ${all.length} things missing in ${own.length} provinces`);
      ok(kinds.size >= 3 && (own.length < 25 || top < 0.7), `${n}: first of all ${[...kinds].sort((a, b) => b[1] - a[1]).map(([k, c]) => `${LACKS[k as keyof typeof LACKS].short.toLowerCase()} ${c}`).join(', ')}`);
    }
    freshCampaign('PAK'); useSimStore.setState({ gameHours: WEEK, treasury: 5e11 }); const l = [...worstLacks().values()].find((x) => x.id === 'hospital')!; const before = l.size; useBuildingStore.setState((s) => ({ sites: { ...s.sites, [l.pid]: [...(s.sites[l.pid] ?? []), ...Array.from({ length: 40 }, (_, i) => ({ id: `${l.pid}:CIV-01#${90 + i}`, code: 'CIV-01', nation: 'PAK', since: 0, doneAt: 0, spent: 1 }) as never)] } }));
    ok(!lacksAt(l.pid).some((x) => x.id === 'hospital'), `${placeName(l.pid)} no longer asks for a hospital once it has enough of them (it lacked ${Math.round(before * 100)} in 100)`);
  });
  run('pleas: 2. a word kept, broken, refused or never given: each is remembered there, and the neighbours hear of a broken one', () => {
    const credit = () => useHome.getState().credit, growth = (pid: number) => enginesOf(pid).reduce((t, x) => t + x.points, 0), anger = (pid: number) => usePoliticsStore.getState().unrestOf(useWorldStore.getState().provinces.get(pid)!);
    let p = ask('PAK'); const c0 = credit(), g0 = growth(p.pid), a0 = anger(p.pid); ok(promisePlea('P1').ok && Math.abs(credit() - c0 - PLEA.given) < 0.01 && pleaViews()[0].promised === true, `${pleaViews()[0].says}: promised`);
    ok(promisePlea('P1').reason === 'Promised already', 'not twice'); const b = beginPlea('P1'); ok(b.ok && pleaViews()[0].started, `it is begun there: ${b.reason ?? 'yes'}`); finish(p); const c1 = credit(); step();
    ok(S().list.length === 0 && S().kept === 1 && mindOf(p.pid) > 0.95 && credit() > c1 + PLEA.kept * 0.9, `kept: ${placeName(p.pid)} stands by us, support ${(credit() - c1).toFixed(1)} up`);
    ok(growth(p.pid) > g0 + PLEA.grows * 0.8 && anger(p.pid) <= a0, `it grows faster (${g0.toFixed(1)} to ${growth(p.pid).toFixed(1)}) and is quieter (${Math.round(a0)} to ${Math.round(anger(p.pid))})`); step(208); ok(Math.abs(mindOf(p.pid)) < 0.05, 'and four years later it is history');
    p = ask('PAK'); promisePlea('P1'); const c2 = credit(), due = S().list[0].until, beside = [...neighbours(p.pid)].find((q) => provincesOf('PAK').includes(q))!; step(Math.ceil((due - hours()) / WEEK)); ok(S().broken === 1 && mindOf(p.pid) < -0.95 && mindOf(beside) < -0.2 && credit() < c2 - 2, `broken: ${placeName(p.pid)} and ${placeName(beside)} hold it against us`);
    p = ask('PAK'); useSimStore.setState({ treasury: 0 }); ok(noHolds('P1', 'money') && !noHolds('P1', 'war'), 'no money is true, a war is not'); const r = refusePlea('P1', 'money'); ok(r.ok && Math.abs(mindOf(p.pid) - PLEA.place.believed) < 0.01, `they believe it: ${r.says}`);
    p = ask('PAK'); const r2 = refusePlea('P1', 'war'); ok(r2.ok && Math.abs(mindOf(p.pid) - PLEA.place.refused) < 0.01, `a tale is a tale: ${r2.says}`);
    p = ask('PAK'); step(PLEA.stands); ok(S().list.length === 0 && Math.abs(mindOf(p.pid) - PLEA.place.lapsed) < 0.02, 'no answer is an answer too');
    p = ask('PAK'); usePleas.setState((s) => ({ list: [0, 1, 2].map((i) => ({ ...s.list[0], id: `P${i}`, pid: provincesOf('PAK')[i] })) })); ok(promisePlea('P0').ok && promisePlea('P1').ok && promisePlea('P2').reason === `We can carry ${HOME.promises} promises at a time`, 'two promises at a time');
  });
  run('pleas: 3. two years of building what places ask for leave a better country than two years of silence', () => {
    const years = process.env.DEEP ? 10 : 2, live = (good: boolean) => {
      freshCampaign('PAK'); const me = playerActor()!; useSimStore.setState({ treasury: 5e10 }); let most = 0, asked = 0, sumUp = 0, turns = 0; const seen = new Set<string>(), what = new Set<string>();
      play(years, (d) => { if (d % 7) return; sumUp += useHome.getState().credit; turns++; const l = pleaViews(); most = Math.max(most, l.length); for (const p of l) { if (!seen.has(p.id)) { seen.add(p.id); asked++; what.add(p.lack); if (WORDS.test(`${p.says} ${p.why} ${p.who}`)) ok(false, `${p.says}: ${p.why}`); } if (good && !p.promised) promisePlea(p.id); if (good && !p.started) beginPlea(p.id); } });
      const own = provincesOf(me), sum = own.reduce((t, p) => t + usePoliticsStore.getState().unrestOf(useWorldStore.getState().provinces.get(p)!), 0) / own.length; return { most, asked, what, credit: sumUp / Math.max(1, turns), anger: sum, kept: S().kept, broken: S().broken, war: Object.keys(useDiplomacyStore.getState().wars).some((k) => k.includes('PAK')) };
    }, a = live(true), b = live(false);
    ok(a.most <= PLEA.open && a.asked >= 4 * years && a.what.size >= 3, `${a.asked} requests in ${years} years, ${[...a.what].map((x) => LACKS[x as keyof typeof LACKS].short.toLowerCase()).join(', ')}; ${a.most} open at most`);
    ok(a.kept >= a.asked * 0.4 && a.kept > a.broken, `${a.kept} kept, ${a.broken} broken`); ok(a.credit > b.credit + 4, `support earned, on average over the time (nothing else was done for anybody, not even in disasters): ${a.credit.toFixed(1)} against ${b.credit.toFixed(1)}`); ok(a.war || b.war || a.anger < b.anger + 1, `unrest: ${a.anger.toFixed(1)} against ${b.anger.toFixed(1)}`);
  });
  run('pleas: 4. a people of its own asks for schools in its language or care for its holy places; granting it ends the asking; a people that wants out sends fewer soldiers', () => {
    freshCampaign('PAK'); const at = provincesOf('PAK').flatMap((p) => lacksAt(p).filter((l) => l.id === 'tongue')); ok(at.length > 0, `${at.length} places ask for schools in their language, e.g. ${at[0]?.says}`); if (!at[0]) return;
    const l = at[0], h = useSimStore.getState().gameHours; usePleas.setState({ list: [{ id: 'T1', pid: l.pid, lack: 'tongue', code: l.code, at: h, until: h + 13 * 168 }] });
    const v = pleaViews(h)[0]; ok(/asks for schools in its own language/.test(v.says) && v.why.length > 20, v.says); ok(promisePlea('T1').ok && beginPlea('T1').ok && 'tongue' in actsAt(l.pid, 'PAK', l.code), 'we gave our word, and granted it');
    ok(!lacksAt(l.pid).some((x) => x.id === 'tongue'), 'they no longer ask'); usePleas.setState({ week: -1 }); pleasWeek(h + 168); ok(!usePleas.getState().list.some((p) => p.id === 'T1') && usePleas.getState().kept === 1, 'and the word is kept');
    const all = peoples.willing('PAK'); ok(all > 0.5 && all <= 1 && poolOf('PAK').cap > 0, `${Math.round(all * 100)} in 100 come when called`); ok(peoples.heart('PAK', 'AFG') < 1 && peoples.heart('PAK', 'IND') > peoples.heart('PAK', 'AFG'), `against Afghanistan ${peoples.heart('PAK', 'AFG').toFixed(2)}, against India ${peoples.heart('PAK', 'IND').toFixed(2)}`);
  });
}
