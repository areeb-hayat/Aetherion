/** Our own wonder and the film of the map (docs/SPEC_REALISM.md 18.6 and 18.7). */
import { existsSync } from 'node:fs';
import { LANDMARKS, LANDMARK_GIVES, landmarksIn, standingIn } from '@/config/landmarks';
import { OUR_WONDER, WONDER_FORMS, WONDER_FORM_IDS } from '@/config/ourWonder';
import { PROJECTS } from '@/config/projects';
import { greatCities } from '@/features/living/world/spill';
import { landmarksSeen, standsIn, watchStands } from '@/features/living/world/stands';
import { LANDMARK_MODELS } from '@/features/living/landmarks';
import { filmNow, filmWeek, useFilm } from '@/store/film';
import { forgetLandmarks, landmarkGives, watchLandmarks } from '@/store/landmarks';
import { useNotificationStore } from '@/store/notificationStore';
import { beginWonder, formTaken, wonderBrings, wonderCities, wonderName } from '@/store/ourWonder';
import { prestigeOf } from '@/store/prestige';
import { dropProject, nextStage, projectsOnMap, projectsWeek, runsOf, useProjects, whyNotProject } from '@/store/projects';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { ownersThen, useVictories, victoriesWeek } from '@/store/victories';
import { provincesOf, useWorldStore } from '@/store/worldStore';

interface Kit { run: (name: string, fn: () => void) => void; ok: (cond: boolean, msg: string) => void; freshCampaign: (id: string) => void }
const WEEK = 168, h = () => useSimStore.getState().gameHours, at = (x: number) => useSimStore.setState({ gameHours: x });

export function endChecks({ run, ok, freshCampaign }: Kit) {
  run('real: wonder 1. our own: chosen, built in stages, and then a landmark like any other', () => {
    freshCampaign('PAK'); at(WEEK); const off = watchStands(() => undefined);
    try {
      useSimStore.setState({ treasury: 9e10 }); const many = LANDMARKS.length, cities = wonderCities('PAK'), city = cities[0], cash = useSimStore.getState().treasury;
      ok(cities.length > 10 && ['Karachi', 'Lahore'].includes(city.name) && cities.every((c) => c.people >= OUR_WONDER.people), `${cities.length} cities can carry one, ${city.name} first`);
      ok(WONDER_FORM_IDS.every((f) => [0, 1, 2, 3, 4].every((k) => LANDMARK_MODELS.includes(WONDER_FORMS[f].shape(k).piece) && existsSync(`src/features/living/pictures/lm-${WONDER_FORMS[f].shape(k).piece}.webp`))), 'each shape has a model and a photograph, for every faith');
      const r = beginWonder('tower', city, '', 0, 'safe'); ok(r.ok, `begun: ${r.reason ?? wonderName(city.name, 'tower', 0)}`);
      const stage = cash - useSimStore.getState().treasury; ok(stage > 1e7 && stage < 1e9, `the first turn of the first stage costs $${(stage / 1e6).toFixed(0)}M, and is paid when it begins`);
      ok(!beginWonder('hall', city, '', 0, 'safe').ok && formTaken('tower') && LANDMARKS.length === many, 'one at a time, and a drawing brings nobody anything');
      const seen: string[] = []; let turns = 0;
      while (runsOf('PAK').length && turns < 400) { at(h() + WEEK); turns++; projectsWeek(h()); const run_ = runsOf('PAK')[0]; if (run_?.waits !== undefined) nextStage(run_.id, 'safe'); const m = [...standsIn(city.pid).values()].flatMap((s) => (s.marks ?? []).map((x) => x.piece)).find((x) => x.startsWith('lm:our')); if (m && !seen.includes(m)) seen.push(m); }
      ok(turns >= 100 && turns <= 130, `it takes ${turns} weeks`);
      ok(seen.join(' ') === 'lm:ourWorks lm:ourRising lm:ourTower', `on the ground: ${seen.join(', ')}`);
      const l = landmarksIn(city.pid).find((x) => x.name === `${city.name} Tower`)!, g = l && landmarkGives(l), told = wonderBrings('tower', city.pid);
      ok(!!l && LANDMARKS.length === many + 1 && landmarksSeen(city.pid).includes(l) && g.holder === 'PAK' && g.trade > 0 && g.output > 0 && Math.abs(g.trade / told.trade - 1) < 0.35, `it stands, and brings $${(g.trade / 1e6).toFixed(0)}M a year from visitors, as was promised ($${(told.trade / 1e6).toFixed(0)}M)`);
      ok(projectsOnMap().some((x) => x.name === `${city.name} Tower` && x.nation === 'PAK'), 'it has its sign on the far map');
      ok(/until the next/.test(whyNotProject('PAK', 'wonder') ?? ''), `the next one: ${whyNotProject('PAK', 'wonder')}`);
      at(h() + 8766 * OUR_WONDER.apart + WEEK); ok(whyNotProject('PAK', 'wonder') === null && beginWonder('hall', cities[1], 'House of a Thousand Songs', 0, 'safe').ok && !beginWonder('tower', cities[2], '', 0, 'safe').ok, 'ten years later there may be another, but not a second tower');
      const id = runsOf('PAK')[0].id; useProjects.setState((s) => ({ runs: s.runs.map((x) => ({ ...x, stage: 1 })) })); ok(standingIn(cities[1].pid).some((x) => x.piece === 'ourWorks'), 'its works stand in its own city'); dropProject(id); ok(!standingIn(cities[1].pid).some((x) => x.piece === 'ourWorks') && !landmarksIn(cities[1].pid).some((x) => x.name === 'House of a Thousand Songs'), 'given up, nothing is left of it');
    } finally { off(); }
  });
  run('real: wonder 2. it is saved, goes to whoever takes the city, and is gone in a new campaign', () => {
    freshCampaign('PAK'); at(WEEK); const many = LANDMARKS.length, city = wonderCities('PAK')[0];
    const own = { form: 'monument' as const, piece: 'ourMonument' as const, name: 'The Indus Monument', city: city.zone, says: '', nation: 'PAK', pid: city.pid, at: h() };
    forgetLandmarks(); watchLandmarks(); useProjects.setState({ wonders: [own] }); const l = landmarksIn(city.pid).find((x) => x.name === own.name)!;
    ok(!!l && l.kind === 'cultural' && landmarkGives(l).living === LANDMARK_GIVES.cultural.living, 'read back from a save, it is a landmark again');
    const had = prestigeOf(), news = () => useNotificationStore.getState().log.filter((n) => n.headline.includes('Indus Monument')).map((n) => n.headline);
    at(h() + 24); watchLandmarks(); ok(prestigeOf() === had && !news().length, 'building one is no conquest: no second reward, no wrong news');
    useUnitStore.setState((s) => ({ control: { ...s.control, [city.pid]: 'IND' }, rev: s.rev + 1 })); at(h() + 24); watchLandmarks();
    ok(landmarkGives(l).holder === 'IND' && prestigeOf() < had && news().some((x) => /lost/.test(x)), `taken with its city: it pays India now, and we hear of it (${news().join('; ')})`);
    freshCampaign('EGY'); ok(LANDMARKS.length === many && !landmarksIn(city.pid).some((x) => x.name === own.name), 'a new campaign knows nothing of it');
    ok(PROJECTS.wonder.stages.length * PROJECTS.wonder.turns > 104 && greatCities().size > 0, 'years, not months');
  });
  run('real: film 1. every border that moved is on it, in its week, forwards and back', () => {
    freshCampaign('PAK'); const w = useWorldStore.getState(); at(WEEK); victoriesWeek(h()); filmWeek(h()); ok(!!useVictories.getState().then && !useFilm.getState().frames.length, 'nothing has moved on the first day');
    const a = provincesOf('IND').slice(0, 3), b = provincesOf('AFG').slice(0, 2), first = a.map((p) => ownersThen().get(p));
    at(5 * WEEK); w.transfer(a, 'PAK'); filmWeek(h()); at(6 * WEEK); filmWeek(h()); at(9 * WEEK); w.transfer([...b, a[0]], 'IND'); filmWeek(h());
    const f = useFilm.getState().frames; ok(f.length === 2 && f[0].h === 5 * WEEK && f[1].h === 9 * WEEK, `two weeks in which borders moved (${f.map((x) => x.h / WEEK).join(', ')})`);
    // a loaded game: the store is a new object, the memory of the last map is made again from the record
    useFilm.setState({ frames: JSON.parse(JSON.stringify(f)) }); at(10 * WEEK); filmWeek(h()); ok(useFilm.getState().frames.length === 2, 'loading a game invents nothing');
    const film = filmNow(), own = new Map(film.first); for (const c of film.changes) { ok(own.get(c.pid) === c.from, `${c.pid} was ${c.from}`); own.set(c.pid, c.to); }
    const wrong = [...own].filter(([p, n]) => n !== (useWorldStore.getState().provinces.get(p)?.nationId ?? '')); ok(film.changes.length === 6 && !wrong.length, `played to the end it is the map of today (${film.changes.length} changes, ${wrong.length} wrong)`);
    for (const c of [...film.changes].reverse()) own.set(c.pid, c.from); ok(a.every((p, i) => own.get(p) === first[i]), 'and wound back it is the first day');
    const t = performance.now(); for (let i = 0; i < 50; i++) filmWeek(h()); const quiet = (performance.now() - t) / 50; ok(quiet < 0.5, `a week without news costs ${quiet.toFixed(3)} ms`);
    freshCampaign('EGY'); ok(!useFilm.getState().frames.length, 'a new campaign starts a new film');
  });
}
