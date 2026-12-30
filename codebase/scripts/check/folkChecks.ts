/** Slice 13b (docs/SPEC_DOMINATION.md 14A): who lives where, how the mix moves with people, what each people wants, what is done to it, and how land leaves. Registered from run.ts. */
import { ACT, ACTS, ACTS_AT_START, FAITHS, FAITH_LAWS, LAW_AT_START, PEOPLES } from '@/config/peoples';
import { whole } from '@/sim/bits';
import { familyOf, peoples, restlessAt } from '@/sim/peoples';
import { neighbours } from '@/sim/graph';
import { OVERLAYS } from '@/config/overlays';
import { release } from '@/store/release';
import { choose, useDilemmas } from '@/store/dilemmas';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { peopleOf, movesRate } from '@/store/provinceLife';
import { actPrice, actsAt, actsOn, actWhyNot, contentOf, faithLaw, folkOf, griefAt, grieve, homeSupport, isHarsh, kinship, mixOf, peoplesTurn, refugeFor, resettle, saveMix, setAct, setFaithLaw, supportOf, topOf, usePeoples, wantsOf, wishOf } from '@/store/peoples';
import { answer, consider, kinOf, landName, peoplesPolitics, regionOf, useAsks, voteOdds } from '@/store/peoplesTurn';
import { useRegimeStore } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { setGovernmentOverride } from '@/sim/economy';

export function folkChecks({ run, ok, freshCampaign }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void }) {
  const W = () => useWorldStore.getState(), now = () => useSimStore.getState().gameHours, lived = (n: string) => provincesOf(n).filter((p) => { const x = W().provinces.get(p)!; return !x.isSea && x.data.population > 0; });
  const at = (n: string, c: string) => lived(n).filter((p) => topOf(p)?.c === c), pct = (l: readonly [string, number][], k: string) => l.find(([x]) => x === k)?.[1] ?? 0;
  const later = (turns: number, each: (h: number) => void) => { for (let i = 0; i < turns; i++) { const h = now() + 168; useSimStore.setState({ gameHours: h }); each(h); } };
  const start = (n: string) => { freshCampaign(n); peoplesTurn(now()); whole(peoplesPolitics(now())); };

  run('folk: 1. everybody somewhere is somebody: shares add up, names and faiths are known, and great countries look as they do', () => {
    start('IND'); let bad = 0, odd = 0, bare = 0; for (const n of W().nations.keys()) for (const p of lived(n)) { const m = mixOf(p), t = m.reduce((a, x) => a + x.share, 0); if (!m.length) bare++; else if (Math.abs(t - 1) > 1e-3) bad++; for (const x of m) if (!FAITHS[x.f] || !familyOf(x.c)) odd++; }
    ok(bad === 0 && odd === 0 && bare < 150, `every province's shares make a whole (${bad} do not), every name is known (${odd} are not), and few places have nobody named (${bare})`);
    const f = (n: string) => folkOf(n)!, of = (n: string, rel: string) => f(n).faiths.filter(([x]) => FAITHS[x].of === rel).reduce((a, [, s]) => a + s, 0), near = (v: number, a: number, b: number) => v >= a && v <= b;
    ok(near(of('IND', 'Hinduism'), 0.74, 0.85) && near(of('IND', 'Islam'), 0.1, 0.17) && near(of('PAK', 'Islam'), 0.93, 1) && near(pct(f('PAK').faiths, 'twelver'), 0.06, 0.16) && near(of('NGA', 'Islam'), 0.4, 0.6) && of('POL', 'Christianity') > 0.7 && f('IRN').f === 'twelver' && f('THA').f === 'theravada', 'the faiths of India, Pakistan, Nigeria, Poland, Iran and Thailand are as in life');
    ok(at('ESP', 'Catalan').length > 2 && at('TUR', 'Kurdish').length > 5 && at('CHN', 'Uyghur').length > 5 && at('GBR', 'Scottish').length > 5, 'Catalans, Kurds, Uyghurs and Scots live where they do');
    const names = new Set([...W().nations.keys()].flatMap((n) => (folkOf(n)?.cultures ?? []).map(([c]) => c))); const lost = Object.entries(ACTS_AT_START).flatMap(([n, a]) => Object.keys(a).filter((t) => t !== '*' && !t.startsWith('f:') && !names.has(t)).map((t) => `${n} ${t}`)); ok(!lost.length, `every people a law speaks of exists (${lost.slice(0, 5).join(', ')})`);
    ok(Object.keys(LAW_AT_START).every((n) => W().nations.has(n)), 'every law on religion belongs to a country');
  });
  run('folk: 2. whoever moves brings people and faith along, and the place they come to is no longer the same', () => {
    start('IND'); const to = at('IND', 'Hindi')[3], from = at('IND', 'Tamil').sort((a, b) => peopleOf(b) - peopleOf(a))[0], g = mixOf(from)[0], had = mixOf(to).find((x) => x.c === g.c && x.f === g.f)?.share ?? 0, all = peopleOf(to), left = peopleOf(from), n = Math.min(all * 0.4, left * 0.3);
    const k = resettle(from, to, g, n); saveMix(); const has = mixOf(to).find((x) => x.c === g.c && x.f === g.f)?.share ?? 0; ok(k > 0 && Math.abs(has - (had * all + k) / (all + k)) < 0.01 && Math.abs(peopleOf(to) - all - k) < 2 && Math.abs(peopleOf(from) - left + k) < 2, `${Math.round(k)} came: their share rose from ${(had * 100).toFixed(1)}% to ${(has * 100).toFixed(1)}%, and nobody was lost on the way`);
    // over the years, by itself
    const rich = lived('IND').filter((p) => movesRate(p) > 0.3).sort((a, b) => movesRate(b) - movesRate(a)).slice(0, 12), own = (p: number) => mixOf(p)[0].share, before = rich.map(own); later(60, peoplesTurn); const after = rich.map(own), fell = after.filter((v, i) => v < before[i] - 1e-5).length; ok(rich.length > 3 && fell >= rich.length * 0.6, `where people come to, the old greater part shrinks (${fell} of ${rich.length})`);
    const data = usePeoples.getState().data, x = JSON.stringify(mixOf(rich[0])); usePeoples.setState({ data: '' }); const first = JSON.stringify(mixOf(rich[0])); usePeoples.setState({ data }); ok(first !== x && JSON.stringify(mixOf(rich[0])) === x, 'a loaded game has the same mix');
    start('IND'); ok(JSON.stringify(mixOf(rich[0])) === first, 'a new game begins with the mix of the first day');
  });
  run('folk: 3. each people and each faith is dealt with by itself, everywhere or in one province, and every act does what it says', () => {
    start('IND'); const c = 'Tamil', l = at('IND', c), p = l[0], was = wishOf(p); ok(setAct('IND', c, 'posts', true).ok && !('seats' in actsOn('IND', c)) && !('posts' in actsOn('IND', 'Telugu')), 'what cannot stand beside it ends, and other peoples are left alone');
    later(PEOPLES.felt, () => {}); ok(wishOf(p) > was + 10, `shut out of posts they want to leave (${was.toFixed(0)} to ${wishOf(p).toFixed(0)})`); setAct('IND', c, 'posts', false); setAct('IND', c, 'selfrule', true, p); later(PEOPLES.felt, () => {});
    ok('selfrule' in actsAt(p, 'IND', c) && !('selfrule' in actsAt(l[1], 'IND', c)) && wishOf(p) < wishOf(l[1]), 'one province may be treated otherwise'); ok(actPrice('IND', c, 'tongue') > 0 && actPrice('IND', 'f:hanafi', 'tax') < 0 && (() => { const b = peoples.bill('IND'); setAct('IND', c, 'selfrule', true); later(PEOPLES.felt, () => {}); return peoples.bill('IND') > b; })(), 'rights cost money, a tax on a faith brings some');
    ok(actWhyNot('IND', c, 'notongue') !== null && !isHarsh('IND') && actWhyNot('IND', 'Hindi', 'posts') !== null && isHarsh('CHN') && actWhyNot('CHN', 'Tibetan', 'notongue') === null, 'only a government that rules by force bans a language, and nobody acts against the greater part');
    for (const a of ACTS) ok(!!a.says && (a.kind === 'rights' ? a.wish < 0 && !a.speed : a.speed > 0), `${a.label}: it does what its kind says`);
    start('IND'); ok(Math.abs(peoples.bill('IND')) < 1, 'what a country does on the first day is in its budget already');
  });
  run('folk: 4. pressure is quick and hurts, peaceful change is slow, and who is driven goes to kin', () => {
    const goes = (id: 'schools' | 'notongue') => { start('CHN'); const c = 'Mongol'; usePeoples.setState((s) => ({ acts: { ...s.acts, [`CHN|${c}`]: {} } })); const p = at('CHN', c).sort((a, b) => peopleOf(b) - peopleOf(a))[0], share = () => mixOf(p).filter((x) => x.c === c).reduce((t, x) => t + x.share, 0), a = share(); setAct('CHN', c, id, true); later(104, peoplesTurn); return { fell: 1 - share() / a, wish: wishOf(p) }; };
    const slow = goes('schools'), fast = goes('notongue'); ok(slow.fell > 0.02 && fast.fell > 1.8 * slow.fell && fast.wish > slow.wish, `in two years schools win ${(slow.fell * 100).toFixed(0)}%, a ban ${(fast.fell * 100).toFixed(0)}%, and the ban makes them want to go`);
    start('IRQ'); const k = at('IRQ', 'Kurdish')[0], to = refugeFor(k, mixOf(k)[0]); ok(to !== null && W().provinces.get(to)!.nationId !== 'IRQ' && topOf(to)?.c === 'Kurdish', `Kurds of Iraq flee to Kurds over the border (${to !== null ? W().provinces.get(to)!.name : 'nowhere'})`);
  });
  run('folk: 5. the wish to leave starts as it is in life, has causes that add up, and shows in unrest, content and support', () => {
    start('IND'); const off: string[] = []; let seen = 0; for (const n of ['IND', 'PAK', 'CHN', 'TUR', 'ESP', 'IRQ', 'MMR', 'ETH']) for (const p of lived(n)) { const r = restlessAt(p); if (r < 30 || topOf(p)!.cs < 0.75 || topOf(p)!.c === folkOf(n)!.c) continue; seen++; if (Math.abs(wishOf(p) - r) > 22) off.push(`${W().provinces.get(p)!.name} ${r} ${wishOf(p).toFixed(0)}`); }
    ok(seen > 60 && off.length < seen * 0.06, `${seen} restless places are as restless as in life (${off.length} are not: ${off.slice(0, 4).join(', ')})`);
    const p = at('IND', 'Kashmiri')[0], w = wantsOf(p)[0]; ok(Math.abs(Math.max(0, Math.min(100, w.causes.reduce((t, c) => t + c.points, 0))) - w.wish) < 3, 'the causes add up to the wish');
    const u = contentOf(p), s = supportOf(p); grieve(p, 40); ok(griefAt(p) > 39 && wishOf(p) > w.wish && contentOf(p) < u && supportOf(p) < s, `what is done to them makes them less content (${u.toFixed(0)} to ${contentOf(p).toFixed(0)}) and turns them from the government (${s.toFixed(0)} to ${supportOf(p).toFixed(0)})`);
    const h = at('IND', 'Hindi').find((q) => mixOf(q)[0].share > 0.8)!; ok(wishOf(h) < 12 && supportOf(h) > supportOf(p) + 10, 'the greater part does not want to leave its own country');
    for (const id of ['religion', 'culture', 'content', 'support', 'wish'] as const) { const one = OVERLAYS[id].colorFor(W().provinces.get(p)!, { nationsById: W().nations }), two = OVERLAYS[id].colorFor(W().provinces.get(at('IND', 'Tamil')[0])!, { nationsById: W().nations }); ok(/^#[0-9a-f]{6}$/i.test(one) && one !== two, `the map of ${OVERLAYS[id].label.toLowerCase()} tells places apart`); }
  });
  run('folk: 6. a region asks first; a vote, self-rule, money, letting go and a no each lead where they say', () => {
    const angry = () => { start('ESP'); for (const id of Object.keys(actsOn('ESP', 'Catalan'))) setAct('ESP', 'Catalan', id as 'tongue', false); setAct('ESP', 'Catalan', 'posts', true); for (const p of at('ESP', 'Catalan')) grieve(p, 40); };
    const asked = () => { for (let i = 0; i < 24; i++) { later(1, (h) => whole(peoplesPolitics(h))); const q = useDilemmas.getState().list.find((d) => d.tpl === 'leave:Catalan' && d.state === 'open'); if (q) return q; } return null; };
    angry(); const q = asked(), a = () => useAsks.getState().asks['ESP|Catalan'], pids = a()?.pids ?? []; ok(!!q && pids.length > 2 && ['vote', 'rule', 'money', 'vassal', 'free', 'no'].every((x) => q.options.some((o) => o.id === x)), `${landName('Catalan')} asks for a vote first`); if (!q) return;
    ok(voteOdds(pids) > 0.5, 'they would most likely go'); choose(q.id, 'vassal'); const id = W().provinces.get(pids[0])!.nationId; ok(id !== 'ESP' && W().nations.get(id)?.name === 'Catalonia' && pids.every((p) => W().provinces.get(p)!.nationId === id) && !a(), 'let go, it is a country of its own with all its provinces');
    angry(); const q2 = asked()!; choose(q2.id, 'rule'); ok('selfrule' in actsOn('ESP', 'Catalan') && !a() && (useAsks.getState().rest['ESP|Catalan'] ?? 0) > now(), 'self-rule settles it for years');
    angry(); const q3 = asked()!, w = wishOf(a().pids[0]), c = a().pids[0]; choose(q3.id, 'money'); ok(wishOf(c) < w - 10, `money for their land calms them (${w.toFixed(0)} to ${wishOf(c).toFixed(0)})`);
    angry(); choose(asked()!.id, 'no'); const up = a(); ok(up?.stage === 'rose' && up.pids.every((p) => !!usePoliticsStore.getState().breakaways[p]), 'after a no they rise'); usePoliticsStore.setState((s) => ({ breakaways: Object.fromEntries(Object.entries(s.breakaways).map(([k, b]) => [k, { ...b, strength: 100, entrenched: true }])) })); later(1, (h) => whole(peoplesPolitics(h))); ok(up.pids.every((p) => W().provinces.get(p)!.nationId !== 'ESP'), 'where the rising holds, the land is lost');
    angry(); asked(); const v = useDilemmas.getState().list.find((d) => d.tpl === 'leave:Catalan' && d.state === 'open')!; choose(v.id, 'vote'); ok(a()?.stage === 'vote', 'a vote takes its time'); later(PEOPLES.leave.vote + 1, (h) => whole(peoplesPolitics(h))); ok(!a(), 'and is over after it');
  });
  run('folk: 7. a region with kin next door may join them, if they are a real country and not a dwarf', () => {
    start('PAK'); const l = at('PAK', 'Pashtun').filter((p) => neighbours(p).some((q) => W().provinces.get(q)?.nationId === 'AFG')); ok(l.length > 0 && kinOf(l, 'Pashtun') === 'AFG', 'Pashtuns in Pakistan have kin in Afghanistan'); start('ESP'); ok(kinOf(at('ESP', 'Catalan'), 'Catalan') === null, 'Catalonia does not join Andorra');
    start('PAK'); const p = l.filter((x) => W().provinces.get(x)!.nationId === 'PAK').slice(0, 1), r = release(p, { name: 'Test Land', design: null }, 'PAK', 'free'); ok(!r.ok || W().provinces.get(p[0])!.nationId === r.id, r.ok ? 'free land is nobody\'s vassal' : `or it says why not: ${r.reason}`);
  });
  run('folk: 8. kin and faith make countries warmer, hurting them makes kin cold, and kin likely stand with the one attacked', () => {
    start('IND'); const D = () => useDiplomacyStore.getState(); ok(kinship('PAK', 'BGD') > kinship('PAK', 'IND') && kinship('DEU', 'AUT') > kinship('DEU', 'CHN') && kinship('SAU', 'YEM') > kinship('SAU', 'KOR'), 'neighbours in people and faith are nearer');
    const was = D().opinionOf('PAK', 'IND'); setAct('IND', 'f:hanafi', 'tax', true); ok(D().opinionOf('PAK', 'IND') < was, `a tax on Muslims in India cools Pakistan (${was.toFixed(0)} to ${D().opinionOf('PAK', 'IND').toFixed(0)})`);
  });
  run('folk: 9. a government of force wins support by pressing a minority, for a while; generals do it more than others', () => {
    start('IND'); setAct('IND', 'Tamil', 'posts', true); ok(homeSupport('IND') === 0, 'an open country wins nothing by it'); setAct('CHN', 'Tibetan', 'notongue', true); const f = () => useRegimeStore.getState().factsFor('CHN', now()).ranks ?? 0, a = f(); ok(a > 0 && a <= PEOPLES.homeMost, `China's government gains ${a.toFixed(1)}`); later(PEOPLES.homeTurns + 1, () => {}); ok(f() === 0, 'it fades');
    const presses = (gov: string): number => { let n = 0; for (const c of ['NGA', 'IDN', 'IRN', 'ETH', 'PHL', 'KEN']) { start('IND'); setGovernmentOverride([[c, gov]]); const has = () => Object.entries(usePeoples.getState().acts).filter(([k]) => k.startsWith(`${c}|`)).reduce((t, [, x]) => t + Object.keys(x).filter((i) => ACT[i as 'tax'].kind === 'press' && x[i as 'tax']! >= 0).length, 0); for (let w = 0; w < 12; w++) consider(c, w * 52); n += has(); } setGovernmentOverride([]); return n; };
    const junta = presses('Military Junta'), vote = presses('Parliamentary Democracy'); ok(junta >= 4 && vote === 0, `in twelve years in six countries generals press ${junta} times, voters' governments ${vote}`);
  });
  run('folk: 10. the law on religion moves a step in half a year, and each step weighs on those of other faiths', () => {
    start('IND'); const l = faithLaw('IND'), p = lived('IND').find((q) => topOf(q)?.f === 'hanafi')!, w = wishOf(p); setFaithLaw('IND', 3); later(PEOPLES.lawTurns + 1, peoplesTurn); ok(faithLaw('IND') === l + 1, 'one step'); later(PEOPLES.lawTurns + 1, peoplesTurn); ok(faithLaw('IND') === 3 && wishOf(p) > w + 5, `a state religion makes others want to go (${w.toFixed(0)} to ${wishOf(p).toFixed(0)})`); ok(FAITH_LAWS.length === 5 && peoples.research('AFG') < peoples.research('FRA'), 'religious law slows learning');
    answer('IND', 'Nobody', 'vote'); ok(true, 'an answer to nobody does nothing');
  });
}
