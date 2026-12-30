/** Slice 15: the first ten minutes. Every country can be judged before the start, three things light up in turn, and by turn 5 there is a building, a deal, a rival and a story. */
import { initAiScheduler } from '@/sim/aiScheduler';
import { createElement } from 'react';
import { existsSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { NAME, VERSION } from '@/config/meta';
import { HARDNESS, RECOMMENDED } from '@/config/start';
import { STOCKS } from '@/config/stockpiles';
import { Lesson, steps, Welcome } from '@/features/menu/Welcome';
import { NewGameSetup } from '@/features/menu/NewGameSetup';
import { MainMenu } from '@/features/menu/MainMenu';
import { PROMISE, report } from '@/features/menu/SpeedTest';
import { hasNoGovernment } from '@/sim/sovereignty';
import { usePages } from '@/store/pages';
import { askBuild, confirmNow } from '@/store/askOrder';
import { build } from '@/store/buildings';
import { buildOptions, useBuildingStore } from '@/store/buildings';
import { CAMPAIGN } from '@/store/campaignStores';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { startCampaign } from '@/features/menu/startCampaign';
import { blowUp } from '@/store/ways';
import { dealIdea, sendDeal } from '@/store/dealDesk';
import { lessonNow, litNow, showLesson, useFirstSteps, watchFirstSteps } from '@/store/firstSteps';
import { closeFactory, openReady, useFactory } from '@/store/factoryOpen';
import { closeMeeting, openMeeting } from '@/store/meeting';
import { useSettingsStore } from '@/store/settingsStore';
import { hintsNow } from '@/store/hints';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { startCard } from '@/store/startCard';
import { useStories } from '@/store/stories';
import { useTurns } from '@/store/turns';
import { useUIStore } from '@/store/uiStore';
import { useVictories } from '@/store/victories';
import { usePlants } from '@/store/plants';
import { useWorldStore } from '@/store/worldStore';

interface Kit { run: (name: string, fn: () => void) => void; ok: (cond: boolean, what: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void }
const html = (c: Parameters<typeof createElement>[0]): string => renderToStaticMarkup(createElement(c)), BAD = /[A-Z]{2,}_[A-Z]+|undefined|NaN|Infinity|\[object|[{}—]/;
/** Five starts, small to large. */
const FIVE = ['EST', 'NLD', 'EGY', 'BRA', 'USA'];

export function startChecks({ run, ok, freshCampaign, play }: Kit): void {
  run('start: 1. every country has a card: five bars, what helps, what threatens, how hard', () => {
    freshCampaign('IND'); const all = [...useWorldStore.getState().nations.keys()].filter((n) => !hasNoGovernment(n)), cards = all.map((n) => [n, startCard(n)] as const).filter((x) => x[1]);
    const bad = cards.filter(([, c]) => !c!.strengths.length || !c!.dangers.length || c!.strengths.length > 3 || c!.dangers.length > 3 || [...c!.strengths, ...c!.dangers].some((x) => BAD.test(x) || x.length > 70) || Object.values(c!.bars).some((b) => !(b.level >= 0 && b.level <= 1)));
    ok(cards.length > 190 && !bad.length, `${cards.length} cards${bad.length ? `, wrong: ${bad.slice(0, 3).map(([n, c]) => `${n} ${c!.strengths.concat(c!.dangers).join('; ')}`).join(' | ')}` : ''}`);
    const count = HARDNESS.map((h) => cards.filter(([, c]) => c!.hard === h).length); ok(count.every((k) => k >= 5), `how hard: ${HARDNESS.map((h, i) => `${h.label} ${count[i]}`).join(', ')}`);
    const six = RECOMMENDED.map((r) => startCard(r.id)!); ok(six.length === 6 && six.every(Boolean), 'six are recommended'); ok(six[0].hard === HARDNESS[0] && six[5].points > six[0].points, 'the first of them is a gentle start, the last is not');
    for (const [i, r] of RECOMMENDED.entries()) ok(true, `(${r.id}: ${six[i].hard.label}, ${six[i].points.toFixed(1)}; + ${six[i].strengths.join('; ')}; - ${six[i].dangers.join('; ')})`);
    ok(startCard('PAK')!.dangers.some((d) => /India/.test(d)) && startCard('EST')!.dangers.some((d) => /Russia/.test(d)), 'Pakistan fears India, and Estonia Russia');
  });
  run('start: 2. five things light up in turn, and each goes out when it is done', () => {
    for (const me of [...FIVE, 'IND', 'DEU']) {
      freshCampaign(me); useFirstSteps.setState({ at: null }); useUIStore.setState({ subject: null, confirm: null }); const stop = watchFirstSteps(); useFirstSteps.setState({ at: 0 });
      const a = litNow(), rings = hintsNow(); ok(!!a?.stock && rings.stocks.size === 1 && !rings.places.size && !rings.end && !BAD.test(html(Welcome)), `${me}: "${a?.text}"`);
      if (a?.stock) useUIStore.getState().openSubject({ kind: 'stock', id: a.stock }); const b = litNow();
      if (b?.chance) { ok(hintsNow().chance === b.chance && b.chance.gain > 0, `${me}: a place to build ${b.chance.name} for ${STOCKS[a!.stock!].label.toLowerCase()}`); askBuild(b.chance); const w = usePages.getState().now; if (w?.kind === 'build' && w.code) build(w.code, w.pid); usePages.setState({ now: null }); const o = buildOptions(b.chance.pid).find((x) => x.code === b.chance!.code); ok((litNow()?.step ?? 0) >= 2, `${me}: ${o?.reason ?? 'built'}`); }
      const f = litNow(); if (f?.step === 2) { ok(!!f.mark && hintsNow().mark === f.mark, `${me}: ${f.mark!.label}`); f.mark!.run(); ok(useFactory.getState().at !== null && litNow()?.step === 2, `${me}: the factory is open`); closeFactory(); }
      const m = litNow(); ok(m?.step === 3 && !!m.mark, `${me}: ${m?.mark?.label}`); m!.mark!.run(); const them = useUIStore.getState().thing; ok(them?.kind === 'nation', `${me}: its card is open`); openMeeting(String(them!.id)); closeMeeting();
      const c = litNow(); ok(!!c?.end && hintsNow().end === true, `${me}: then End turn`);
      useTurns.setState({ running: true }); useTurns.setState({ running: false }); ok(litNow() === null && !hintsNow().end, `${me}: and then no more`); stop();
    }
  });
  run('start: 2b. a finished unit and a first war are explained once, and never again', () => {
    freshCampaign('PAK'); useFirstSteps.setState({ at: null }); useSettingsStore.getState().set({ taught: [], showTutorial: true }); const stop = watchFirstSteps(); ok(lessonNow() === null, 'nothing in peace');
    usePlants.setState((s) => ({ made: { ...s.made, PAK: { ...(s.made.PAK ?? {}), 'AIR-02': 18 } } })); ok(lessonNow() === 'ready' && !BAD.test(html(() => Lesson({ id: 'ready' }))), 'a squadron is ready'); showLesson('ready'); ok(useFactory.getState().ready && lessonNow() === null, 'the ready row is open, and it is not said again'); openReady(false);
    useDiplomacyStore.getState().aiAct('IND', 'PAK', 'declare_war', 'test'); ok(lessonNow() === 'war', 'war is explained'); showLesson('war'); const p = useUIStore.getState().selectedProvinceId; ok(p !== null && useWorldStore.getState().provinces.get(p)?.nationId === 'IND' && lessonNow() === null, 'an Indian province near us is open'); stop();
    useSettingsStore.getState().set({ taught: [], showTutorial: false }); ok(lessonNow() === null, 'whoever turned the steps off is told nothing'); useSettingsStore.getState().set({ showTutorial: true });
  });
  run('start: 3. by turn 5 there is a building, a deal and a story', () => {
    for (const me of FIVE) {
      freshCampaign(me); const when: Record<string, number> = {}, mark = (k: string, t: number) => { when[k] ??= t; }, h = () => useSimStore.getState().gameHours;
      const look = (t: number) => {
        useFirstSteps.setState({ at: 1 }); const c = litNow()?.chance; useFirstSteps.setState({ at: null }); if (!when.building && c) { askBuild(c); const w = usePages.getState().now; if (w?.kind === 'build' && w.code) build(w.code, w.pid); usePages.setState({ now: null }); }
        if (Object.values(useBuildingStore.getState().sites).flat().some((s) => s.nation === me && s.since !== undefined ? true : s.nation === me)) mark('building', t);
        if (!when.deal) { const i = dealIdea(); if (i && sendDeal(i.deal).ok) mark('deal', t); }
        if (useStories.getState().live.length) mark('story', t);
      };
      look(1); play(28 / 360, (d) => { if (d % 7 === 0) look(1 + d / 7); });
      ok(['building', 'deal', 'story'].every((k) => when[k] <= 5), `${me}: ${['building', 'deal', 'story'].map((k) => `${k} ${when[k] ? `in turn ${when[k]}` : 'not yet'}`).join(', ')}${h() < 0 ? '!' : ''}`);
    }
  });
  run('start: 5. a new campaign finds nothing of the last one', () => {
    // (what each store would save; `rev` only counts changes)
    const saved = () => CAMPAIGN.map((s) => { const o = s.persist.getOptions(); return [o.name ?? '', JSON.stringify(o.partialize ? o.partialize(s.getState() as never) : s.getState()).replace(/"rev":\d+/g, '')] as const; });
    const begin = () => { useSimStore.setState({ gameHours: 0 }); startCampaign('GBR'); useSimStore.setState({ gameHours: 0 }); initAiScheduler(0); return saved(); }; // (the engine starts the world's clockwork)
    begin(); const first = begin();
    useDiplomacyStore.getState().aiAct('GBR', 'FRA', 'declare_war', 'test'); useDiplomacyStore.getState().aiAct('RUS', 'UKR', 'declare_war', 'test'); blowUp('channel', 'GBR'); play(0.4);
    const moved = saved().filter((x, i) => x[1] !== first[i][1]).length, again = begin(), left = again.flatMap((x, i) => { const f = first[i][1], y = x[1]; if (y === f) return []; let k = 0; while (y[k] === f[k]) k++; return [`${x[0]} (${f.slice(Math.max(0, k - 30), k + 30)} -> ${y.slice(Math.max(0, k - 30), k + 30)})`]; });
    ok(moved > 40 && left.length === 0, `${moved} of ${first.length} books were written in, ${left.length ? `and these were not cleared: ${left.join(', ')}` : 'and every one is clean again'}`);
    freshCampaign('IND');
  });
  run('start: 4. the title, the choice and the speed test say what is true', () => {
    freshCampaign('IND'); const src = ['package.json', 'src-tauri/tauri.conf.json', 'src-tauri/Cargo.toml'].map((f) => readFileSync(f, 'utf8').match(/^\s*"?version"?\s*[:=]\s*"([^"]+)"/m)?.[1]);
    ok(src.every((v) => v === VERSION), `one version everywhere: ${[VERSION, ...src].join(', ')}`);
    ok(!/every province/i.test(JSON.stringify(steps())) && /Five ways/.test(JSON.stringify(steps())), '"take every province" is no longer the advice');
    useSessionStore.setState({ setupNationId: 'IND' }); const setup = html(NewGameSetup), title = html(MainMenu); useSessionStore.setState({ setupNationId: null });
    ok(RECOMMENDED.every((r) => setup.includes(useWorldStore.getState().nations.get(r.id)!.name)) && /Strengths/.test(setup) && /Dangers/.test(setup) && /Our aims|aims/i.test(setup) && !/How long|Standard|Grim/.test(setup) && /as India/.test(setup), 'six countries, the card with how hard it is and what it sets out to do, Start, and nothing else to choose');
    ok(['Continue', 'New game', 'Load', 'Settings'].every((x) => title.includes(x)), 'the title has its four ways in'); ok(!existsSync('src/features/menu/XRayWorld.tsx'), 'and no drawing of a map');
    const home = readFileSync('src/features/menu/MainMenu.tsx', 'utf8');
    ok(title.indexOf('data-testid="title"') < title.indexOf('data-testid="logo"') && title.includes(NAME) && existsSync('public/film/home.jpg') && !/framer-motion|animat|transition/.test(home) && (readFileSync('src/index.css', 'utf8').split('/* The home screen (docs/SPEC_REALISM.md 9)')[1].match(/^.*animation.*$/gm) ?? []).every((l) => /data-opening='(rest|skip)'/.test(l) && !/infinite/.test(l)), 'the menu stands left, the logo right, and nothing on the home screen moves, but for its one entrance after the film');
    ok(/if \(title && this\.warm-- <= 0\)/.test(readFileSync('src/map/core/GlobeScene.ts', 'utf8')), 'the globe behind it rests');
    const page = readFileSync('index.html', 'utf8'), film = readFileSync('src/features/menu/opening.ts', 'utf8'), map = readFileSync('src/map/FlatMap.tsx', 'utf8');
    ok(page.indexOf('id="opening"') < page.indexOf('main.tsx') && ['daisy.mp4', 'rest.mp4', 'daisy.jpg'].every((f) => existsSync(`public/film/${f}`) && (film + page).includes(`/film/${f}`)) && /<video muted loop/.test(page) && /'Press any key'/.test(film), 'the film stands before the game is read, and goes round until a key is pressed');
    ok(/openingReady\(\)/.test(map) && /openingGone\(\)/.test(map) && /openingGone\(\)/.test(readFileSync('src/features/menu/SafetyNet.tsx', 'utf8')), 'and goes when the world is read, or when the player has to see that something failed');
    const text = report([{ name: 'World', pictures: 144, stop: 9 }], { card: 'NVIDIA GeForce RTX 3060', width: 1920, height: 1080, cores: 12, graphics: 'auto', week: { ms: 1650, stop: 40 } });
    ok(/RTX 3060/.test(text) && /144 pictures a second/.test(text) && /1\.65 s/.test(text) && PROMISE.pictures === 60, 'the speed test writes what we need to know, and nothing about the player');
  });
}
