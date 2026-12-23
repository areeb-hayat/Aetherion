/** Rivals and the five victories (docs/SPEC_SHIP.md 9 and 10, slice 10). */
import { GREAT_IDS, GREAT_STAGES, PROJECT, PROJECTS } from '@/config/projects';
import { VICTORIES, VICTORY_IDS, type PaceId } from '@/config/victories';
import { UNSC } from '@/config/orgs';
import { inDefencePact } from '@/sim/diplomacy';
import { addBoost, useBoosts } from '@/store/boosts';
import { useBuildingStore } from '@/store/buildings';
import { useEconomyStore } from '@/store/economyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { sovereigns, useOrgStore } from '@/store/orgStore';
import { paceNow } from '@/store/pace';
import { usePrestige } from '@/store/prestige';
import { useResearchStore } from '@/store/research';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import * as P from '@/store/projects';
import * as V from '@/store/victories';

type Run = (name: string, fn: () => void) => void;
type Ok = (cond: boolean, msg: string) => void;
const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;

export function winChecks(run: Run, ok: Ok, k: { freshCampaign: (id: string) => void; play: (years: number, onDay?: (day: number) => void) => unknown }): void {
  // A long campaign with no orders at all, printed: WIN_PROBE=IND WIN_YEARS=6 WIN_PACE=evenings node scripts/check.mjs --only "win: probe"
  run('win: probe', () => {
    const id = process.env.WIN_PROBE; if (!id) { ok(true, 'only with WIN_PROBE'); return; }
    k.freshCampaign(id); useSessionStore.setState((s) => ({ options: { ...s.options, pace: (process.env.WIN_PACE as 'evening') ?? 'evenings' } }));
    let ms = 0, n = 0;
    k.play(Number(process.env.WIN_YEARS ?? 2), (day) => {
      const every = Number(process.env.WIN_EVERY ?? 26) * 7;
      if (day % every !== 8 && day !== 8) return;
      const t0 = performance.now(); V.votesBy(Object.keys(V.useVictories.getState().facts), (x) => V.useVictories.getState().facts[x]?.gdp ?? 0); ms += performance.now() - t0; n++;
      const s = V.useVictories.getState();
      console.log(`\nturn ${Math.floor(useSimStore.getState().gameHours / 168)}  races ${s.races.map((r) => `${r.kind}/${r.rival} ${JSON.stringify(V.lanes(r), (_, x) => (typeof x === 'number' ? Math.round(x * 100) : x))}`).join('; ')} past ${s.past.map((p) => p.end[0]).join('')} won ${s.won ? s.won.nation + ' ' + s.won.victory : '-'}`);
      if (day === 8) console.log('rivals', s.rivals.map((r) => `${nm(r.id)}: ${r.aim}`).join(', '));
      for (const v of VICTORY_IDS) console.log(VICTORIES[v].label.padEnd(10), V.table(v).map((x) => `${x.nation}${x.rival ? '*' : ''} ${Math.round(x.progress * 100)}% (${x.stands})`).join(' | '));
    });
    console.log('votes count', (ms / Math.max(1, n)).toFixed(1), 'ms'); ok(!!playerActor(), 'played');
  });

  const WEEK = 168, hours = () => useSimStore.getState().gameHours, set = (h: number) => useSimStore.setState({ gameHours: h });
  const week = (n = 1, each?: () => void) => { for (let i = 0; i < n && !(V.useVictories.getState().won && !V.useVictories.getState().on); i++) { set((Math.floor(hours() / WEEK) + 1) * WEEK); useEconomyStore.getState().recompute(); each?.(); P.projectsWeek(hours()); V.victoriesWeek(hours()); } };
  const S = () => V.useVictories.getState(), D = () => useDiplomacyStore.getState(), rich = () => useSimStore.setState({ treasury: 5e13 });
  /** A fresh campaign in its second turn, with the count begun; quiet: no rivals and no races, so that what is tested is alone. */
  const begin = (id: string, pace: PaceId = 'evenings', quiet = true) => { k.freshCampaign(id); useSessionStore.setState((s) => ({ options: { ...s.options, pace } })); set(0); week(1); if (quiet) V.useVictories.setState({ rivals: [], races: [], lastRace: 1e9 }); return playerActor()!; };
  const won = (n: string, v: string) => { const w = S().won; ok(w?.nation === n && w.victory === v, `${nm(n)} wins ${VICTORIES[v as 'conquest'].won} (${w ? `${nm(w.nation)}, ${w.victory}, turn ${Math.round(w.at / WEEK)}` : 'nobody did'})`); };
  const TEXT = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object/;

  run('win: 1. by conquest: enough of the world, held and quiet', () => {
    const me = begin('IND'); week(2); ok(!S().won, `nobody has won on the third turn (${V.standsOf(me, 'conquest')})`);
    const w = useWorldStore.getState(), take: number[] = []; for (const n of ['CHN', 'PAK', 'BGD', 'IDN', 'NGA', 'RUS']) take.push(...w.nations.has(n) ? provincesOf(n) : []);
    let k2 = 0; while (!S().won && k2 < take.length) { w.transfer(take.slice(k2, k2 + 400), me); k2 += 400; week(1); }
    won(me, 'conquest'); ok(V.progressOf(me, 'conquest') >= 1 && k2 < take.length, `it took ${k2} provinces more`);
    const then = V.ownersThen(), moved = take.slice(0, 50); ok(moved.every((p) => then.get(p) !== me && w.provinces.get(p)?.nationId === me), 'the ending still knows who owned them on the first day');
  });
  run('win: 2. by wealth: first in the world, above the mark, for the turns it takes', () => {
    const me = begin('CHN'); rich(); addBoost(me, 'test', 0.6, 3, 0);
    let first = 0; week(300, () => { if (!first && (S().held[me] ?? 0) > 0) first = Math.round(hours() / WEEK); useSimStore.setState({ treasury: 1e12 }); });
    won(me, 'economy'); const w = S().won; ok(!!w && first > 0 && Math.round(w.at / WEEK) - first >= paceNow().held - 2, `first at turn ${first}, won at ${w ? Math.round(w.at / WEEK) : '-'}: ${paceNow().held} turns had to pass`);
    begin('CHN'); addBoost('CHN', 'test', 0.6, 3, 0); week(150, () => useSimStore.setState({ treasury: -1e9 })); ok(S().won?.nation !== 'CHN' && !(S().held.CHN > 0), 'an empty treasury counts for nothing');
  });
  run('win: 3. by friendship: a pact with the most votes', () => {
    const me = begin('IND'), before = S().facts[me].votes, friends = sovereigns().filter((n) => n !== me && !inDefencePact(n, 'USA') && !inDefencePact(n, 'RUS') && (S().facts[n]?.gdp ?? 0) < S().facts[me].gdp); let signed = 0;
    for (const n of friends) { if (S().won) break; D().aiAct(me, n, 'defence_pact'); signed++; if (signed % 5 === 0) week(1); }
    won(me, 'diplomacy'); ok(signed >= 15, `${signed} pacts, from ${(before * 100).toFixed(1)}% of the votes to ${(S().facts[me].votes * 100).toFixed(1)}%`);
    const small = begin('EST'); useOrgStore.setState({ custom: [{ id: 'club', name: 'Test Pact', kind: 'DEFENCE', rule: 'MAJORITY', programmes: ['MUTUAL_DEFENCE'], founder: small, members: [small, ...sovereigns().filter((n) => n !== small && !UNSC.permanent.includes(n)).slice(0, 80)] }] }); week(1);
    // a member votes with its founder only while it likes it: a club of the indifferent wins nothing
    ok(!S().won, 'a club whose members do not care for its founder wins nothing');
    const club = useOrgStore.getState().custom[0].members.filter((n) => n !== small); useDiplomacyStore.setState((s) => ({ deltas: { ...s.deltas, ...Object.fromEntries(club.map((n) => [`${n}>${small}`, 60])) }, rev: s.rev + 1 })); week(1);
    won(small, 'diplomacy');
  });
  run('win: 4. by knowledge: three great works, stage by stage', () => {
    const me = begin('EST'); rich(); useResearchStore.setState((s) => ({ done: { ...s.done, [me]: ['satellites', 'hydrogen', 'datacentres'] } }));
    let most = 0, asked = 0;
    week(700, () => { rich(); for (const g of GREAT_IDS) P.startProject(g, 'safe'); for (const r of P.runsOf(me)) if (r.waits !== undefined) { asked++; P.nextStage(r.id, 'safe'); } most = Math.max(most, P.runsOf(me).length); });
    won(me, 'progress'); ok(most === PROJECT.atOnce, `never more than ${most} at once`); ok(asked === GREAT_STAGES - 3, `we were asked before each of ${asked} stages`);
    const t = S().won ? Math.round(S().won!.at / WEEK) : 0; ok(t > 250 && t < 650, `the shortest honest way takes ${t} of ${paceNow().turns} turns`);
  });
  run('win: 5. by its good name, when the end year comes', () => {
    const me = begin('NGA', 'evening'); set((paceNow().turns - 2) * WEEK); usePrestige.setState({ points: 99, nation: me }); week(1); ok(!S().won, 'not a turn before the end year'); week(2, () => usePrestige.setState({ points: 99, nation: me })); won(me, 'prestige');
    begin('NGA', 'evening'); set((paceNow().turns - 1) * WEEK); usePrestige.setState({ points: 10, nation: 'NGA' }); week(2); ok(!!S().won && S().won!.nation !== 'NGA', `with a poor name somebody else wins it (${nm(S().won?.nation ?? '')})`);
    V.playOn(); const at = S().week; week(5); ok(S().on && S().week > at && !!S().won, 'and the game goes on when we choose to play on');
  });
  run('win: 6. rivals fit us, have an aim, and we are warned well before they win', () => {
    for (const id of ['IND', 'EST', 'BRA', 'CHN', 'NGA']) { begin(id, 'evenings', false); const r = S().rivals; ok(r.length === paceNow().rivals && new Set(r.map((x) => x.id)).size === r.length && !r.some((x) => x.id === id) && new Set(r.map((x) => x.aim)).size >= 2, `${nm(id)}: ${r.map((x) => `${nm(x.id)} (${x.aim})`).join(', ')}`); }
    begin('IND'); useNotificationStore.setState({ log: [], toasts: [] }); addBoost('USA', 'test', 0.25, 6, hours()); const told: { t: number; h: string }[] = [];
    week(400, () => { for (const e of useNotificationStore.getState().log) if (/close to winning/.test(e.headline) && !told.some((x) => x.h === e.headline + e.detail)) told.push({ t: hours() / WEEK, h: e.headline + e.detail }); });
    const w = S().won; ok(w?.nation === 'USA' && told.length >= 2, `the United States win at turn ${w ? Math.round(w.at / WEEK) : '-'}, and we were told ${told.length} times`); ok(!!w && w.at / WEEK - told[0].t >= 20, `first ${w ? Math.round(w.at / WEEK - told[0].t) : 0} turns before`);
  });
  run('win: 7. races: each kind can be won by what we do, and lost by doing nothing', () => {
    const me = begin('IND'), at = hours(), mk = (x: Partial<V.Race>): V.Race => ({ id: 'race:t', kind: 'output', rival: 'CHN', from: at, until: at + 30 * WEEK, base: [0, 0], effort: 0, ...x }), put = (r: V.Race) => V.useVictories.setState({ races: [r], past: [] });
    const gdp = S().facts[me].gdp, them = S().facts.CHN.gdp;
    const kinds: [string, V.Race, () => void][] = [
      ['output', mk({ kind: 'output', base: [gdp, them] }), () => addBoost(me, 'test', 0.5, 1, hours())],
      ['ally', mk({ kind: 'ally', other: 'KEN', base: [D().opinionOf('KEN', me), 0] }), () => D().aiAct(me, 'KEN', 'defence_pact')],
      ['market', mk({ kind: 'market', other: 'PER', base: [D().opinionOf('PER', me), 0] }), () => D().aiAct(me, 'PER', 'trade_agreement')],
      ['project', mk({ kind: 'project', what: 'homes' }), () => { rich(); P.startProject('homes', 'safe'); }],
      ['record', mk({ kind: 'record', what: 'sun' }), () => useBuildingStore.setState((s) => ({ sites: { ...s.sites, [provincesOf(me)[0]]: [...(s.sites[provincesOf(me)[0]] ?? []), ...[1, 2, 3, 4].map((i) => ({ id: `t${i}`, code: 'PWR-03', pid: provincesOf(me)[0], nation: me, since: hours(), doneAt: hours() + 1, cost: 1, days: 1 }))] } }))],
    ];
    for (const [name, race, act] of kinds) {
      put({ ...race, from: hours(), until: hours() + 30 * WEEK }); ok(!TEXT.test(V.raceSays(race)), V.raceSays(race)); const fame = usePrestige.getState().points ?? 0; act();
      for (let i = 0; i < 31 && S().races.length; i++) { week(1, () => { for (const r of P.runsOf(me)) if (r.waits !== undefined) P.nextStage(r.id, 'safe'); V.useVictories.setState((s) => ({ races: s.races.map((r) => ({ ...r, effort: Math.min(r.effort, 0.2), cheat: undefined })) })); }); }
      ok(S().past[0]?.end === 'won', `${name}: won (${S().past[0]?.end})`); ok((usePrestige.getState().points ?? 0) > fame, `${name}: and the world thinks more of us`);
    }
    begin('IND'); put(mk({ kind: 'record', what: 'learning', from: hours(), until: hours() + 30 * WEEK })); week(31, () => {}); ok(S().past[0]?.end === 'lost', `doing nothing loses it (${S().past[0]?.end})`);
  });
  run('win: 8. a race can be hindered, shared and exposed', () => {
    const me = begin('IND'), at = hours(), mk = (x: Partial<V.Race>): V.Race => ({ id: 'race:h', kind: 'record', what: 'sun', rival: 'BRA', from: at, until: at + 30 * WEEK, base: [0, 0], effort: 0.5, ...x }), put = (r: V.Race) => V.useVictories.setState({ races: [r], past: [] });
    rich(); put(mk({})); const t0 = useSimStore.getState().treasury, r1 = V.hinder('race:h'); ok(r1.ok && S().races[0].effort < 0.4 && useSimStore.getState().treasury < t0 && !TEXT.test(r1.says ?? ''), `hindered: ${r1.says}`); ok(!V.hinder('race:h').ok, `not again at once (${V.whyNotHinder(S().races[0])})`);
    let seen = 0; for (let i = 0; i < 40; i++) { put(mk({ id: `race:h${i}` })); const o = D().opinionOf('BRA', me); V.hinder(`race:h${i}`); if (D().opinionOf('BRA', me) < o) seen++; } ok(seen > 4 && seen < 25, `caught ${seen} times in 40`);
    D().applyDelta('BRA', me, 60); put(mk({ effort: 0.2 })); ok(V.share('race:h').ok && S().past[0]?.end === 'shared', 'a friend who is not far ahead shares'); put(mk({ effort: 0.9 })); V.share('race:h'); ok(S().races.length === 1 && !!V.whyNotShare(S().races[0]), 'one who is winning does not');
    let caught = 0; for (let i = 0; i < 30; i++) { put(mk({ id: `race:c${i}`, cheat: { at } })); V.expose(`race:c${i}`); if (S().past[0]?.end === 'caught') caught++; } ok(caught > 12 && caught < 29, `the proof is found ${caught} times in 30`);
  });
  run('win: 9. national projects: where the land allows, on the map, and worth it', () => {
    const me = begin('IND'); rich(); const all = P.offered(me); ok(all.length === 17, `India is offered all ${all.length}`); begin('CHE'); ok(!P.offered('CHE').some((o) => o.what === 'port' || o.what === 'sun'), 'Switzerland is offered no great port and no field of sun'); begin('IND'); rich();
    const id = 'learning', count = () => Object.values(useBuildingStore.getState().sites).flat().filter((x) => x.nation === me && x.code === 'CIV-02' && !x.seed).length, had = count();
    ok(P.startProject(id, 'safe').ok, 'begun'); week(90, () => { rich(); for (const r of P.runsOf(me)) if (r.waits !== undefined) P.nextStage(r.id, 'safe'); });
    ok(P.doneBy(me)[id] !== undefined && count() - had === 3, `finished, and ${count() - had} universities stand`); ok(useBoosts.getState().list.some((b) => b.nation === me && b.label === PROJECTS[id].label), 'growth follows');
    begin('IND'); rich(); let hitch = 0; for (let i = 0; i < 60; i++) { P.useProjects.setState({ runs: [{ id: `project:x${i}`, what: 'rail', nation: me, pid: provincesOf(me)[0], stage: 0, way: 'cheap', from: hours(), until: hours() + 6 * WEEK, paid: 1e9, spent: 1e9 }] }); week(4, rich); if (P.runsOf(me)[0]?.hitch) hitch++; } ok(hitch > 9 && hitch < 34, `the cheap way goes wrong ${hitch} times in 60`);
    begin('IND'); rich(); P.startProject('homes', 'safe'); week(13 + PROJECT.waits + 3, rich); ok(P.runsOf(me)[0]?.stage === 1 && P.runsOf(me)[0]?.waits === undefined, 'left without a word, it goes on by itself');
    const t = useSimStore.getState().treasury; P.dropProject(P.runsOf(me)[0].id); ok(useSimStore.getState().treasury > t && !P.runsOf(me).length, 'given up, a part of the money comes back');
    for (const d of Object.values(PROJECTS)) ok(d.stages.length >= 4 && d.stages.length <= 6 && !TEXT.test([d.label, d.says, ...d.stages].join(' ')), `${d.label}: ${d.stages.length} stages`);
  });
}
