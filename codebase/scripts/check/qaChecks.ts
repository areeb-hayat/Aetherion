/** What the playtest of 2026-12-24 found (docs/reports/qa-pakistan/LOG.md), each kept from coming back. */
import { dirKey, pairKey } from '@/sim/diplomacy';
import { effectsOf, type Operation } from '@/sim/covert';
import { newWar } from '@/sim/war';
import { useEmblemStore } from '@/store/emblemStore';
import { nationMilitancy, usePoliticsStore } from '@/store/politicsStore';
import { useRegimeStore } from '@/store/regimeStore';
import { legitimacyOf, legitimacyParts } from '@/sim/regime';
import { useWorldStore } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { gloried, mourned, useWarMood } from '@/store/warMood';
import { angerCauses } from '@/sim/pops';
import { popFactsFor } from '@/sim/popsView';
import { prideOf } from '@/sim/moods';
import { civiliansKilled } from '@/store/warfare';
import { assaultPlan } from '@/store/assault';
import { frontierWith } from '@/store/landWar';
import { controllerOf, gunsQuiet, mapEnemies, useUnitStore } from '@/store/unitStore';
import { provincesOf } from '@/store/worldStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { nextTurnMoney } from '@/store/nextTurn';
import { lineOf, plantsOf, usePlants } from '@/store/plants';
import { useSimStore } from '@/store/simStore';
import { setBuyOrder, useMarket } from '@/store/stockTrade';
import { stockView } from '@/store/stockpiles';
import type { StockId } from '@/config/stockpiles';
import { order, undoLast } from '@/store/undo';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
const m = (n: number) => `${Math.round(n / 1e6)}m`;

export function qaChecks({ run, ok, freshCampaign, play }: Tools) {
  const D = () => useDiplomacyStore.getState(), cash = () => useSimStore.getState().treasury;

  run('qa: undo takes back what they think of us too, not only the money', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 2e10 });
    for (let i = 0; i < 2; i++) {
      const regard = D().opinionOf('SAU', 'PAK'), had = cash(), raw = D().deltas[dirKey('SAU', 'PAK')] ?? 0;
      order('Improve relations', () => D().act('improve', 'SAU'));
      const up = D().opinionOf('SAU', 'PAK');
      ok(up > regard && cash() < had, `it costs ${m(had - cash())} and warms them from ${regard.toFixed(1)} to ${up.toFixed(1)}`);
      undoLast();
      ok(Math.abs(cash() - had) < 1 && Math.abs(D().opinionOf('SAU', 'PAK') - regard) < 1e-6, `undone: ${m(cash() - had)} and ${D().opinionOf('SAU', 'PAK').toFixed(1)} (deltas ${raw} to ${D().deltas[dirKey('SAU', 'PAK')] ?? 0})`);
    }
  });

  run('qa: the header says what the next turn brings, and moves with a deal and a plant order at once', () => {
    freshCampaign('PAK');
    const before = nextTurnMoney().total;
    useMarket.setState((s) => ({ contracts: [...s.contracts, { id: 'qa', partner: 'CHN', give: { bag: { RARE: 1 } }, get: { money: 5e7 }, turnsLeft: 13, since: s.turn, arrives: 1 } as never] }));
    const deal = nextTurnMoney().total; ok(Math.abs(deal - before - 5e7) < 1, `a deal that pays 50m a turn shows at once (${m(deal - before)})`);
    const p = plantsOf('PAK').find((x) => lineOf(x.id).level > 0);
    ok(!!p, 'there is a plant');
    if (p) { usePlants.setState((s) => ({ lines: { ...s.lines, [p.id]: { ...lineOf(p.id), keep: 999, toolUntil: undefined } } })); ok(nextTurnMoney().total < deal - 1e6, `a plant put to work shows at once (${m(nextTurnMoney().total - deal)})`); }
  });

  run('qa: the goods on the header look ahead too: a deal and a standing order show at once', () => {
    freshCampaign('PAK'); play(28 / 360);
    const change = (id: StockId) => { const r = stockView('PAK').find((x) => x.id === id)!; return r.made - r.used - r.sold; }, food = change('FOOD'), oil = change('OIL');
    setBuyOrder('FOOD', false, 0.15 as never); ok(change('FOOD') < food - 100, `no food bought any more: ${food.toFixed(0)} a turn becomes ${change('FOOD').toFixed(0)}`);
    setBuyOrder('FOOD', true, 0.15 as never); ok(Math.abs(change('FOOD') - food) < 1, 'and back');
    useMarket.setState((s) => ({ contracts: [...s.contracts, { id: 'qa2', partner: 'SAU', give: { money: 1e6 }, get: { bag: { OIL: 40 } }, turnsLeft: 9, since: s.turn, arrives: 1 } as never] }));
    ok(change('OIL') > oil, `40 oil a turn by a deal: ${oil.toFixed(0)} becomes ${change('OIL').toFixed(0)}`);
  });

  run('qa: forty liars are not forty times one', () => {
    const op = (actor: string): Operation => ({ id: actor, actor, target: 'PAK', kind: 'DISINFORMATION', at: 0, until: 100, reach: 1, sight: 0 }) as unknown as Operation;
    const one = effectsOf([op('IND')], 1).get('PAK')!, many = effectsOf(Array.from({ length: 40 }, (_, i) => op(`N${i}`)), 1).get('PAK')!;
    ok(one.legitimacy > 0 && many.legitimacy > one.legitimacy && many.legitimacy <= one.legitimacy * 1.5 + 1e-9, `one country costs us ${one.legitimacy.toFixed(1)} points of support, forty ${many.legitimacy.toFixed(1)}`);
  });

  run('qa: beaten in the field, their country is ours to deal with: the war does not end by itself', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 5e10, gameHours: 24 * 400 });
    const pk = pairKey('PAK', 'AFG'), h = useSimStore.getState().gameHours, land = provincesOf('AFG').length;
    useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pk]: { ...newWar('PAK', 'AFG', h - 24 * 300), front: 100 } }, lastWarTick: h } as never));
    for (let i = 1; i <= 21; i++) { useSimStore.setState({ gameHours: h + i * 24 }); D().tickWars(h + i * 24); }
    ok(!!D().wars[pk], 'the war is still ours to end'); ok(provincesOf('AFG').length === land, 'no land has changed hands behind our back');
  });

  run('qa: a ceasefire stops the guns', () => {
    freshCampaign('PAK'); useSimStore.setState({ gameHours: 24 * 400 });
    const pk = pairKey('PAK', 'AFG'), h = useSimStore.getState().gameHours;
    useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pk]: newWar('PAK', 'AFG', h - 24 * 100) }, lastWarTick: h } as never));
    const mine = useUnitStore.getState().units.filter((u) => u.nation === 'PAK' && u.type === 'INFANTRY').map((u) => u.id), goal = frontierWith('AFG', 'PAK').find((p) => controllerOf(p) === 'AFG')!;
    ok(mapEnemies('PAK', 'AFG') && !gunsQuiet('PAK', 'AFG') && assaultPlan(mine, goal).ok, 'at war we may attack');
    ok(D().tableAgreed(pk, { items: [], binding: true, by: 'AFG' }, h), 'terms are agreed');
    ok(gunsQuiet('PAK', 'AFG') && !assaultPlan(mine, goal).ok, `now: "${assaultPlan(mine, goal).reason}"`);
  });

  run('qa: a bombing campaign angers our people, it does not end the country', () => {
    freshCampaign('CHN'); useEmblemStore.setState({ impulses: [] });
    for (let i = 0; i < 13; i++) civiliansKilled('CHN', 'TWN', 2000);
    const felt = useEmblemStore.getState().impulses.filter((i) => i.nation === 'CHN').reduce((n, i) => n + i.points, 0);
    ok(felt > 4 && felt < 8, `13 outcries add ${felt.toFixed(1)} points of unrest, not 26`);
  });

  run('qa: one treaty at a time with the same country', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 1e11 });
    const all = ['trade_agreement', 'defence_pact', 'alliance'], signed = all.filter((id) => D().act(id, 'TUR').ok);
    ok(signed.length === 1, `signed in one turn: ${signed.join(', ') || 'none'}; next: "${D().availability(all.find((x) => !signed.includes(x))!, 'TUR').reason ?? ''}"`);
  });

  run('qa: what the header promised is what the turn did', () => {
    freshCampaign('PAK');
    let said: number | null = null, had = 0, worst = 0, off = 0, weeks = 0, moved = 0; const list: string[] = [];
    play(0.5, (d) => {
      if (d % 7 !== 0) return;
      if (said !== null && d > 14) { const real = cash() - had, miss = Math.abs(real - said); weeks++; off += miss; moved += Math.abs(real); worst = Math.max(worst, miss); if (list.length < 30) list.push(`${m(said)}/${m(real)}`); }
      said = nextTurnMoney().total; had = cash();
    });
    ok(weeks > 15 && off / weeks < 6e7, `over ${weeks} turns the header was off by ${m(off / weeks)} a turn on average, ${m(worst)} at worst: ${list.join(' ')}`);
  });

  /* the mood engine (2026-12-24): slow to anger, one crisis at a time, a war that is won lifts the country */
  const meanUnrest = (id: string): number => { const P = usePoliticsStore.getState(); let n = 0, w = 0; for (const p of useWorldStore.getState().provinces.values()) if (p.nationId === id && !p.isSea && p.data.population > 0) { n += P.unrestOf(p) * p.data.population; w += p.data.population; } return n / Math.max(1, w); };
  run('qa mood: a war declared is not a revolution, and the anger comes slowly', () => {
    freshCampaign('PAK'); let first = 0, prev = 0, worst = 0, late = 0;
    play(0.35, (d) => {
      if (d === 28) { first = meanUnrest('PAK'); useDiplomacyStore.getState().act('declare_war', 'IRN'); }
      if (d % 7) return;
      const u = meanUnrest('PAK'); if (d > 35) worst = Math.max(worst, u - prev); prev = u; if (d === 84) late = u;
    });
    ok(worst < 8, `the worst turn adds ${worst.toFixed(1)} points of unrest`);
    ok(late - first < 20, `eight turns into a war of choice unrest went ${first.toFixed(0)} → ${late.toFixed(0)}`);
    ok(!Object.keys(usePoliticsStore.getState().breakaways).some((k) => useWorldStore.getState().provinces.get(+k)?.nationId === 'PAK'), 'and no province has risen');
  });
  run('qa mood: a country that is winning is glad, one that is losing is not', () => {
    const go = (win: boolean) => {
      freshCampaign('PAK'); const before = { u: 0, s: 0 }, h = () => useSimStore.getState().gameHours, sup = () => legitimacyOf(useRegimeStore.getState().factsFor('PAK', h()));
      play(0.32, (d) => {
        if (d === 28) { before.u = meanUnrest('PAK'); before.s = sup(); useDiplomacyStore.getState().act('declare_war', 'IRN'); }
        if (d > 42 && d % 7 === 0) { gloried(win ? 'PAK' : 'IRN', win ? 'IRN' : 'PAK', 11); mourned('PAK', win ? 900 : 4000); }
      });
      return { was: before, u: meanUnrest('PAK'), s: sup(), causes: angerCauses(popFactsFor('PAK', h()), nationMilitancy('PAK', h())), bar: nationMilitancy('PAK', h()), parts: legitimacyParts(useRegimeStore.getState().factsFor('PAK', h())) };
    };
    const won = go(true), lost = go(false);
    ok(won.u < won.was.u, `winning, unrest falls: ${won.was.u.toFixed(0)} → ${won.u.toFixed(0)}`);
    ok(lost.u > lost.was.u + 5, `losing, it climbs: ${lost.was.u.toFixed(0)} → ${lost.u.toFixed(0)}`);
    ok(won.s >= won.was.s - 3 && won.s > lost.s + 15, `support ${won.was.s.toFixed(0)}: ${won.s.toFixed(0)} when winning, ${lost.s.toFixed(0)} when losing`);
    ok(won.causes.some((c) => c.label === 'Pride in our victories' && c.points < 0) && won.parts.some((c) => c.label === 'Pride in our victories' && c.points > 0), 'both cards name the pride');
    ok(Math.abs(won.causes.reduce((n, c) => n + c.points, 0) - won.bar) < 4, 'and the causes add up to the figure in the bar');
    const high = prideOf('PAK'); useWarMood.setState({ pride: { PAK: 15 } });
    useWarMood.getState().fade(() => 0); const calm = prideOf('PAK'); useWarMood.setState({ pride: { PAK: 15 } }); useWarMood.getState().fade(() => 1e3); const worn = prideOf('PAK');
    ok(worn < calm && calm < 15, `joy fades, and faster in a long war (15 → ${calm.toFixed(1)}, worn out ${worn.toFixed(1)}; after the lost war it stood at ${high.toFixed(1)})`);
  });
  run('qa mood: a rescue loan is counted once, and a full granary means no hunger', () => {
    freshCampaign('PAK'); let a = 0; play(0.16, (d) => { if (d === 21) { a = meanUnrest('PAK'); useEconomyStore.getState().takeImfProgram(); } });
    const b = meanUnrest('PAK'); ok(b - a < 9, `the loan costs ${(b - a).toFixed(1)} points`);
    ok(popFactsFor('PAK', useSimStore.getState().gameHours).foodShock < 0.1, 'nobody goes hungry with food in store');
  });
}
