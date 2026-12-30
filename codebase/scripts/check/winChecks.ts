/** Winning by domination (docs/SPEC_DOMINATION.md 15), and the national projects. */
import { PROJECT, PROJECTS } from '@/config/projects';
import { lossesDay, useWarLosses } from '@/store/warLosses';
import { beforeTurn, makeReport } from '@/store/turnReport';
import { ALWAYS } from '@/config/projects';
import { PEOPLES } from '@/config/peoples';
import { GAME, SEAT } from '@/config/victories';
import { greatWorks } from '@/sim/greatWorks';
import { gridOf, gridWork } from '@/sim/powerChannel';
import { neighbours } from '@/sim/graph';
import { legHours } from '@/sim/movement';
import { seatWork } from '@/sim/seats';
import { capitalProvinceOf, isSeat } from '@/sim/territory';
import { aiMoney } from '@/store/aiTreasury';
import { die } from '@/store/census';
import { useHome } from '@/store/home';
import { influenceOf, useInfluence } from '@/store/influence';
import { wishOf } from '@/store/peoples';
import { prestigeOf } from '@/store/prestige';
import { birthsOf, peopleOf } from '@/store/provinceLife';
import { tickReign, useReign } from '@/store/reign';
import { seatsDay, useSeats } from '@/store/seats';
import { useBoosts } from '@/store/boosts';
import { useBuildingStore } from '@/store/buildings';
import { useEconomyStore } from '@/store/economyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { helpFree, helpFreeWhyNot, holdOn, lordOf, makeVassal, useStatecraft } from '@/store/statecraft';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import * as P from '@/store/projects';
import * as V from '@/store/victories';

type Run = (name: string, fn: () => void) => void;
type Ok = (cond: boolean, msg: string) => void;
const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, place = (p: number) => useWorldStore.getState().provinces.get(p)?.name ?? '', ensure = (n: string) => useUnitStore.getState().ensureOrbat(n);

export function winChecks(run: Run, ok: Ok, k: { freshCampaign: (id: string) => void; play: (years: number, onDay?: (day: number) => void) => unknown }): void {
  const WEEK = 168, hours = () => useSimStore.getState().gameHours, set = (h: number) => useSimStore.setState({ gameHours: h });
  const S = () => V.useVictories.getState(), rich = () => useSimStore.setState({ treasury: 5e13 });
  const week = (n = 1, each?: () => void) => { for (let i = 0; i < n && !(S().won && !S().on); i++) { set((Math.floor(hours() / WEEK) + 1) * WEEK); useEconomyStore.getState().recompute(); each?.(); P.projectsWeek(hours()); V.victoriesWeek(hours()); } };
  const begin = (id: string) => { k.freshCampaign(id); set(0); week(1); return playerActor()!; };
  const TEXT = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object/;
  /** Countries by people, the largest first, without ours. */
  const large = (me: string) => { const m = new Map<string, number>(); for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea && p.nationId) m.set(p.nationId, (m.get(p.nationId) ?? 0) + p.data.population); return [...m].filter(([n]) => n !== me).sort((a, b) => b[1] - a[1]).map(([n]) => n); };

  run('win: 1. half of the land and half of the people, and not a province sooner', () => {
    const me = begin('IND'), w = useWorldStore.getState(); week(2); ok(!S().won && V.progressOf(me) < 0.2, `nobody has won on the third turn: ${V.standsOf(me)}`);
    let taken = 0; for (const n of large(me)) { if (S().won) break; w.transfer(provincesOf(n), me); taken++; week(1); const f = S().facts[me]; ok(!!S().won === (f.land >= GAME.land && f.people >= GAME.people), `${taken} countries: ${V.standsOf(me)}, ${S().won ? 'won' : 'not yet'}`); }
    ok(S().won?.nation === me && taken > 3, `won with ${taken} of the largest countries`);
    const then = V.ownersThen(); ok(provincesOf('IND').some((p) => then.get(p) !== me), 'the ending still knows who owned them on the first day');
    const at = S().week; V.playOn(); week(3); ok(S().week > at && !!S().won, 'and the game goes on when we choose to play on');
  });
  run('win: 2. vassals count in full, land that is only occupied counts half', () => {
    const me = begin('IND'), base = V.holdings().get(me)!, other = 'BRA', theirs = V.holdings().get(other)!;
    const pacts = useStatecraft.getState().pacts; makeVassal(other, me); const lorded = V.holdings(); ok(Math.abs(lorded.get(me)!.land - base.land - theirs.land) < 1e-9 && !lorded.has(other), `with Brazil as a vassal ${V.share(lorded.get(me)!.land)} of the land is ours`);
    useStatecraft.setState({ pacts });
    useUnitStore.setState((s) => ({ control: { ...s.control, ...Object.fromEntries(provincesOf(other).map((p) => [p, me])) } })); const held = V.holdings(); ok(Math.abs(held.get(me)!.land - base.land - theirs.land / 2) < 1e-9 && Math.abs(held.get(other)!.land - theirs.land / 2) < 1e-9, 'occupied, it counts half for us and half for them');
  });
  run('win: 3. somebody else can win, and we hear of it on the way', () => {
    const me = begin('EST'), w = useWorldStore.getState(); useNotificationStore.setState({ log: [], toasts: [] }); let told = 0;
    for (const n of large('CHN')) { if (S().won) break; if (n === me) continue; w.transfer(provincesOf(n), 'CHN'); week(1); told = useNotificationStore.getState().log.filter((e) => /way to rule/.test(e.headline)).length; }
    ok(S().won?.nation === 'CHN' && told >= 2, `China wins, and we were told ${told} times before`); ok(useNotificationStore.getState().log.every((e) => !TEXT.test(`${e.headline} ${e.detail}`)), 'in plain words');
    const t = V.table(); ok(t[0].nation === 'CHN' && t.some((x) => x.us) && t.length === 5, t.map((x) => `${nm(x.nation)} ${V.share(x.land)}`).join(', '));
  });
  run('win: 4. we are measured against four countries that fit us', () => {
    for (const id of ['IND', 'EST', 'BRA', 'CHN', 'NGA']) { begin(id); const r = S().rivals; ok(r.length === GAME.rivals && new Set(r).size === r.length && !r.includes(id), `${nm(id)}: ${r.map(nm).join(', ')}`); }
  });
  run('win: 5. national projects: where the land allows, on the map, and worth it', () => {
    const me = begin('IND'); rich(); const all = P.offered(me); ok(all.length === 17, `India is offered all ${all.length}`); begin('CHE'); ok(!P.offered('CHE').some((o) => o.what === 'port' || o.what === 'sun'), 'Switzerland is offered no great port and no field of mirrors'); begin('IND'); rich();
    const id = 'learning', count = () => Object.values(useBuildingStore.getState().sites).flat().filter((x) => x.nation === me && x.code === 'CIV-02' && !x.seed).length, had = count();
    ok(P.startProject(id, 'safe').ok, 'begun'); week(90, () => { rich(); for (const r of P.runsOf(me)) if (r.waits !== undefined) P.nextStage(r.id, 'safe'); });
    ok(P.doneBy(me)[id] !== undefined && count() - had === 3, `finished, and ${count() - had} universities stand`); ok(useBoosts.getState().list.some((b) => b.nation === me && b.label === PROJECTS[id].label), 'growth follows');
    begin('IND'); rich(); P.startProject('homes', 'safe'); week(13 + PROJECT.waits + 3, rich); ok(P.runsOf(me)[0]?.stage === 1 && P.runsOf(me)[0]?.waits === undefined, 'left without a word, it goes on by itself');
    const t = useSimStore.getState().treasury; P.dropProject(P.runsOf(me)[0].id); ok(useSimStore.getState().treasury > t && !P.runsOf(me).length, 'given up, a part of the money comes back');
    begin('IND'); rich(); ok(P.startProject('homes', 'safe').ok && !P.startProject('rail', 'safe').ok, 'one at a time');
    for (const d of Object.values(PROJECTS)) ok(d.stages.length >= 4 && d.stages.length <= 6 && !TEXT.test([d.label, d.says, ...d.stages].join(' ')), `${d.label}: ${d.stages.length} stages`);
  });
  run('win: 6. a capital that falls: the government moves, and it hurts; when it is ours again it goes home', () => {
    for (const us of [true, false]) {
      const me = begin(us ? 'POL' : 'DEU'), n = 'POL', cap = capitalProvinceOf(n)!, h = hours(); ensure(n); ensure('DEU'); useSimStore.setState({ treasury: 1e11 });
      const hold = (l: readonly number[]) => useUnitStore.setState((s) => ({ control: { ...Object.fromEntries(Object.entries(s.control).filter(([p]) => useWorldStore.getState().provinces.get(Number(p))?.nationId !== n)), ...Object.fromEntries(l.map((p) => [p, 'DEU'])) } }));
      const cash = () => (us ? useSimStore.getState().treasury : aiMoney(n)), was = { cash: cash(), voice: influenceOf(n), credit: useHome.getState().credit, name: us ? prestigeOf() : V.nameInWorld(n) }, big = provincesOf(n).filter((p) => p !== cap).sort((a, b) => peopleOf(b) - peopleOf(a))[0];
      hold([cap]); seatsDay(h + 24); const next = capitalProvinceOf(n);
      ok(next === big && isSeat(cap) && isSeat(big), `${us ? 'ours' : 'theirs'}: from ${place(cap)} to ${place(next!)}, the next largest`);
      ok(cash() < was.cash * 0.87 + 1 && influenceOf(n) < was.voice * 0.55 && (us ? prestigeOf() < was.name && useHome.getState().credit < was.credit - SEAT.support * 0.8 : V.nameInWorld(n) < was.name), `money ${Math.round(was.cash / 1e9)} to ${Math.round(cash() / 1e9)}, Influence ${Math.round(was.voice)} to ${Math.round(influenceOf(n))}`);
      const told = useNotificationStore.getState().log.find((e) => /apital/.test(e.headline)); ok(!!told && told.pid !== undefined && !TEXT.test(`${told.headline} ${told.detail}`), `${told?.headline}. ${told?.detail}`);
      const mid = cash(); hold([cap, big]); seatsDay(h + 48); ok(capitalProvinceOf(n) !== big && Math.abs(cash() - mid) < was.cash * 0.02, 'it flees again, and the blow does not come twice in half a year');
      hold([]); seatsDay(h + 72); ok(capitalProvinceOf(n) === cap, 'home again');
      if (us) { hold(provincesOf(n)); seatsDay(h + 96); tickReign(h + 96); ok(useReign.getState().end?.cause === 'conquest' && me === n, 'with the last province fallen the game is lost'); }
    }
  });
  run('win: 7. everybody counts as they live today, and a province that wants its own country counts half', () => {
    const me = begin('PAK'), sum = () => [...V.holdings().values()].reduce((t, x) => t + x.people, 0); ok(sum() <= 1 + 1e-9 && sum() > 0.97, `all parts together ${sum().toFixed(3)} of the world: what broke away or wants to counts less`);
    const pid = provincesOf(me).filter((p) => p !== capitalProvinceOf(me)).sort((a, b) => peopleOf(b) - peopleOf(a))[0], had = V.holdings().get(me)!.people, all = provincesOf(me).reduce((t, p) => t + peopleOf(p), 0);
    die(pid, Math.round(peopleOf(pid) * 0.4), 'pillage'); const now = V.holdings().get(me)!.people, left = provincesOf(me).reduce((t, p) => t + peopleOf(p), 0); ok(now < had && Math.abs(now / had - left / all) < 0.01, `the dead of ${place(pid)} count no more: ${V.share(had)} to ${V.share(now)}`);
    let asked = 0; for (const n of ['IRQ', 'ETH', 'MMR', 'RUS', 'IND', 'CHN', 'ESP']) for (const p of provincesOf(n)) if (wishOf(p) >= PEOPLES.leave.from) asked++; console.log('WANT OUT ON THE FIRST DAY', asked);
  });
  run('win: 8. a vassal breaks free when its lord is weak, or with a strong friend behind it', () => {
    begin('IND'); const lord = 'PAK', v = 'AFG'; for (const n of ['IND', 'PAK', 'AFG', 'CHN']) ensure(n); makeVassal(v, lord); const D = useDiplomacyStore.getState();
    D.applyDelta(v, lord, -60); D.applyDelta(v, 'IND', 120); const alone = holdOn(v, lord, undefined).hold, with_ = holdOn(v, lord, 'IND').hold; ok(with_ < alone, `its lord holds it by ${Math.round(alone)}, with us behind it by ${Math.round(with_)}`);
    seatWork.of = (n) => (n === lord ? 1 : undefined); ok(holdOn(v, lord, undefined).hold < alone, 'less when the lord has lost his capital'); seatWork.of = (n) => useSeats.getState().moved[n];
    const no = helpFreeWhyNot(v); if (no) ok(!TEXT.test(no) && no.length > 10, `we cannot yet: ${no}`); useInfluence.setState((s) => ({ points: { ...s.points, IND: 60 } }));
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.nation !== lord), rev: s.rev + 1 })); D.applyDelta(v, lord, -60);
    const r = helpFree(v); ok(r.ok ? lordOf(v) === null && influenceOf('IND') < 60 && D.opinionOf(lord, 'IND') < 0 : /fears/.test(r.reason ?? ''), r.ok ? 'helped, it is free, and its lord hates us for it' : `still held: ${r.reason}`);
  });
  run('win: 9. what the great works do for ever', () => {
    begin('FRA'); const l = provincesOf('FRA'), a = l[0], b = neighbours(a).find((q) => l.includes(q))!, slow = legHours('INFANTRY', a, b, () => 0), born = birthsOf(a).reduce((t, x) => t + x.points, 0), of = greatWorks.done;
    greatWorks.done = (n) => n === 'FRA'; const fast = legHours('INFANTRY', a, b, () => 0); ok(Math.abs(slow / fast - ALWAYS.rail) < 0.01, `rail: ${slow.toFixed(1)} hours become ${fast.toFixed(1)}`);
    ok(Math.abs(birthsOf(a).reduce((t, x) => t + x.points, 0) - born - ALWAYS.cure) < 1e-9, 'the cure: more live'); const burn = (n: string) => { gridWork.again(); return gridOf(n).burn.POWER; }, less = burn('FRA'); greatWorks.done = of; ok(less < burn('FRA') * 0.7, 'fusion: the stations burn a third less');
    for (const id of ['space', 'energy', 'medicine', 'rail'] as const) ok(!!PROJECTS[id].always, `${PROJECTS[id].label}: ${PROJECTS[id].always}`);
  });
  run('win: 10. the report of a turn: what waits, what was fought, land, losses, what runs short, what others did; a quiet turn is not big', () => {
    const me = begin('IND'); ensure(me); ensure('PAK'); useNotificationStore.setState({ log: [], toasts: [] }); const h = hours(), quiet = makeReport(me, 1, '1 Jan 2026', h, beforeTurn(me), [], { change: 1e8, lines: [] });
    ok(!quiet.big && !quiet.toll && quiet.parts.some((p) => p.id === 'money') && !quiet.parts.some((p) => p.id === 'land'), `quiet: ${quiet.parts.map((p) => p.title).join('; ')}`);
    useDiplomacyStore.getState().aiAct(me, 'PAK', 'declare_war', 'test'); lossesDay(h + 24); const before = beforeTurn(me), took = provincesOf('PAK')[0], gave = provincesOf(me)[0], pk = Object.keys(useWarLosses.getState().wars)[0];
    useUnitStore.setState((s) => ({ control: { ...s.control, [took]: me, [gave]: 'PAK' }, rev: s.rev + 1 }));
    useWarLosses.setState((s) => { const w = s.wars[pk], ours = w.attacker === me ? 'a' : 'd', theirs = ours === 'a' ? 'd' : 'a'; return { wars: { ...s.wars, [pk]: { ...w, [ours]: { ...w[ours], killed: w[ours].killed + 300 }, [theirs]: { ...w[theirs], killed: w[theirs].killed + 900, gear: { 'TNK-01': 12 } } } } }; });
    const e = (id: string, headline: string, kind: string, severity = 'MEDIUM') => ({ id, gameDate: '1 Jan 2026', category: 'MILITARY', severity, headline, kind }) as never, fresh = [e('b1', 'Victory at Lahore', 'battle', 'HIGH'), e('x1', 'Market ready in Agra', 'works'), e('x2', 'Market ready in Pune', 'works')];
    useNotificationStore.getState().push(e('decide:t', 'The miners want an answer', 'answer')); useNotificationStore.getState().push(e('b1', 'Victory at Lahore', 'battle', 'HIGH'));
    const r = makeReport(me, 2, '8 Jan 2026', h, before, fresh, { change: -2e8, lines: [{ label: 'Weapons', amount: -2e8 }] }), of = (id: string) => r.parts.find((p) => p.id === id)?.lines ?? [];
    ok(r.big && of('land').length === 2 && of('land').some((l) => l.tone === 1) && of('land').some((l) => l.tone === -1), of('land').map((l) => l.says).join('; '));
    ok(r.toll?.foe === 'PAK' && Math.round(r.toll.ours.killed) === 300 && r.toll.theirs.killed > 500 && r.toll.theirs.machines > 6, `ours ${r.toll?.ours.killed}, theirs about ${r.toll?.theirs.killed}`);
    ok(of('answer').some((l) => !!l.ask && /miners/.test(l.says)) && of('fights')[0]?.tone === 1 && of('done').length === 1 && of('done')[0].value === '2 times', 'the question has its button, the battle is told, two markets are one line');
    ok(r.parts.every((p) => p.lines.every((l) => !!l.open && !TEXT.test(`${l.says} ${l.value ?? ''}`))), 'every line leads somewhere, in plain words');
    useNotificationStore.getState().reported(); const left = useNotificationStore.getState().toasts; ok(left.length === 1 && left[0].kind === 'answer', 'the desk keeps the question only');
  });
}
