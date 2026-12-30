/** Slice 13c (docs/SPEC_DOMINATION.md 14B.4 to 14B.7): razing, driving out, founding, naming, and one engine for what the world does about it. Registered from run.ts. */
import { DEEDS, OUTRAGE, RAZE } from '@/config/outrage';
import { zoneName, zoneById } from '@/sim/zones';
import { useCensus, zonePeople } from '@/store/census';
import { developmentsAt } from '@/store/buildings';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { amendsOf, badOf, deedDone, holdersOf, leftOf, mendsOf, mindOf, mindsOf, outrageTurn, payAmends, useOutrage } from '@/store/outrage';
import { folkOf, griefAt, mixOf, topOf } from '@/store/peoples';
import { peopleOf } from '@/store/provinceLife';
import { found, foundOf, freeToSettle, isRazed, namesFor, raze, razeOf, razeTurn, useRaze } from '@/store/raze';
import { useSimStore } from '@/store/simStore';
import { useHome } from '@/store/home';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { capitalProvinceOf } from '@/sim/territory';
import { nameZone } from '@/store/ownNames';
import { useBuildingStore } from '@/store/buildings';

export function deedChecks({ run, ok, freshCampaign }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void }) {
  const W = () => useWorldStore.getState(), now = () => useSimStore.getState().gameHours, lived = (n: string) => provincesOf(n).filter((p) => { const x = W().provinces.get(p)!; return !x.isSea && x.data.population > 500_000 && capitalProvinceOf(n) !== p; });
  const later = (turns: number, each: (h: number) => void) => { for (let i = 0; i < turns; i++) { const h = now() + 168; useSimStore.setState({ gameHours: h }); each(h); } };
  const dead = (n: string) => useCensus.getState().dead[`${n}|massacre`] ?? 0, allOf = (n: string) => provincesOf(n).reduce((t, p) => t + peopleOf(p), 0);

  run('deeds: 1. a town razed is gone with all that stood in it, its people are where the window said, and nobody is counted twice', () => {
    freshCampaign('IND'); const p = lived('IND').find((q) => developmentsAt(q).some((d) => d.id.includes('#')) && razeOf(q, 'move').ok && razeOf(q, 'move').to.length > 1)!, r = razeOf(p, 'move'), was = allOf('IND'), to = r.to.map((x) => peopleOf(x.pid)), mood = useHome.getState().credit;
    const d = raze(p, 'move'), lost = was - allOf('IND'); ok(d.ok && isRazed(r.zone) && zonePeople(r.zone) < r.people * 0.02, `the town of ${r.people} is empty (${zonePeople(r.zone).toFixed(0)} left)`); ok(Math.abs(lost - r.dead) < r.people * 0.01, `only the dead are missing: ${lost.toFixed(0)} of ${r.dead}`);
    ok(r.to.every((x, i) => Math.abs(peopleOf(x.pid) - to[i] - r.gone * x.share) < r.people * 0.03), 'the rest live in the places named'); ok(!developmentsAt(p).some((x) => x.id.includes('#') && x.zone === r.zone), 'nothing stands in the town'); ok(griefAt(p) >= RAZE.grief.move - 1 && useHome.getState().credit < mood, 'they grieve, and it costs support at home');
    ok(!razeOf(p, 'move').ok && !razeOf(capitalProvinceOf('IND')!, 'move').ok, 'not twice, and not our own capital'); freshCampaign('IND'); ok(!isRazed(r.zone) && !useOutrage.getState().list.length, 'a new game knows nothing of it');
  });
  run('deeds: 2. one people driven over the border goes to its kin and changes the mix here and there; the dead of a massacre are counted once', () => {
    freshCampaign('CHN'); const p = lived('CHN').find((q) => topOf(q)?.c === 'Uyghur')!, r = razeOf(p, 'abroad', 'Uyghur'), was = mixOf(p).filter((x) => x.c === 'Uyghur').reduce((t, x) => t + x.share, 0), to = r.to[0]?.pid, there = to === undefined ? 0 : mixOf(to).filter((x) => x.c === 'Uyghur').reduce((t, x) => t + x.share, 0);
    ok(r.ok && !!to && W().provinces.get(to)!.nationId !== 'CHN', `they go to ${W().nations.get(W().provinces.get(to)?.nationId ?? '')?.name}`); raze(p, 'abroad', 'Uyghur'); const left = mixOf(p).filter((x) => x.c === 'Uyghur').reduce((t, x) => t + x.share, 0), now_ = mixOf(to).filter((x) => x.c === 'Uyghur').reduce((t, x) => t + x.share, 0);
    ok(left < was * 0.1 && now_ > there, `their share falls from ${(was * 100).toFixed(0)}% to ${(left * 100).toFixed(0)}% and rises there from ${(there * 100).toFixed(1)}% to ${(now_ * 100).toFixed(1)}%`);
    freshCampaign('CHN'); const k = razeOf(p, 'kill', 'Uyghur'), all = peopleOf(p); raze(p, 'kill', 'Uyghur'); ok(Math.abs(dead('CHN') - k.dead) < 2 && Math.abs(all - peopleOf(p) - k.dead - k.gone) < k.people * 0.02, `${k.dead} dead, counted once (${dead('CHN')})`); ok(k.kind === 'massacre' && k.minds.length > r.minds.length, `killing is judged harder than driving out: ${k.minds.length} countries against ${r.minds.length}`);
  });
  run('deeds: 3. each government weighs it: kin and enemies mind, friends and the fearful look away, the harsh shrug', () => {
    freshCampaign('IND'); const c = { by: 'IND', kind: 'massacre' as const, on: null, c: 'Kashmiri', f: 'hanafi', n: 800_000 }, all = mindsOf(c), pak = mindOf('PAK', c), rus = mindOf('RUS', c), nor = mindOf('NOR', c);
    ok(pak.points > nor.points && nor.points > rus.points, `Pakistan ${pak.points}, Norway ${nor.points}, Russia ${rus.points}`); ok(all.every((m) => Math.abs(m.points - m.parts.reduce((t, x) => t + x.points, 0)) < 4), 'the reasons add up to the mind'); const does = (k: string) => all.filter((m) => m.does === k).length;
    ok(does('embargo') > 0 && does('sanctions') > 0 && does('words') > does('embargo'), `${does('words')} speak, ${does('sanctions')} put on sanctions, ${does('embargo')} stop trade`); const mild = mindsOf({ ...c, kind: 'raze', n: 60_000 }); ok(!mild.some((m) => m.does === 'embargo') && mild.length < all.length, `a small town razed at home: ${mild.length} say a word`);
    ok(badOf({ kind: 'drive', n: 1e6, on: 'PAK' }) > badOf({ kind: 'drive', n: 1e6, on: null }) && badOf({ kind: 'drive', n: 1e6, on: null }) > badOf({ kind: 'drive', n: 1e4, on: null }), 'worse on another\'s land, and worse the more it strikes');
    useDiplomacyStore.setState((s) => ({ deltas: { ...s.deltas, 'NOR>IND': 90 }, rev: s.rev + 1 })); ok(mindOf('NOR', c).points < nor.points, 'a friend is slower to act');
  });
  run('deeds: 4. it comes in waves, words first; it costs trade; it ends when it is mended or forgotten', () => {
    freshCampaign('IND'); const p = lived('IND').find((q) => topOf(q)?.c === 'Kashmiri') ?? lived('IND')[3]; outrageTurn(now()); const d = deedDone({ by: 'IND', kind: 'massacre', on: null, c: topOf(p)!.c, f: topOf(p)!.f, n: 900_000, dead: 600_000, pid: p }), W_ = OUTRAGE.wave, acts = () => holdersOf('IND').length;
    later(1, outrageTurn); const words = Object.keys(useOutrage.getState().list[0].held).length; ok(words > 8 && acts() === 0, `${words} speak first, nobody acts yet`); later(W_.first - 1, outrageTurn); const first = acts(); later(W_.rest + 6, outrageTurn); const then = acts(); ok(first > 0 && then > first, `${first} act first, ${then} in the end`);
    ok(holdersOf('IND').every((x) => useDiplomacyStore.getState().sanctions[`${x.who}>IND`]?.length), 'what the page says is what the trade knows'); ok(leftOf(useOutrage.getState().list[0]) < 1 && mendsOf(d).length === 2, 'it fades, and there are ways to mend it');
    useSimStore.setState({ treasury: 1e13 }); const cost = amendsOf(d); ok(payAmends(d.id).ok && Math.abs(1e13 - useSimStore.getState().treasury - cost) < 1 && !payAmends(d.id).ok, 'it is paid for once'); later(5, outrageTurn); const paid = acts(); ok(paid < then, `once paid for, ${paid} still hold out`);
    useSimStore.setState({ gameHours: now() + 8640 * DEEDS.massacre.years }); later(2, outrageTurn); ok(acts() === 0 && !useOutrage.getState().list.length, 'in the end it is forgotten'); ok(!Object.entries(useDiplomacyStore.getState().sanctions).some(([k, l]) => k.endsWith('>IND') && l.length && words > 0 && holdersOf('IND').some((x) => k.startsWith(x.who))), 'and nobody holds anything over it');
  });
  run('deeds: 5. a new town: people from a place of ours, a name of our own, on free ground or on the ruins, and a crime on taken land', () => {
    freshCampaign('IND'); const p = lived('IND').find((q) => freeToSettle(q, 'IND').length > 0 && razeOf(q, 'move').ok)!, from = lived('IND').find((q) => q !== p && topOf(q)?.c !== topOf(p)?.c && peopleOf(q) > 2e6)!, z = freeToSettle(p, 'IND')[0].id, names = namesFor('IND', z); useSimStore.setState({ treasury: 1e13 });
    ok(names.length === 4 && new Set(names).size === 4 && names.every((n) => /^[A-Z]/.test(n)) && namesFor('JPN', z)[0] !== names[0], `names in our own tongue: ${names.join(' ')}`); ok(!foundOf(z, from, 100).ok && !foundOf(z, p, 20_000).ok && !foundOf(z, from, 1e8).ok, 'not with too few, too many, or its own people');
    const built = (n: number) => { const id = Object.keys(useRaze.getState().coming)[0]; useBuildingStore.setState((s) => ({ sites: { ...s.sites, [p]: s.sites[p].map((x) => (x.id === id ? { ...x, doneAt: now() } : x)) } })); later(n, razeTurn); }, had = zonePeople(z), src = peopleOf(from), share = mixOf(p).find((x) => x.c === topOf(from)!.c)?.share ?? 0;
    razeTurn(now()); const r = found(z, from, 40_000, names[0]); ok(r.ok, r.reason ?? 'it is begun'); ok(!foundOf(z, from, 40_000).ok, 'nobody founds it twice'); built(1); ok(zonePeople(z) - had > 38_000 && Math.abs(src - peopleOf(from) - 40_000) < 1200 && zoneName(zoneById(z)!) === names[0], `${zoneName(zoneById(z)!)} has ${Math.round(zonePeople(z) - had)} people, ${Math.round(src - peopleOf(from))} left`); ok((mixOf(p).find((x) => x.c === topOf(from)!.c)?.share ?? 0) > share, 'they brought their people along');
    const ruin = razeOf(p, 'move').zone; raze(p, 'move'); const e = found(ruin, from, 30_000, 'Nayapur'); ok(e.ok, `on the ruins: ${e.reason ?? 'begun'}`); built(1); ok(!isRazed(ruin) && zonePeople(ruin) > 25_000 && zoneName(zoneById(ruin)!) === 'Nayapur', 'a new town stands where the old one was');
    const q = lived('PAK')[2]; useWorldStore.getState().provinces.get(q)!.nationId = 'IND'; useWorldStore.setState((s) => ({ sovereigntyRev: s.sovereigntyRev + 1 })); useDiplomacyStore.setState((s) => ({ annexations: { ...s.annexations, [q]: { from: 'PAK', to: 'IND', at: now() } as never } })); const f = freeToSettle(q, 'IND')[0]; ok(!!f && foundOf(f.id, from, 20_000).violation && foundOf(f.id, from, 20_000).minds.length > 0, 'on taken land it is a crime, and the window says who minds');
    nameZone(f.id, 'Test'); ok(zoneName(zoneById(f.id)!) === 'Test', 'a zone bears the name given'); freshCampaign('IND'); ok(zoneName(zoneById(f.id)!) !== 'Test', 'a new game has the old names');
  });
  run('deeds: 6. the others live by the same rules: they are judged, a new government pays for the old, and we are asked what we say', () => {
    freshCampaign('IND'); outrageTurn(now()); const p = lived('MMR').find((q) => razeOf(q, 'abroad', null, 'MMR').ok)!, r = raze(p, 'abroad', null, 'MMR'); ok(r.ok, `Myanmar: ${r.reason ?? `${r.people} people`}`); later(9, outrageTurn); const d = useOutrage.getState().list.find((x) => x.by === 'MMR')!; ok(Object.keys(d.held).length > 4 && !('IND' in d.held), 'the world speaks of it, and nobody speaks for us');
    ok(!holdersOf('MMR').some((x) => x.who === 'IND'), 'we hold only what we choose'); ok(folkOf('MMR') !== null, 'they still have a country');
  });
}
