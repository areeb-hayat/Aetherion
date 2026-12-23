/** Slice 13: three lengths of campaign, three ages, and the great events of the world. */
import { AGES, EVENTS, EVENT_IDS, PROJECT_AGE, STORY_AGE } from '@/config/ages';
import { PACES, type PaceId } from '@/config/victories';
import { PROJECTS } from '@/config/projects';
import { opensIn } from '@/features/winning/Ages';
import { priceIndex } from '@/sim/market';
import { growthFactor, growthRate } from '@/sim/growth';
import { nationLedger } from '@/sim/nationLedger';
import { unrestImpulseOf } from './unrestOf';
import { ageAt, ageStart, techNotYet } from '@/store/age';
import { boostRate } from '@/store/boosts';
import { buildOptions } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { paceNow } from '@/store/pace';
import { offered, stageOf, useProjects, whyNotProject } from '@/store/projects';
import { researchRate, startResearch, techTree, useResearchStore } from '@/store/research';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { ripe } from '@/store/stories';
import { dueIn, eventTurn, publishEvents, running, strike, useWorldEvents, wordsOf, worldEventsWeek } from '@/store/worldEvents';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Run = (name: string, fn: () => void) => void; type Ok = (v: boolean, says: string) => void;
const WEEK = 168, TEXT = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|[{}—]/;
export function ageChecks(run: Run, ok: Ok, k: { freshCampaign: (id: string) => void }): void {
  const set = (h: number) => { useSimStore.setState({ gameHours: h }); useEconomyStore.getState().recompute(); };
  const begin = (id: string, pace: PaceId) => { k.freshCampaign(id); useSessionStore.setState((s) => ({ options: { ...s.options, pace } })); set(0); return playerActor()!; };
  const gdp = (n: string) => nationLedger(n)?.gdp ?? 0;
  run('ages: probe', () => { if (!process.env.G) { ok(true, 'only with G'); return; } for (const p of Object.keys(PACES) as PaceId[]) { begin('IND', p); for (const n of ['IND', 'USA', 'CHN', 'EST']) { const g: string[] = []; for (const y of [0.5, 1, 2, 3, 5, 10, 15]) { set(y * 52 * WEEK); g.push(`${y}: ${growthFactor(n, y).toFixed(3)}/${(growthRate(n, y) * 100).toFixed(1)}`); } console.log(p, n, g.join('  ')); } } });
  run('ages: 1. a shorter campaign does more in a turn, and movement stays the same', () => {
    const got = (Object.keys(PACES) as PaceId[]).map((p) => {
      const some = ['IND', 'USA', 'CHN', 'EST', 'BRA', 'NGA'], me = begin('IND', p), g0 = some.map(gdp), o = buildOptions(provincesOf(me)[0])[0], stage = stageOf(me, 'learning', 'safe'), r = researchRate(me); set(260 * WEEK);
      return { p, speed: paceNow().speed, growth: some.reduce((t, n, i) => t + Math.log(gdp(n) / g0[i]), 0) / some.length / 5, days: o.days, cost: o.cost, turns: stage.turns, price: stage.cost, research: r };
    });
    const by = Object.fromEntries(got.map((x) => [x.p, x])) as Record<PaceId, (typeof got)[0]>, near = (a: number, b: number, off = 0.12) => Math.abs(a / b - 1) < off;
    for (const p of ['evening', 'grand'] as const) {
      const a = by[p], n = by.evenings;
      ok(a.growth / n.growth > (p === 'evening' ? 2 : 0.4) && a.growth / n.growth < (p === 'evening' ? 4 : 0.85), `${PACES[p].label}: output grows ${(a.growth * 100).toFixed(1)}% a year in six countries, ${(n.growth * 100).toFixed(1)}% by the normal rules`);
      ok(near(a.research / n.research, a.speed) && near(n.turns / a.turns, a.speed, 0.2) && near(n.price / a.price, a.speed) && near(n.cost / a.cost, a.speed), `...study, projects and prices go ${a.speed} times as fast (a stage takes ${a.turns} turns, not ${n.turns})`);
    }
  });
  run('ages: 2. rise, rivalry, reckoning: each opens its own', () => {
    for (const p of Object.keys(PACES) as PaceId[]) {
      begin('IND', p); const at = [0, 1, 2].map(ageStart); ok(at[0] === 0 && at[1] < at[2] && at[2] < PACES[p].turns * 0.75, `${PACES[p].label}: the ages begin in turns 1, ${at[1]} and ${at[2]} of ${PACES[p].turns}`);
      set(at[1] * WEEK - 1); const before = ageAt(); set(at[1] * WEEK); ok(before === 0 && ageAt() === 1, 'to the turn');
    }
    const me = begin('IND', 'evenings'); useResearchStore.setState({ done: { [me]: ['satellites', 'hydrogen', 'datacentres', 'drones', 'mediumMissiles'] } });
    for (const i of [0, 1, 2] as const) {
      set(ageStart(i) * WEEK); const o = opensIn(i); if (i) ok(o.projects.length > 1 && o.weapons.length > 2 && o.crises.length > 1, `${AGES[i].label}: ${o.projects.join(', ')}; ${o.weapons.join(', ')}; ${o.crises.join(', ')}`);
      for (const [w, a] of Object.entries(PROJECT_AGE)) ok(/Opens with/.test(whyNotProject(me, w as 'space') ?? '') === a > i, `${PROJECTS[w as 'space'].label} ${a > i ? 'waits' : 'is open'}: ${whyNotProject(me, w as 'space') ?? 'yes'}`);
      for (const [s, a] of Object.entries(STORY_AGE)) if (a > i) ok(!ripe(s as 'bank', me, ageStart(i) * WEEK), 'its crises too');
    }
    ok(offered(me).length > 10, 'and all of them are offered from the start, with the reason');
    set(0); const late = techTree(me).filter((t) => t.why?.startsWith('Opens with')); ok(late.length > 8 && late.every((t) => !startResearch(t.id).ok && !TEXT.test(t.why!)), `${late.length} studies wait: ${late[0].name}: ${late[0].why}`); set(ageStart(2) * WEEK); ok(!techTree(me).some((t) => t.why?.startsWith('Opens with')) && !techNotYet(2038), 'none in the last age');
  });
  run('ages: 3. the great events: each changes the board, ends, and is told', () => {
    for (const id of EVENT_IDS) {
      const me = begin('IND', 'evenings'), h = eventTurn(EVENTS[id].age) * WEEK; set(h); const fuel = priceIndex('oil', 1), all = [...useWorldStore.getState().nations.keys()], calm = unrestImpulseOf(me);
      if (id === 'machine') useResearchStore.setState({ done: { USA: ['datacentres'], CHN: ['datacentres'], EST: ['datacentres'], KOR: ['datacentres'], DEU: ['datacentres'], FRA: ['datacentres'] } });
      const e = strike(id, h), D = EVENTS[id]; set(h + 20 * WEEK); const up = all.filter((n) => boostRate(n, h + 20 * WEEK) > 0).length, down = all.filter((n) => boostRate(n, h + 20 * WEEK) < 0).length;
      const says = [D.says, ...D.does, D.advice].map((x) => wordsOf(e, x)); ok(!says.some((x) => TEXT.test(x)) && running(h + WEEK).length === 1 && !running(e.until + 1).length, `${D.label}: ${says.slice(1, 3).join('; ')} (${up} grow, ${down} shrink)`);
      if (id === 'oil') ok(priceIndex('oil', 1) > fuel * 1.3, `oil costs ${Math.round((priceIndex('oil', 1) / fuel - 1) * 100)}% more`); if (id === 'grain') ok(unrestImpulseOf(me) > calm, 'the poor grow restless');
      if (id === 'plague') ok(down > 150 && up === 0, 'everybody loses'); if (id === 'giant') ok(!!e.nation && e.nation !== me && boostRate(e.nation, h + 20 * WEEK) < -0.03, `${useWorldStore.getState().nations.get(e.nation!)?.name} falls`); if (id === 'heat' || id === 'machine') ok(up > 5 && down > 20, 'some win and some lose');
      if (id === 'plague' || id === 'machine') { const was = boostRate(me, h + 20 * WEEK); if (id === 'plague') useProjects.setState({ done: { [me]: { health: 1 } } }); else useResearchStore.setState({ done: { [me]: ['datacentres'] } }); useWorldEvents.setState({ week: -1 }); worldEventsWeek(h + 20 * WEEK); ok(boostRate(me, h + 40 * WEEK) > was, 'and what we do about it helps, even now'); }
      publishEvents(e.until + 1);
    }
  });
  run('ages: 4. one in each age, by itself, and different campaigns bring different ones', () => {
    begin('IND', 'evening'); for (let t = 1; t <= PACES.evening.turns; t++) { useSimStore.setState({ gameHours: t * WEEK }); worldEventsWeek(t * WEEK); }
    const past = useWorldEvents.getState().past; ok(past.length === 3 && past.every((e, i) => e.age === i), past.map((e) => `${EVENTS[e.id].label} in turn ${e.from / WEEK}`).join(', '));
    const seen = new Set<string>(); for (let i = 0; i < 40; i++) { useWorldEvents.setState({ luck: i * 7919 }); seen.add(([0, 1, 2] as const).map(dueIn).join()); } ok(seen.size >= 6, `${seen.size} different courses in 40 campaigns`);
  });
}
