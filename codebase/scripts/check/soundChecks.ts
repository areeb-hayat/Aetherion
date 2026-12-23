/** Sound (docs/SPEC_SHIP.md 12): every moment has its music, every order its sound, and every file its author. What it sounds like is judged by ear in the app. */
import { createElement } from 'react';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { CREDITS, FX_IDS, MUSIC, ORDER_FX, PIECES, SOUND, type Mood } from '@/config/sound';
import { battleSound, newsSound } from '@/features/audio/AudioHost';
import { untilBeat } from '@/features/audio/engine';
import { forgetFights, isNight, moodNow } from '@/features/audio/mood';
import { Credits } from '@/features/menu/Credits';
import { capitalProvinceOf } from '@/sim/territory';
import { neighbours } from '@/sim/graph';
import { domainOfType } from '@/sim/units';
import { build, buildOptions } from '@/store/buildings';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { startResearch, techTree } from '@/store/research';
import { useReign } from '@/store/reign';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useStatecraft } from '@/store/statecraft';
import { order, undoLast, useOrders } from '@/store/undo';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useVictories } from '@/store/victories';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
export function soundChecks({ run, ok, freshCampaign }: Tools): void {
  run('sound: 1. every piece and every effect is there, with its author and licence', () => {
    const at = (f: string) => `public${f}`, size = (f: string) => (existsSync(at(f)) ? statSync(at(f)).size : 0);
    ok(PIECES.every((p) => size(p.file) > 200_000 && p.bpm > 30 && p.bpm < 260), `${PIECES.length} pieces of music: ${PIECES.filter((p) => size(p.file) <= 200_000).map((p) => p.title).join(', ') || 'none missing'}`);
    ok(FX_IDS.every((id) => size(`/audio/fx/${id}.ogg`) > 1000), `${FX_IDS.length} effects: ${FX_IDS.filter((id) => size(`/audio/fx/${id}.ogg`) <= 1000).join(', ') || 'none missing'}`);
    const files = [...readdirSync('public/audio/music').map((f) => `/audio/music/${f}`), ...readdirSync('public/audio/fx').map((f) => `/audio/fx/${f}`)], used = new Set([...PIECES.map((p) => p.file), ...FX_IDS.map((id) => `/audio/fx/${id}.ogg`)]);
    ok(files.every((f) => used.has(f)), `and no file nobody plays: ${files.filter((f) => !used.has(f)).join(', ') || 'none'}`);
    const paper = readFileSync('../CREDITS.md', 'utf8'), screen = renderToStaticMarkup(createElement(Credits));
    ok(PIECES.every((p) => paper.includes(p.title) && screen.includes(p.title)), 'each piece is named in CREDITS.md and on the credits screen');
    ok(/Kevin MacLeod/.test(screen) && /By Attribution 4\.0/.test(screen) && /Kenney/.test(paper) && CREDITS.every((c) => c.who && c.licence && c.link.startsWith('http')), 'with who made it, the licence and a link');
    const code = ['engine.ts', 'AudioHost.tsx', 'SoundControls.tsx'].map((f) => readFileSync(`src/features/audio/${f}`, 'utf8')).join('');
    ok(!/createOscillator/.test(code), 'and the game no longer hums by itself');
  });
  run('sound: 2. the music follows what happens', () => {
    freshCampaign('IND'); useSessionStore.setState({ screen: 'playing' }); forgetFights();
    const is = (m: Mood, h = 12) => moodNow(h) === m;
    ok(is('day') && is('night', 22) && is('night', 3) && isNight(SOUND.night[0]) && !isNight(SOUND.night[1]), 'calm by day, and calm by night');
    useStatecraft.setState({ ultimatums: [{ id: 'u', from: 'PAK', to: 'IND', demands: [], sentAt: 0, answerAt: 0, deadline: 1e6, state: 'sent' }] as never }); ok(is('tense'), 'tense under an ultimatum'); useStatecraft.setState({ ultimatums: [] });
    const D = useDiplomacyStore.getState(); D.act('attack', 'PAK'); const war = Object.keys(useDiplomacyStore.getState().wars).find((k) => k.includes('IND'));
    ok(!!war && (is('tense') || is('war')), 'a war without a fight is tense'); useDiplomacyStore.setState({ wars: {} });
    useVictories.setState({ won: { nation: 'IND', victory: 'economy', at: 0 }, on: false }); ok(is('victory'), 'we win'); useVictories.setState({ won: { nation: 'USA', victory: 'economy', at: 0 } }); ok(is('defeat'), 'somebody else wins');
    useVictories.setState({ on: true }); ok(is('day'), 'and we play on in peace'); useVictories.setState({ won: null, on: false });
    useReign.setState({ end: { cause: 'conquest', why: '', date: '', view: {} as never } }); ok(is('defeat'), 'our country falls'); useReign.setState({ end: null });
    useSessionStore.setState({ screen: 'menu' }); ok(is('title'), 'and the menu has its own'); useSessionStore.setState({ screen: 'playing' });
    ok(Object.values(MUSIC).every((l) => l.length > 0) && SOUND.change === 4, 'every mood has music, and it changes over four seconds');
    for (const p of PIECES) for (const t of [0, 0.3, 17.21, 101.7]) { const w = untilBeat(t, p.bpm), beats = ((t + w) * p.bpm) / 60; if (w <= 0 || w > 60 / p.bpm + 1e-9 || Math.abs(beats - Math.round(beats)) > 1e-6) ok(false, `${p.title} would change off the beat at ${t}`); }
    ok(true, 'always on a beat of the piece that goes');
  });
  run('sound: 3. an order sounds like what it is, and news like how grave it is', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 5e11 }); const about = () => useOrders.getState().list.at(-1)?.about, cap = capitalProvinceOf('IND')!;
    const o = buildOptions(cap).find((x) => x.ok)!; order('Build', () => build(o.code, cap)); ok(about() === 'build', `building: ${about()}`); undoLast();
    const U = () => useUnitStore.getState(), u = U().units.find((x) => x.nation === 'IND' && domainOfType(x.type) === 'land' && !x.order && [...neighbours(x.location)].some((n) => controllerOf(n) === 'IND' && U().routeTo(x.id, n)?.route))!;
    order('Move', () => U().order(u.id, [...neighbours(u.location)].find((n) => controllerOf(n) === 'IND' && U().routeTo(u.id, n)?.route)!)); ok(about() === 'move', `marching: ${about()}`); undoLast();
    order('Study', () => startResearch(techTree('IND').find((t) => t.state === 'available')!.id)); ok(about() === 'research', `research: ${about()}`); undoLast();
    ok(new Set(Object.values(ORDER_FX)).size === Object.keys(ORDER_FX).length, 'no two kinds of order sound alike');
    ok(newsSound([{ severity: 'LOW' }, { severity: 'CRITICAL' }, { severity: 'HIGH' }]) === 'alert-high' && newsSound([{ severity: 'HIGH' }, { severity: 'INFO', kind: 'works' }]) === 'alert-mid' && newsSound([{ severity: 'INFO', kind: 'works' }]) === 'built' && newsSound([]) === null, 'a week makes one sound, that of its gravest news');
    ok(battleSound(2) === 'battle-small' && battleSound(8) === 'battle-mid' && battleSound(30) === 'battle-big', 'and a battle sounds by its size');
  });
}
