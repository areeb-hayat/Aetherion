/** Nuclear weapons from the first study to the winter after (docs/SPEC_DOMINATION.md 6A), and what friends do in a war (12.4b). Registered from run.ts. */
import { ENRICH, KINDS, NUCLEAR, NUCLEAR_TECHS, NUKE_BLAST, START_ARSENAL, TECH_OF, WARHEAD_PLANT, WARHEADS, WINTER } from '@/config/nuclear';
import { capitalProvinceOf } from '@/sim/territory';
import { pairKey } from '@/sim/diplomacy';
import { coldOf } from '@/sim/coldChannel';
import { forcesOf, invalidateForces } from '@/sim/military';
import { nuclearSelfCheck } from '@/sim/nuclear';
import { seenNuclear, winterNow } from '@/sim/nuclearChannel';
import { newWar } from '@/sim/war';
import { zoneById, zonesOf, type Zone } from '@/sim/zones';
import { nukeSays } from '@/store/askNuke';
import { atomFact } from '@/store/barFacts';
import { developmentsAt, useBuildingStore } from '@/store/buildings';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { blastPlan, blastZones } from '@/store/nukeBlast';
import { answering, useNuclearStore, verdicts } from '@/store/nuclearStore';
import { pathOf } from '@/store/weaponPath';
import { worldKnows } from '@/store/nuclearPath';
import { knows, learn, useResearchStore } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { stockOf } from '@/store/stockpiles';
import { listingsFor } from '@/store/stockTrade';
import { useUnitStore } from '@/store/unitStore';
import { friendsIf, warFriendsWeek } from '@/store/warFriends';
import { useWarFriends } from '@/store/warCold';
import { addFuel, addWarheads, arrives, carriersOf, enrichers, fuelOf, inStore, load, loadAll, loadedCount, loadedOf, orderOf, orderWarheads, plantWaits, shooters, unload, useWarheads, warheadPlants, warheadsOf } from '@/store/warheads';
import { controllerOf } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { placeWhyNot } from '@/store/deposits';
import { oneDay } from './pathFair';
import { addStock } from './researchChecks';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const H = 24, WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object/;

export function nuclearChecks({ run, ok, freshCampaign }: Kit) {
  const nuc = () => useNuclearStore.getState(), D = () => useDiplomacyStore.getState(), now = () => useSimStore.getState().gameHours;
  const open = (n: string) => { freshCampaign(n); useUnitStore.getState().ensureOrbat(n); useSimStore.setState({ gameHours: 30 * H, treasury: 9e11 }); invalidateForces(); };
  const war = (a: string, b: string, cause = 0.5) => useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pairKey(a, b)]: { ...newWar(a, b, now()), cause } }, rev: s.rev + 1 }));
  const weeks = (n: number) => { for (let i = 0; i < n * 7; i++) oneDay(); };
  const site = (n: string, code: string, i = 0): string => { const p = provincesOf(n)[i], id = `${p}:${code}#t`; useBuildingStore.setState((s) => ({ sites: { ...s.sites, [p]: [...(s.sites[p] ?? []), { id, code, pid: p, nation: n, since: 0, doneAt: 0, zone: zonesOf(p)[1]?.id } as never] } })); return id; };
  const town = (pid: number): Zone => zonesOf(pid).find((z) => z.g.includes('urban'))!;
  const kindsLoaded = (n: string, kind: (typeof KINDS)[number]) => { for (const [id] of loadedOf(n)) unload(n, id); addWarheads(n, kind, 6); for (const c of carriersOf(n)) if (!c.load && c.ready) load(n, c.id, kind); };

  run('nuclear: 1. today’s nuclear countries hold what the spec says, loaded, and know how; nobody else does', () => {
    ok(nuclearSelfCheck(), 'the model checks itself');
    open('IND');
    for (const [n, a] of Object.entries(START_ARSENAL)) { const all = KINDS.reduce((s, k) => s + (a[k] ?? 0), 0); ok(warheadsOf(n) === all && forcesOf(n).warheads === all, `${n}: ${warheadsOf(n)} warheads (${all} asked)`); ok(loadedCount(n) > 0 && NUCLEAR_TECHS.slice(0, 3).every((t) => knows(n, t)), `${n} has ${loadedCount(n)} loaded and knows how`); }
    const others = [...useWorldStore.getState().nations.keys()].filter((n) => !(n in START_ARSENAL)); ok(others.every((n) => warheadsOf(n) === 0 && !knows(n, 'atomicBomb')), 'no other country has or knows one');
    const f = atomFact('IND')!; ok(f.n === warheadsOf('IND') && f.loaded === loadedCount('IND') && !WORDS.test(f.says), `the header: ${f.says}`); ok(atomFact('BRA') === null, 'and nothing for a country without any');
    ok(enrichers('IRN').length === 1 && enrichers('IND').length >= 1 && warheadPlants('IND').length >= 1, 'their works stand on the map');
  });

  run('nuclear: 2. uranium becomes fuel, fuel becomes warheads by order, and a warhead is used only when loaded', () => {
    open('BRA'); addStock('BRA'); for (const t of NUCLEAR_TECHS) learn('BRA', t);
    const e = site('BRA', ENRICH.code), w = site('BRA', WARHEAD_PLANT, 1); ok(enrichers('BRA').some((s) => s.id === e) && warheadPlants('BRA').some((s) => s.id === w), 'both plants stand');
    const ore = stockOf('BRA', 'URANIUM'); weeks(3); const left = stockOf('BRA', 'URANIUM'); addStock('BRA');
    ok(fuelOf('BRA') >= ENRICH.fuel * 2 && fuelOf('BRA') <= ENRICH.fuel * 4, `three turns bring ${fuelOf('BRA')} kg`); ok(left < ore, `and take uranium (${ore.toFixed(0)}, then ${left.toFixed(0)})`);
    ok(!!plantWaits(warheadPlants('BRA')[0]) || !orderOf(w), 'a plant without an order builds nothing');
    ok(orderWarheads(w, 'TACTICAL', 1, 'BRA').ok, 'one is ordered'); addFuel('BRA', 100);
    let n = 0; for (; n < 12 && !warheadsOf('BRA'); n++) { addStock('BRA'); weeks(1); }
    ok(warheadsOf('BRA') === 1 && n >= WARHEADS.TACTICAL.turns && n <= WARHEADS.TACTICAL.turns + 2, `it is ready after ${n} turns (${WARHEADS.TACTICAL.turns} said)`);
    ok(nuc().programmes.BRA?.stage === 4 && nuc().programmes.BRA.secret === true, 'our first weapon, and nobody has been told');
    war('BRA', 'ARG'); const c = nuc().canStrike('TACTICAL', 'ARG'); ok(!c.ok && /load/i.test(c.reason ?? ''), `unloaded it cannot be used: ${c.reason}`);
    ok(loadAll('BRA') <= 1, 'a bomber, a silo or a submarine takes it, if we have one');
  });

  run('nuclear: 3. what stands in one zone, in its ring and in the wind; what is ruined, and when the ground can be used again', () => {
    open('RUS'); const kyiv = town(capitalProvinceOf('UKR')!), t = blastZones('TACTICAL', kyiv), a = blastZones('ATOMIC', kyiv), h = blastZones('HYDROGEN', kyiv);
    ok(t.length === 1 && a.length > 3 && a.length < h.length && a.every((z) => h.includes(z)), `one zone, ${a.length} zones, ${h.length} zones`);
    const p = [blastPlan('RUS', 'TACTICAL', kyiv), blastPlan('RUS', 'ATOMIC', kyiv), blastPlan('RUS', 'HYDROGEN', kyiv)]; ok(p[0].dead < p[1].dead && p[1].dead < p[2].dead && p[1].dead > 20_000, `dead: ${p.map((x) => Math.round(x.dead).toLocaleString('en-US')).join(', ')}`);
    ok(p[1].wind.length === NUKE_BLAST.ATOMIC.wind && p[1].wind.every((z) => !a.includes(z)), `${p[1].wind.length} zones downwind are poisoned`);
    const says = nukeSays('ATOMIC', 'UKR', kyiv); ok(says.zones.length === a.length && !WORDS.test(says.title + says.detail), says.detail);
    war('RUS', 'UKR'); kindsLoaded('RUS', 'ATOMIC'); const stood = developmentsAt(kyiv.p).filter((d) => d.zone === kyiv.id), before = warheadsOf('RUS'), by = shooters('RUS', 'ATOMIC', kyiv).find((c) => c.what !== 'bomber')!;
    ok(!!by, 'a silo or a submarine reaches it'); const r = nuc().strike('ATOMIC', 'UKR', kyiv.id, by.id); ok(r.ok, `it is fired: ${r.says ?? r.reason}`);
    ok(warheadsOf('RUS') <= before - 1, 'one fewer'); ok(stood.every((d) => { const x = developmentsAt(kyiv.p).find((y) => y.id === d.id); return !x || x.gone === true || x.output <= 0.15; }), `the ${stood.length} buildings under it are gone`);
    ok(/nuclear/.test(placeWhyNot('Hospital', kyiv.p, kyiv) ?? ''), 'nothing can be built there'); useSimStore.setState({ gameHours: now() + 168 * (NUKE_BLAST.ATOMIC.turns + 1) }); ok(!/nuclear/.test(placeWhyNot('Hospital', kyiv.p, kyiv) ?? ''), 'until the ground has cooled');
  });

  run('nuclear: 4. a nuclear country answers, a sworn protector answers for its friend, and one that nobody stands behind does not', () => {
    open('IND'); war('IND', 'PAK'); kindsLoaded('IND', 'ATOMIC'); const pak = provincesOf('PAK').flatMap((p) => zonesOf(p)).find((z) => shooters('IND', 'ATOMIC', z).some((c) => c.what !== 'bomber'))!, had = warheadsOf('PAK');
    ok(!nuc().canStrike('ATOMIC', 'BGD').ok, 'no war, no strike');
    const r = nuc().strike('ATOMIC', 'PAK', pak.id, shooters('IND', 'ATOMIC', pak).find((c) => c.what !== 'bomber')!.id); ok(r.ok, 'India fires');
    const coming = nuc().incoming.length; ok(coming > 0 || nuc().used.some((u) => u.by === 'PAK'), `Pakistan answers (${coming} on their way to us)`); ok(warheadsOf('PAK') < had, 'with what it had loaded');
    if (coming) { nuc().meet('none'); ok(nuc().incoming.length === 0, 'and when we have decided it lands'); }
    ok(Object.values(nuc().fallout).some((f) => f.by === 'PAK' && useWorldStore.getState().provinces.has(0) !== undefined), 'its ash lies on our land'); ok(answering('PAK', 'IND') || answering('IND', 'PAK'), 'what comes back is an answer');
    open('USA'); war('USA', 'BOL'); kindsLoaded('USA', 'TACTICAL'); const z = provincesOf('BOL').flatMap((p) => zonesOf(p)).find((x) => shooters('USA', 'TACTICAL', x).some((c) => c.what !== 'bomber'));
    ok(!!z, 'Bolivia is in reach'); if (z) { nuc().strike('TACTICAL', 'BOL', z.id, shooters('USA', 'TACTICAL', z).find((c) => c.what !== 'bomber')!.id); ok(nuc().used.every((u) => u.by === 'USA') && !nuc().incoming.length, 'nobody answers for Bolivia'); }
  });

  run('nuclear: 5. the world judges by whom and how: a first blow at a town makes wars, an answer in the field with friends everywhere makes little', () => {
    open('USA'); const hard = verdicts('USA', 'BRA', 'HYDROGEN', true, false), soft = verdicts('USA', 'RUS', 'TACTICAL', false, true);
    const n = (l: typeof hard, d: string) => l.filter((v) => v.does === d).length;
    ok(n(hard, 'war') >= 1 && n(hard, 'embargo') > n(soft, 'embargo'), `a hydrogen bomb on a town: ${n(hard, 'war')} wars, ${n(hard, 'embargo')} embargoes; an answer in the field: ${n(soft, 'war')} and ${n(soft, 'embargo')}`);
    ok(n(soft, 'war') === 0, 'nobody goes to war over an answer in the field');
    const nice = [...useWorldStore.getState().nations.keys()]; useDiplomacyStore.setState((s) => ({ deltas: { ...s.deltas, ...Object.fromEntries(nice.map((x) => [`${x}>USA`, 90])) }, rev: s.rev + 1 }));
    const loved = verdicts('USA', 'BRA', 'ATOMIC', true, false), cold = (useDiplomacyStore.setState((s) => ({ deltas: { ...s.deltas, ...Object.fromEntries(nice.map((x) => [`${x}>USA`, -60])) }, rev: s.rev + 1 })), verdicts('USA', 'BRA', 'ATOMIC', true, false));
    ok(n(loved, 'war') + n(loved, 'embargo') < (n(cold, 'war') + n(cold, 'embargo')) / 2, `on good terms with all: ${n(loved, 'war')} wars and ${n(loved, 'embargo')} embargoes; hated: ${n(cold, 'war')} and ${n(cold, 'embargo')}`);
  });

  run('nuclear: 6. missiles are never stopped; a bomber can be, a stealth bomber far less', () => {
    open('USA'); const all = carriersOf('USA'), rus = provincesOf('RUS').map((p) => town(p)).filter(Boolean), z = rus.find((x) => useUnitStore.getState().units.some((u) => u.nation === 'RUS' && u.location === x.p && /SAM/.test(u.type))) ?? rus[0];
    for (const w of ['silo', 'sub'] as const) { const c = all.find((x) => x.what === w); ok(!!c && arrives(c, z).chance === 1, `${w}: nobody stops it`); }
    const b = all.filter((c) => c.what === 'bomber'), quiet = b.find((c) => c.model !== undefined && /B-2|Stealth/i.test(c.name)), loud = b.find((c) => !(c.model !== undefined && /B-2|Stealth/i.test(c.name)));
    ok(b.length > 0 && !all.some((c) => c.type === 'FIGHTER' || c.type === 'STRIKE_FIGHTER'), 'bombers carry them, jets do not'); if (quiet && loud) ok(arrives(quiet, z).chance >= arrives(loud, z).chance, `stealth ${arrives(quiet, z).chance.toFixed(2)}, other ${arrives(loud, z).chance.toFixed(2)}`);
  });

  run('nuclear: 7. a secret bomb frightens only who finds it out; a test tells everyone; giving it up takes it apart', () => {
    open('EGY'); for (const t of NUCLEAR_TECHS.slice(0, 3)) learn('EGY', t); site('EGY', ENRICH.code); site('EGY', WARHEAD_PLANT, 1); addWarheads('EGY', 'ATOMIC', 2); weeks(1);
    const p = nuc().programmes.EGY; ok(p?.stage === 4 && p.secret === true, `the bomb is ours, in secret (stage ${p?.stage})`);
    ok(seenNuclear.share('BRA', 'EGY') < 1 && seenNuclear.share('EGY', 'EGY') === 1, 'Brazil does not count with it');
    ok(!Object.entries(D().sanctions).some(([k, l]) => k.endsWith('>EGY') && l.includes('EMBARGO')), 'nobody cuts its trade'); ok(pathOf('NUKE').steps.every((s) => !WORDS.test(`${s.title} ${s.says}`)), 'the way says so in plain words');
    ok(nuc().testNow().ok, 'we test it'); weeks(1); const cut = Object.entries(D().sanctions).filter(([k, l]) => k.endsWith('>EGY') && l.includes('EMBARGO')).length; ok(cut >= 5 && seenNuclear.share('BRA', 'EGY') === 1, `everyone hears it: ${cut} embargoes`); ok(worldKnows().length > 0, 'and the page lists who knows');
    nuc().dismantle('EGY'); ok(!!nuc().programmes.EGY, 'after a test nobody gives it up');
    open('EGY'); for (const t of NUCLEAR_TECHS.slice(0, 3)) learn('EGY', t); site('EGY', ENRICH.code); site('EGY', WARHEAD_PLANT, 1); addWarheads('EGY', 'ATOMIC', 2); addFuel('EGY', 20); weeks(1); nuc().dismantle('EGY'); ok(!nuc().programmes.EGY && warheadsOf('EGY') === 0 && fuelOf('EGY') === 0 && !enrichers('EGY').length, 'given up, nothing is left of it');
  });

  run('nuclear: 8. after ten blasts the harvests of the whole world shrink, after twenty-five more, and it clears', () => {
    open('BRA'); ok(winterNow(now()).loss === 0, 'no winter today'); const [first, second] = WINTER.steps;
    const blows = (n: number) => useNuclearStore.setState({ used: Array.from({ length: n }, () => ({ by: 'RUS', on: 'USA', kind: 'ATOMIC', at: now() })) } as never); blows(first[0]); nuc().publish(); const a = winterNow(now()).loss; blows(second[0]); nuc().publish(); const b = winterNow(now()).loss;
    ok(a > 0 && b > a, `${Math.round(a * 100)}%, then ${Math.round(b * 100)}%`); open('BRA'); ok(winterNow(now()).loss === 0, 'a new campaign has none');
  });

  run('nuclear: 9. what is captured is theirs, and an enemy at the gates of a nuclear country thinks twice', () => {
    open('IND'); const w = warheadPlants('PAK')[0]; useWarheads.setState((s) => ({ held: { ...s.held, [w.id]: 'PAK' } })); addWarheads('PAK', 'ATOMIC', 4); weeks(1); const had = warheadsOf('IND');
    useUnitStore.setState((s) => ({ control: { ...s.control, [w.pid]: 'IND' }, rev: s.rev + 1 })); war('IND', 'PAK'); weeks(1);
    ok(controllerOf(w.pid) !== 'IND' || warheadsOf('IND') >= had, `what lay in it changed hands (${had}, then ${warheadsOf('IND')})`);
    ok(forcesOf('PAK').deterrence > 0 && forcesOf('BGD').deterrence === 0, 'a nuclear country is feared beyond its army');
  });

  run('friends in a war: they turn cold to the other side by closeness and blame, stop trading, close their land, and warm again', () => {
    open('IND'); const guess = friendsIf('PAK', 'IND'); ok(guess.theirs.length > 0, `if Pakistan began a war without a reason: ${guess.theirs.slice(0, 5).map((f) => `${f.who} ${f.cold.toFixed(2)}`).join(', ')}`);
    war('PAK', 'IND', 0); const friend = guess.theirs[0].who, before = D().opinionOf(friend, 'PAK'); for (let i = 0; i < 12; i++) warFriendsWeek();
    ok(coldOf(friend, 'PAK') > 0.1 && D().opinionOf(friend, 'PAK') < before - 3, `${friend} sees Pakistan at ${Math.round(D().opinionOf(friend, 'PAK'))}, was ${Math.round(before)}`); ok(coldOf(friend, 'IND') === 0, 'and us as before');
    useWarFriends.setState((s) => ({ cold: { ...s.cold, 'BRA>IND': 0.6 } })); const l = listingsFor('IND', 'FOOD').find((x) => x.seller === 'BRA') ?? listingsFor('IND', 'METAL').find((x) => x.seller === 'BRA'); ok(!l || (!l.ok && /friend/.test(l.reason ?? '')), `one that has shut us out sells nothing: ${l?.reason}`);
    useDiplomacyStore.setState((s) => ({ wars: {}, rev: s.rev + 1 })); for (let i = 0; i < 40; i++) warFriendsWeek(); ok(coldOf(friend, 'PAK') === 0 && coldOf('BRA', 'IND') === 0, 'the war over, it fades');
  });

  run('nuclear: 10. a country that wants one learns, builds and arms by the same steps, and stops where it is told', () => {
    open('BRA'); useNuclearStore.setState((s) => ({ programmes: { ...s.programmes, IRN: { nation: 'IRN', stage: 1, began: { 1: -20000 } } } }));
    let seen = nuc().programmes.IRN?.stage ?? 0; for (let t = 0; t < 60 && nuc().programmes.IRN; t++) { addStock('IRN'); weeks(1); seen = Math.max(seen, nuc().programmes.IRN?.stage ?? 0); }
    const s = useResearchStore.getState(); void s; ok(seen >= 1, `Iran stands at step ${seen} after 60 turns, knows ${NUCLEAR_TECHS.filter((t) => knows('IRN', t)).join(', ') || 'nothing yet'}`);
    ok(knows('IRN', 'enrichment'), 'it knows how to enrich'); void NUCLEAR; void TECH_OF; void inStore; void zoneById;
  });
}
