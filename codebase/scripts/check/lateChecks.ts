/** The last requirements of the war spec (docs/trace/ALL.md): saboteurs (24.3), what a government tells its people (22.3), asylum and extradition (20.5), crimes against civilians (22.9). */
import { SABOTAGE, type SabotageAim } from '@/config/covert';
import { readdirSync, readFileSync } from 'node:fs';
import { VERBS } from '@/config/diplomacyDictionary';
import { PROPAGANDA } from '@/config/govern';
import { HARM } from '@/config/warfare';
import { flushDeferred } from '@/lib/deferredStorage';
import { chooseOperation } from '@/sim/aiCovert';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { isKnockedOut } from '@/sim/damageChannel';
import { dirKey, pairKey } from '@/sim/diplomacy';
import { fearOf } from '@/sim/fearChannel';
import { neighbours } from '@/sim/graph';
import { atHome } from '@/sim/homeChannel';
import { isSovereign } from '@/sim/sovereignty';
import { ideasAbout } from '@/store/aiStatecraft';
import { useBuildingStore } from '@/store/buildings';
import { useCovertStore } from '@/store/covertStore';
import { dealsTurn } from '@/store/dealDesk';
import { groundOf, useDiplomacyStore } from '@/store/diplomacyStore';
import * as M from '@/store/manpower';
import { useNotificationStore } from '@/store/notificationStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { prestigeOf } from '@/store/prestige';
import { guestsFrom, shelters, useRefugeeStore } from '@/store/refugees';
import { trustOf } from '@/store/reputation';
import { aimsIn, assetOf } from '@/store/sabotage';
import { useSimStore } from '@/store/simStore';
import { borderLand, demandOdds, infamyOf } from '@/store/statecraft';
import { stockOf } from '@/store/stockpiles';
import { domainOfType } from '@/sim/units';
import { orderSays } from '@/store/askOrder';
import { useSessionStore } from '@/store/sessionStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { civiliansKilled, crimeWords } from '@/store/warfare';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|casus belli|\bdays?\b|\bkm\b/;
const TURN = 168;

/** How often some services would choose sabotage over a year of asking, in peace and in war. */
function effectOfHome(): { peace: number; war: number } {
  const D = () => useDiplomacyStore.getState(), count = () => { let n = 0; for (let day = 0; day < 360; day += 30) for (const a of ACTING_POWERS) if (chooseOperation(a, day, null)?.kind === 'SABOTAGE') n++; return n; };
  const peace = count();
  for (const [a, b] of [['USA', 'RUS'], ['SAU', 'IRN'], ['KOR', 'PRK'], ['ARM', 'AZE'], ['ETH', 'ERI'], ['PAK', 'AFG']]) { D().aiAct(a, b, 'declare_war', 'test'); }
  return { peace, war: count() };
}

export function lateChecks({ run, ok, freshCampaign }: Tools) {
  const D = () => useDiplomacyStore.getState(), hours = () => useSimStore.getState().gameHours, cash = () => useSimStore.getState().treasury;
  const later = (h: number) => useSimStore.setState({ gameHours: hours() + h }), news = () => useNotificationStore.getState().log;
  const plain = (list: (string | undefined | null)[], what: string) => { const bad = list.find((x) => x && (WORDS.test(x) || x.length > 240)); ok(!bad, `${what} read as plain words${bad ? `: "${bad}"` : ''}`); };
  const heard = (what: string) => plain(news().slice(0, 4).flatMap((e) => [e.headline, e.detail]), what);
  /** Run one operation to its end this turn, unseen. */
  const finish = (id: string, actor: string, target: string, aim: SabotageAim, reach = 1, exposed = false) => {
    const h = hours() + TURN;
    useCovertStore.setState({ ops: [{ id, kind: 'SABOTAGE', aim, actor, target, since: 0, until: h, reach, evidence: 0, sight: 0, sightAt: 0, ...(exposed ? { exposedAt: h - 24 } : {}) }] });
    later(TURN); dealsTurn(hours());
  };
  /** Try until one succeeds; how many of `most` did. */
  const until = (f: (k: number) => boolean, most = 30) => { for (let k = 0; k < most; k++) if (f(k)) return k; return -1; };

  run('late: 1. saboteurs go for an air defence site, a weapons factory, the railway or the depots, and what they hit stops working', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 1e13 });
    const them = ['PAK', 'CHN', 'USA', 'RUS'].find((n) => aimsIn(n).length === 4) ?? 'CHN', all = aimsIn(them);
    ok(all.length >= 3, `${them} has ${all.map((a) => a.aim).join(', ')} to lose`); plain(all.map((a) => a.what), 'what there is to break');
    const p = useCovertStore.getState().preview('SABOTAGE', them, 'depot'); ok(p.ok && p.cost > 0, `our service can try (${p.reason ?? 'yes'})`);
    ok(useCovertStore.getState().launch('SABOTAGE', them, 'depot').ok && useCovertStore.getState().ops[0].aim === 'depot', 'and is sent for what we chose');
    for (const a of all) {
      const held = () => stockOf(them, 'AMMO') + stockOf(them, 'OIL'), ammo = held(), hp = a.id ? useBuildingStore.getState().shieldHp[a.id]?.hp ?? 1 : 1;
      const hit = () => a.aim === 'depot' ? held() < ammo * 0.95 : a.aim === 'bridge' ? isKnockedOut(a.pid!, 'RAIL') : a.aim === 'plant' ? !!useBuildingStore.getState().hurt[a.id!] : (useBuildingStore.getState().shieldHp[a.id!]?.hp ?? 0) < hp;
      const n = until((k) => { finish(`${a.aim}${k}`, 'IND', them, a.aim); return hit(); });
      ok(n >= 0 && n < 12, `${SABOTAGE.aims[a.aim].label}: hit at try ${n + 1}`); heard('the news of it');
      ok(news().some((e) => /Nobody knows it was us/.test(e.detail ?? '')), 'and we are told, nobody else is');
    }
  });

  run('late: 2. a caught saboteur does no harm and is a reason for war; better reach works more often; the others use it only in war', () => {
    freshCampaign('IND');
    const ammo = stockOf('PAK', 'AMMO'); for (let k = 0; k < 10; k++) finish(`c${k}`, 'IND', 'PAK', 'depot', 1, true);
    ok(stockOf('PAK', 'AMMO') >= ammo * 0.98, 'caught: nothing is broken');
    const wins = (reach: number) => { let n = 0; for (let k = 0; k < 60; k++) { const had = stockOf('PAK', 'OIL'); finish(`r${reach}-${k}`, 'IND', 'PAK', 'depot', reach); if (stockOf('PAK', 'OIL') < had * 0.9) n++; } return n; };
    const good = wins(1), poor = wins(0.3); ok(good > 30 && poor < good / 2 && poor > 2, `sixty tries: ${good} work at our best, ${poor} when we are badly placed`);
    freshCampaign('IND'); const was = stockOf('IND', 'AMMO'); const n = until((k) => { finish(`u${k}`, 'PAK', 'IND', 'depot'); return stockOf('IND', 'AMMO') < was * 0.9; });
    ok(n >= 0 && news().some((e) => /^Sabotage/.test(e.headline) && /do not know who/.test(e.detail ?? '')), 'done to us, we see the damage and not the hand'); heard('that news');
    const src = effectOfHome(); ok(src.peace === 0 && src.war > 0, `(${src.peace}, ${src.war}) ` + 'another service blows things up in a war and not in peace');
  });

  run('late: 3. what we tell our people lifts the army and costs money and trust; a lie that comes out costs prestige', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 1e13 });
    ok(atHome('IND').heart === 0 && M.tellPeople(1).ok && !M.tellPeople(1).ok && atHome('IND').heart === PROPAGANDA.modes[1].heart, 'units get their spirit back faster');
    const t0 = cash(), tr = trustOf('FRA', 'IND'); for (let i = 0; i < 6; i++) { later(720); M.manpowerDay(hours()); }
    ok(cash() < t0 && trustOf('FRA', 'IND') < tr, `half a year of it: ${Math.round((t0 - cash()) / 1e6)}m spent, trust ${tr.toFixed(1)} to ${trustOf('FRA', 'IND').toFixed(1)}`);
    ok(M.tellPeople(2).ok && atHome('IND').heart > PROPAGANDA.modes[1].heart, 'a lie lifts them more');
    const p0 = prestigeOf(); let m = 0; while (M.storyOf('IND') === 2 && m < 120) { later(720); M.manpowerDay(hours()); m++; }
    ok(m > 0 && m < 120 && prestigeOf() < p0 - 3 && atHome('IND').heart === 0, `it came out after ${m} months: prestige ${p0.toFixed(0)} to ${prestigeOf().toFixed(0)}`);
    ok(news().some((e) => /lie about the war/.test(e.headline)), 'and we hear of it'); heard('the news'); plain(PROPAGANDA.modes.flatMap((x) => [x.label, x.says]), 'the choices');
    M.tellPeople(1); flushDeferred(); ok(/"story":\{[^}]*"IND":1/.test(localStorage.getItem('aetherion-manpower') ?? ''), 'it is saved');
    // the others: only in a war that wears them down
    D().aiAct('RUS', 'UKR', 'declare_war', 'test'); const pk = pairKey('RUS', 'UKR');
    useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pk]: { ...s.wars[pk], attackerExhaustion: 0.5, defenderExhaustion: 0.5 } } })); later(720); M.manpowerDay(hours());
    ok(M.storyOf('RUS') > 0 && M.storyOf('UKR') > 0 && M.storyOf('BRA') === 0, 'tired countries at war do it, quiet ones do not');
  });

  run('late: 4. asylum takes in those who flee, angers their home and can be a reason for war; handing them back does the reverse', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 1e13 });
    ok(!D().act('asylum', 'PAK').ok && !D().act('extradite', 'PAK').ok, 'nothing to offer while nobody flees');
    const pid = provincesOf('PAK')[0]; useRefugeeStore.setState({ camps: { 'PAK>PAK': 1e6 } });
    usePoliticsStore.setState((s) => ({ breakaways: { ...s.breakaways, [pid]: { since: hours() } as never } }));
    const op = D().opinionOf('PAK', 'IND'), p0 = prestigeOf(), r = D().act('asylum', 'PAK');
    ok(r.ok && shelters('IND', 'PAK') && guestsFrom('IND', 'PAK') > 1e5, `they come: ${Math.round(guestsFrom('IND', 'PAK') / 1000)} thousand (${r.reason ?? 'done'})`);
    ok(D().opinionOf('PAK', 'IND') < op - 5 && prestigeOf() > p0 && groundOf('PAK', 'IND').id !== 'none', `they mind (${op.toFixed(0)} to ${D().opinionOf('PAK', 'IND').toFixed(0)}), the world does not, and they have a reason against us`);
    ok(!D().act('asylum', 'PAK').ok, 'once is enough');
    flushDeferred(); ok(/"IND>PAK":true/.test(localStorage.getItem('aetherion-refugees') ?? ''), 'it is saved');
    const low = D().opinionOf('PAK', 'IND'), p1 = prestigeOf(), x = D().act('extradite', 'PAK');
    ok(x.ok && !shelters('IND', 'PAK') && guestsFrom('IND', 'PAK') === 0 && D().opinionOf('PAK', 'IND') > low + 3 && prestigeOf() < p1, `handed back: they warm to us, the world does not (${x.reason ?? 'done'})`);
    heard('the news'); const T = { bold: 0.5, warm: 1, false: 0.3 } as never;
    D().applyDelta('FRA', 'PAK', -60 - D().opinionOf('FRA', 'PAK')); D().aiAct('CHN', 'PAK', 'declare_war', 'test');
    ok(ideasAbout('FRA', 'PAK', T).some((i) => i.verb === 'asylum'), 'the others think of it too');
  });

  run('late: 5. civilians killed cost world opinion, prestige and, once it is a crime, bring sanctions, and the report says so', () => {
    freshCampaign('IND'); D().aiAct('IND', 'PAK', 'declare_war', 'test');
    const p0 = prestigeOf(), i0 = infamyOf('IND'); civiliansKilled('IND', 'PAK', HARM.condemnEvery - 1); ok(prestigeOf() === p0 && !crimeWords('IND', 'PAK').length, 'a few are not named');
    civiliansKilled('IND', 'PAK', 1); ok(prestigeOf() < p0 && infamyOf('IND') >= i0 + HARM.infamy - 0.1, `condemned: prestige ${p0.toFixed(0)} to ${prestigeOf().toFixed(0)}, infamy ${infamyOf('IND').toFixed(1)}`);
    const friends = ACTING_POWERS.filter((n) => isSovereign(n) && !['IND', 'PAK'].includes(n)).slice(0, 5);
    for (const n of friends) { D().applyDelta(n, 'PAK', 60 - D().opinionOf(n, 'PAK')); D().applyDelta(n, 'IND', -30 - D().opinionOf(n, 'IND')); }
    const on = () => ACTING_POWERS.filter((n) => (D().sanctions[dirKey(n, 'IND')] ?? []).includes('SANCTIONS')), had = on().length;
    civiliansKilled('IND', 'PAK', HARM.crimeAt); const now = on().filter((n) => n !== 'PAK');
    ok(now.length > had && now.length <= had + HARM.sanctions, `it is a crime: ${now.join(', ')} answer with sanctions`);
    ok(crimeWords('IND', 'PAK').length === 1 && crimeWords('PAK', 'IND').length === 1 && /our civilians/.test(crimeWords('PAK', 'IND')[0]), 'the report names it, from either side');
    plain(crimeWords('IND', 'PAK'), 'the report'); heard('the news');
    freshCampaign('IND');
  });
  run('late: 6. every act towards a country does what its row says', () => {
    // [the act, what has to be done first]; those that need a yes from the other side (treaties, a visit, an exercise) and the wars are in "statecraft", "training" and "trade web"
    const acts: [string, string?][] = [['improve'], ['envoy'], ['gift'], ['crisis_aid'], ['exchange'], ['share_intel'], ['request_help'], ['denounce'], ['sanctions'], ['lift_sanctions', 'sanctions'], ['embargo'], ['lift_embargo', 'embargo'], ['export_controls'], ['lift_controls', 'export_controls'], ['close_border'], ['open_border', 'close_border'], ['close_sky'], ['open_sky', 'close_sky'], ['expel_diplomats'], ['sever_ties'], ['rebuild_ties', 'sever_ties'], ['show_of_force']];
    for (const [verb, first] of acts) {
      freshCampaign('IND'); const poor = verb === 'request_help'; useSimStore.setState({ treasury: poor ? -1e9 : 1e13 });
      if (verb === 'crisis_aid') D().aiAct('CHN', 'BTN', 'declare_war', 'test');
      const them = ['BTN', 'MMR', 'FRA', 'BRA', 'NPL', 'LKA', 'PAK', 'USA', 'THA', 'IDN'].find((n) => { D().applyDelta(n, 'IND', (first || poor ? 60 : 20) - D().opinionOf(n, 'IND')); if (first && !D().act(first, n).ok) return false; useDiplomacyStore.setState({ cooldowns: {} }); return D().availability(verb as never, n).ok; });
      ok(!!them, `${verb}: somebody it can be done to`); if (!them) continue;
      const row = VERBS[verb], see = () => ({ regard: D().opinionOf(them, 'IND'), trust: trustOf(them, 'IND'), fear: fearOf(them, 'IND'), money: useSimStore.getState().treasury }), a = see(), r = D().act(verb as never, them), b = see();
      const way = (k: 'regard' | 'trust' | 'fear') => !row[k] || Math.sign(b[k] - a[k]) === Math.sign(row[k]!);
      ok(r.ok && way('regard') && way('trust') && way('fear') && (!row.money || b.money < a.money) && (!poor || b.money > a.money), `${verb}: regard ${a.regard.toFixed(1)} to ${b.regard.toFixed(1)}, trust ${a.trust.toFixed(1)} to ${b.trust.toFixed(1)}, fear ${a.fear.toFixed(1)} to ${b.fear.toFixed(1)}${r.ok ? '' : ` (${r.reason})`}`);
    }
    freshCampaign('IND');
  });

  run('late: 7. nobody hands land to a threat it can answer: nuclear weapons and old rivalry weigh in an ultimatum, and the reasons say so', () => {
    freshCampaign('IND');
    const land = (n: string) => [{ id: 'CEDE_LAND' as const, pids: borderLand('IND', n).slice(0, 2) }], pak = demandOdds('IND', 'PAK', land('PAK')), ask = (n: string) => demandOdds('IND', n, [{ id: 'TRIBUTE' }]), btn = ask('BTN');
    ok(pak.chance < 0.1 && pak.reasons.some((r) => r.label === 'They have nuclear weapons') && pak.reasons.some((r) => /old rival/.test(r.label)), `Pakistan: ${pak.says} (${Math.round(pak.chance * 100)}%)`);
    ok(btn.chance > ask('PAK').chance && !btn.reasons.some((r) => /nuclear/.test(r.label)), `money from Bhutan: ${btn.says} (${Math.round(btn.chance * 100)}%), from Pakistan ${Math.round(ask('PAK').chance * 100)}%`);
  });

  run('late: 8. every requirement of the three specs names a check that exists (docs/trace/ALL.md)', () => {
    const page = readFileSync('../docs/trace/ALL.md', 'utf8'), names = readdirSync('scripts/check').filter((x) => x.endsWith('.ts')).flatMap((x) => [...readFileSync(`scripts/check/${x}`, 'utf8').matchAll(/run\(\s*(['\`"])((?:\\.|(?!\1).)+)\1/g)].map((m) => m[2].replace(/\\(.)/g, '$1'))).concat([...readFileSync('scripts/check/playtests.ts', 'utf8').matchAll(/scene\('[^']+', '([^']+)'/g)].map((m) => `play: ${m[1]}`));
    const rows = page.split('\n').filter((l) => /^\| [0-9A-Z]/.test(l) && !l.startsWith('| Spec')), quoted = (l: string) => [...l.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    ok(rows.length > 150, `${rows.length} requirements`);
    const bare = rows.filter((l) => !quoted(l.split('|').slice(-2)[0]).length); ok(!bare.length, `each names a check${bare.length ? `; not ${bare.slice(0, 3).join(' ')}` : ''}`);
    const lost = [...new Set(rows.flatMap((l) => quoted(l.split('|').slice(-2)[0])))].filter((q) => !names.some((n) => n.startsWith(q))); ok(!lost.length, `and every one of them exists${lost.length ? `; not ${lost.slice(0, 12).join(' / ')}` : ''}`);
  });

  run('late: 9. on Hard an attack is asked for without its odds, on Easy and Normal with them', () => {
    const level = (l: 'easy' | 'normal' | 'hard') => useSessionStore.setState((x) => ({ options: { ...x.options, difficulty: l } }));
    freshCampaign('IND'); D().aiAct('IND', 'PAK', 'declare_war', 'test');
    const units = () => useUnitStore.getState().units, land = useWorldStore.getState().provinces, foe = provincesOf('PAK').find((p) => controllerOf(p) === 'PAK' && [...neighbours(p)].some((n) => land.get(n)?.nationId === 'IND'))!, from = [...neighbours(foe)].find((n) => land.get(n)?.nationId === 'IND')!;
    const u = units().find((x) => x.nation === 'IND' && domainOfType(x.type) === 'land' && !x.order)!; useUnitStore.setState((x) => ({ units: x.units.map((y) => (y.id === u.id ? { ...y, location: from } : y)) })); useUnitMarkerStore.getState().selectUnit(u.id);
    const says = (l: 'easy' | 'normal' | 'hard') => { level(l); return orderSays(foe)?.detail ?? ''; };
    ok(/odds|Hopeless/.test(says('normal')) && /odds|Hopeless/.test(says('easy')), `told: "${says('normal')}"`); ok(says('hard') !== '' && !/odds|Hopeless/.test(says('hard')), `on Hard: "${says('hard')}"`);
    level('normal'); useUnitMarkerStore.getState().selectUnit(null); freshCampaign('IND');
  });
}
