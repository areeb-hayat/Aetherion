/** The limits of docs/SPEC_REALISM.md 17 that hold without a screen. What needs one (pictures a second, a province's paper, opening the game) is measured in the window by scripts/play/speed.mjs. */
import { measured, PIECES, type PieceId } from '@/features/living/pieces';
import sizes from '@/features/living/sizes.json';
import { SIM } from '@/config/gameConfig';
import { makeWeek } from '@/engine/week';
import { bites, whole, type Bits } from '@/sim/bits';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { provinceBooks } from '@/store/provinceBooks';
import { useEconomyStore } from '@/store/economyStore';
import { useSimStore } from '@/store/simStore';
import { provincesOf } from '@/store/worldStore';
import { useUnitStore } from '@/store/unitStore';
import { enginesOf } from '@/store/provinceLife';
import { bestOf, load } from './timing';

/** Drawing one picture of the map, ms, measured in the window (scripts/play/war.mjs: 144 of them a second fit while the week passes). */
const DRAWN = 6.7;
interface Kit { run: (name: string, fn: () => void) => void; ok: (cond: boolean, msg: string) => void; freshCampaign: (id: string) => void }
export function speedChecks({ run, ok, freshCampaign }: Kit): void {
  run('real: speed 1. the size of every model is stored with the game, and is right', () => {
    const now = measured(), had = sizes as unknown as Record<string, [number, number]>, off = Object.keys(now).filter((k) => !had[k] || Math.abs(had[k][0] - now[k][0]) > 1e-3 || Math.abs(had[k][1] - now[k][1]) > 1e-3);
    ok(off.length === 0 && Object.keys(had).length === Object.keys(now).length, `${Object.keys(now).length} models (else: node scripts/art/bake-sizes.mjs)${off.length ? `, wrong: ${off.slice(0, 5).join(', ')}` : ''}`);
    ok((Object.keys(PIECES) as PieceId[]).every((k) => PIECES[k].reach() > 0), 'and each has one');
  });
  run('real: speed 2. a long job in small bites does the same things in the same order', () => {
    const did: string[] = []; function* long(tag: string): Bits { for (let i = 0; i < 4; i++) { did.push(tag + i); yield; } did.push(`${tag}end`); }
    whole(long('a')); const queue: (() => void | (() => void)[])[] = [bites(() => long('b')), () => void did.push('after')]; let runs = 0; while (queue.length) { const rest = queue.shift()!(); runs++; if (rest) queue.unshift(...rest); }
    ok(did.join() === 'a0,a1,a2,a3,aend,b0,b1,b2,b3,bend,after' && runs === 6, `${runs} bites: ${did.slice(5).join(' ')}`);
  });
  /** Weeks as the game plays them on a screen of 60 pictures a second: how long each takes to watch, the work of each, and the longest hold of a single picture. A picture lasts the work and its drawing, and never less than 16.7 ms. */
  const weeks = (n: number) => {
    let hour = useSimStore.getState().gameHours; const work: number[] = [], holds: number[] = [], watched: number[] = [];
    for (let w = 0; w < n; w++) {
      const week = makeWeek({ hour: () => hour, advance: (h) => { hour = h; useSimStore.setState({ gameHours: h }); }, held: () => false, done: () => {} }, (Math.floor(hour / 168) + 1) * 168, 0); let sum = 0, at = 0;
      for (let over = false; !over;) { const t0 = performance.now(); over = week.frame(at); const t = performance.now() - t0; sum += t; holds.push(t); at += Math.max(16.7, t + DRAWN); }
      work.push(sum); watched.push(at);
    }
    const at = (l: number[], q: number) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * q))];
    return { week: at(work.slice(1), 0.95), watch: at(watched.slice(1), 0.95), hold: at(holds, 0.999), most: Math.max(...holds) };
  };
  run('performance: a turn takes a second in peace and two in a world war, and no picture waits long', () => {
    const k = load();
    let peace = { week: 1e9, watch: 1e9, hold: 1e9, most: 1e9 }; bestOf(2, () => { freshCampaign('POL'); weeks(2); const r = weeks(26); if (r.week < peace.week) peace = r; return r.week; }, (v) => v < 200);
    ok(SIM.weekMs <= 1000 && peace.watch < 1000 * k, `peace: ${Math.round(peace.watch)} ms to watch, ${Math.round(peace.week)} ms of work in a heavy week`); ok(peace.hold < 50 * k, `longest hold ${peace.hold.toFixed(0)} ms (once ${peace.most.toFixed(0)})`);
    let war = { week: 1e9, watch: 1e9, hold: 1e9, most: 1e9 }; bestOf(2, () => {
      freshCampaign('POL'); const D = useDiplomacyStore.getState(), h = useSimStore.getState().gameHours;
      for (const n of ['RUS', 'USA', 'DEU', 'FRA', 'GBR', 'UKR', 'CHN', 'TUR', 'ITA', 'JPN', 'KOR', 'PRK', 'IRN', 'IND', 'PAK']) useUnitStore.getState().ensureOrbat(n);
      D.aiAct('RUS', 'UKR', 'declare_war', 'x'); D.aiAct('CHN', 'JPN', 'declare_war', 'x'); D.aiAct('IND', 'PAK', 'declare_war', 'x');
      for (const n of ['POL', 'DEU', 'FRA', 'GBR', 'USA', 'ITA', 'TUR']) useDiplomacyStore.getState().joinWar('RUS|UKR', 'defender', n, true, 'x', h); for (const n of ['USA', 'KOR']) useDiplomacyStore.getState().joinWar('CHN|JPN', 'defender', n, true, 'x', h); useDiplomacyStore.getState().joinWar('CHN|JPN', 'attacker', 'PRK', true, 'x', h);
      weeks(2); const r = weeks(14); if (r.week < war.week) war = r; return r.week;
    }, (v) => v < 600);
    ok(Object.keys(useDiplomacyStore.getState().wars).length >= 2, `${Object.keys(useDiplomacyStore.getState().wars).length} great wars at once, ${useUnitStore.getState().units.length} units on the map`);
    // three great wars at once, the slowest week in twenty: 2.3 s since 0.13 (2 before)
    ok(war.watch < 2300 * k, `world war: ${Math.round(war.watch)} ms to watch, ${Math.round(war.week)} ms of work in a heavy week`); ok(war.hold < 50 * k, `longest hold ${war.hold.toFixed(0)} ms (once ${war.most.toFixed(0)})`);
  });
  run('performance: a province\'s figures are there at once', () => {
    freshCampaign('CHN'); useEconomyStore.getState().recompute(); const k = load(), own = provincesOf(playerActor()!); let first = 1e9, again = 1e9;
    bestOf(3, () => { useSimStore.setState((s) => ({ gameHours: s.gameHours + 24 })); const t0 = performance.now(); provinceBooks(); const t1 = performance.now(); for (const p of own.slice(0, 40)) { provinceBooks().get(p); enginesOf(p); } const t2 = performance.now(); first = Math.min(first, t1 - t0); again = Math.min(again, (t2 - t1) / 40); return first; }, (v) => v < 20);
    ok(first < 40 * k && again < 4 * k, `the books of all ${own.length} provinces of China once a day ${first.toFixed(1)} ms, then ${again.toFixed(2)} ms each`);
  });
}
