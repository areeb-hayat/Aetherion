/** The great events of the world. */
import { EVENTS, EVENT_IDS } from '@/config/worldEvents';
import { priceIndex } from '@/sim/market';
import { growthFactor, growthRate } from '@/sim/growth';
import { nationLedger } from '@/sim/nationLedger';
import { unrestImpulseOf } from './unrestOf';
import { boostRate } from '@/store/boosts';
import { playerActor } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useProjects } from '@/store/projects';
import { useResearchStore } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { dueIn, eventTurn, publishEvents, running, strike, useWorldEvents, wordsOf, worldEventsWeek } from '@/store/worldEvents';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Run = (name: string, fn: () => void) => void; type Ok = (v: boolean, says: string) => void;
const WEEK = 168, TEXT = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|[{}—]/;
export function ageChecks(run: Run, ok: Ok, k: { freshCampaign: (id: string) => void }): void {
  const set = (h: number) => { useSimStore.setState({ gameHours: h }); useEconomyStore.getState().recompute(); };
  const begin = (id: string) => { k.freshCampaign(id); set(0); return playerActor()!; };
  const gdp = (n: string) => nationLedger(n)?.gdp ?? 0;
  run('events: 1. the great events: each changes the board, ends, and is told', () => {
    for (const id of EVENT_IDS) {
      const me = begin(id === 'machine' ? 'PAK' : 'IND'), h = eventTurn(0) * WEEK; set(h); const fuel = priceIndex('oil', 1), all = [...useWorldStore.getState().nations.keys()], calm = unrestImpulseOf(me);
      if (id === 'machine') useResearchStore.setState({ done: { USA: ['datacentres'], CHN: ['datacentres'], EST: ['datacentres'], KOR: ['datacentres'], DEU: ['datacentres'], FRA: ['datacentres'] } });
      const e = strike(id, h), D = EVENTS[id]; set(h + 20 * WEEK); const up = all.filter((n) => boostRate(n, h + 20 * WEEK) > 0).length, down = all.filter((n) => boostRate(n, h + 20 * WEEK) < 0).length;
      const says = [D.says, ...D.does, D.advice].map((x) => wordsOf(e, x)); ok(!says.some((x) => TEXT.test(x)) && running(h + WEEK).length === 1 && !running(e.until + 1).length, `${D.label}: ${says.slice(1, 3).join('; ')} (${up} grow, ${down} shrink)`);
      if (id === 'oil') ok(priceIndex('oil', 1) > fuel * 1.3, `oil costs ${Math.round((priceIndex('oil', 1) / fuel - 1) * 100)}% more`); if (id === 'grain') ok(unrestImpulseOf(me) > calm, 'the poor grow restless');
      if (id === 'plague') ok(down > 150 && up === 0, 'everybody loses'); if (id === 'giant') ok(!!e.nation && e.nation !== me && boostRate(e.nation, h + 20 * WEEK) < -0.03, `${useWorldStore.getState().nations.get(e.nation!)?.name} falls`); if (id === 'heat' || id === 'machine') ok(up > 5 && down > 20, 'some win and some lose');
      if (id === 'plague' || id === 'machine') { const was = boostRate(me, h + 20 * WEEK); if (id === 'plague') useProjects.setState({ done: { [me]: { health: 1 } } }); else useResearchStore.setState({ done: { [me]: ['datacentres'] } }); useWorldEvents.setState({ week: -1 }); worldEventsWeek(h + 20 * WEEK); ok(boostRate(me, h + 40 * WEEK) > was, id + ': and what we do about it helps, even now'); }
      publishEvents(e.until + 1);
    }
  });
  run('events: 2. they come by themselves, each once before any comes again, and never the same way twice', () => {
    begin('IND'); const last = eventTurn(6); for (let t = 1; t <= last; t++) { useSimStore.setState({ gameHours: t * WEEK }); worldEventsWeek(t * WEEK); }
    const past = useWorldEvents.getState().past; ok(past.length === 7 && new Set(past.slice(0, 6).map((e) => e.id)).size === 6, past.map((e) => `${EVENTS[e.id].label} in turn ${e.from / WEEK}`).join(', '));
    const seen = new Set<string>(); for (let i = 0; i < 40; i++) { useWorldEvents.setState({ luck: i * 7919 }); seen.add([0, 1, 2].map(dueIn).join()); } ok(seen.size >= 20, `${seen.size} different courses in 40 campaigns`);
  });
}
