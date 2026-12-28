import { useStrikeStore } from '@/store/strikeStore';
import { baseZones } from '@/store/baseZones';
/** S11 (docs/SPEC_WAR_AND_DIPLOMACY.md 8, 20.6, 22.10): how the other countries think, between wars and in them. Registered from run.ts. */
import { AI_CAMPAIGN, AI_DEALS, AI_SEA, AI_STATE, TEMPER } from '@/config/aiDictionary';
import { OFFENSIVE } from '@/config/combat';
import { VERBS } from '@/config/diplomacyDictionary';
import type { TreatyType } from '@/config/diplomacy';
import { STRAITS } from '@/config/straits';
import { proposalMessage } from '@/features/theatre/gameMessages';
import { noticeChoices } from '@/features/notifications/noticeChoices';
import { flushDeferred } from '@/lib/deferredStorage';
import { captureCampaign } from '@/lib/saveSlots';
import { ACTING_POWERS, warOdds, watchlist } from '@/sim/aiForeignPolicy';
import { dialogueTick } from '@/sim/dialogueEngine';
import { dirKey, pairKey } from '@/sim/diplomacy';
import { landmass, neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { portCell } from '@/sim/naval';
import { supplyField } from '@/sim/supply';
import { straitsHeld } from '@/sim/damageChannel';
import { useBlockades } from '@/store/blockades';
import { AIRLIFT_KM } from '@/config/models';
import { nationLedger } from '@/sim/nationLedger';
import { capitalProvinceOf } from '@/sim/territory';
import { zoneProvince } from '@/sim/zones';
import { domainOfType, type Unit } from '@/sim/units';
import type { UnitType } from '@/config/units';
import * as C from '@/store/aiCampaign';
import * as A from '@/store/aiStatecraft';
import { greatRestraint, rankOf, speaksNow, temperOf, temperWord, warMood } from '@/store/aiTemper';
import { aiMoney, useAiTreasury } from '@/store/aiTreasury';
import { airWarDay } from '@/store/airWar';
import { waysToAnswer } from '@/store/answers';
import { useBuildingStore } from '@/store/buildings';
import { dealsNow } from '@/store/dealState';
import { useDialogueStore, type Proposal } from '@/store/dialogueStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { centreWeightOf, controlState, enemyAttacks, frontierWith, landWarDay, planOffensive, seenBy } from '@/store/landWar';
import { navalCommander, navalWarDay } from '@/store/navalWar';
import { useNotificationStore } from '@/store/notificationStore';
import { useOverseasStore } from '@/store/overseas';
import { useSieges, siegeAt, cityZone } from '@/store/siegeWar';
import { useSimStore } from '@/store/simStore';
import * as X from '@/store/statecraft';
import { useStockpiles } from '@/store/stockpiles';
import { aimAs } from '@/store/tradeActs';
import { doctrineOf } from '@/store/training';
import { controllerOf, usableBases, useUnitStore } from '@/store/unitStore';
import { useWarLedger } from '@/store/warLedger';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|casus belli|\bdays?\b|\bkm\b|day\(s\)|month\(s\)/;
const TURN = 168;

export function aiMindChecks({ run, ok, freshCampaign, play }: Tools) {
  const D = () => useDiplomacyStore.getState(), U = () => useUnitStore.getState(), hours = () => useSimStore.getState().gameHours;
  const pending = () => useDialogueStore.getState().pending;
  const plain = (list: (string | undefined | null)[], what: string) => { const bad = list.find((x) => x && (WORDS.test(x) || x.length > 240)); ok(!bad, `${what} read as plain words${bad ? `: "${bad}"` : ''}`); };
  const regard = (a: string, b: string, v: number) => D().applyDelta(a, b, v - D().opinionOf(a, b));
  const rich = (n: string, m = 5e11) => useAiTreasury.setState((s) => ({ money: { ...s.money, [n]: { ...s.money[n], m, at: hours() } as never } }));
  const rest = () => useStatecraftRest({});
  const useStatecraftRest = (r: Record<string, number>) => X.useStatecraft.setState({ rest: r });
  const later = (turns: number) => useSimStore.setState({ gameHours: hours() + turns * TURN });
  const sign = (a: string, b: string, t: TreatyType) => useDiplomacyStore.setState((s) => ({ treaties: { ...s.treaties, [pairKey(a, b)]: [...new Set([...(s.treaties[pairKey(a, b)] ?? []), t])] } }));
  const free = (n: string) => ACTING_POWERS.includes(n);
  const answer = (p: Proposal, id: 'yes' | 'middle' | 'no') => { const w = waysToAnswer(p).find((x) => x.id === id); return w ? w.run() : null; };
  const BOLD = { bold: 0.9, warm: 0.2, false: 0.9 }, MEEK = { bold: 0.1, warm: 0.9, false: 0.1 };

  run('ai: 1. temperament: every government its own, bounded; the first years are quiet; the strongest leave each other alone', () => {
    freshCampaign('CHL');
    const t = ACTING_POWERS.map((n) => temperOf(n));
    ok(t.every((x) => [x.bold, x.warm, x.false].every((v) => v >= 0 && v <= 1)), 'every trait is between nothing and all');
    const bold = t.map((x) => x.bold).sort((a, b) => a - b), at = (q: number) => bold[Math.floor(q * (bold.length - 1))];
    ok(at(0.9) - at(0.1) > 0.2 && new Set(ACTING_POWERS.map(temperWord)).size === 3, `some are warlike and some are not (boldness ${at(0.1).toFixed(2)} to ${at(0.9).toFixed(2)}, all three words used)`);
    const [a, b] = ['PER', 'BOL'], first = warMood(a, b); later(52 * TEMPER.safe.years); const then = warMood(a, b);
    ok(Math.abs(first / then - TEMPER.safe.share) < 0.02, `the appetite for war starts at ${Math.round((first / then) * 100)}% and is whole after ${TEMPER.safe.years} years`);
    const all = ACTING_POWERS.map((n) => warMood(n, 'CHL')); ok(all.every((v) => v >= TEMPER.war[0] - 1e-9 && v <= TEMPER.war[1] * (1 + TEMPER.rival.more) + 1e-9) && Math.max(...all) > 1.15 * Math.min(...all), 'and temperament moves it, within limits');
    regard(a, b, -90); ok(warMood(a, b) > then, 'hatred adds to it');
    const top = [...ACTING_POWERS].sort((x, y) => rankOf(x) - rankOf(y)).slice(0, 3);
    useDiplomacyStore.setState({ grounds: {}, casusBelli: {} });
    ok(greatRestraint(top[0], top[1]) && !greatRestraint(top[0], 'BOL'), `${X.nm(top[0])} and ${X.nm(top[1])} do not fight without a good reason; a small country has no such shelter`);
    D().addCasusBelli(top[0], top[1], 'they attacked us', 'attacked' as never);
    const g = D().grounds[dirKey(top[0], top[1])]; ok(!!g, 'a reason is on record');
    ok(!greatRestraint(top[0], top[1]), 'provoked, they do');
  });

  run('ai: 2. every country has its say once in four turns, a few each day, and only those that decide for themselves', () => {
    const round = AI_STATE.round * 7, all = Array.from({ length: round }, (_, d) => ACTING_POWERS.filter((__, i) => speaksNow(i, d)).length), per = all.filter((_, d) => d % 7);
    ok(all.every((n, d) => d % 7 || n === 0), 'nobody on the first day of a turn, when the markets and the deals are settled');
    ok(per.reduce((a, b) => a + b, 0) === ACTING_POWERS.length && Math.max(...per) - Math.min(...per) <= 1, `everyone once, at most ${Math.max(...per)} a day`);
    freshCampaign('CHL'); const before = JSON.stringify([D().opinions, D().treaties, pending()]); A.haveSay('CHL', 1); ok(JSON.stringify([D().opinions, D().treaties, pending()]) === before, 'nobody speaks for us');
  });

  run('ai: 3. they are held to our rules: the same acts, asked the same, paid for out of their own money', () => {
    freshCampaign('CHL'); rest();
    const [a, b] = ['BRA', 'PER']; regard(a, b, 40); regard(b, a, 10); rich(a);
    const idea = A.ideasAbout(a, b, MEEK); ok(idea.some((i) => i.verb === 'gift' && i.why.length > 8), 'a friend it would like closer: a gift, with a reason');
    const cost = A.costOf(a, b, 'gift'), m0 = aiMoney(a), r0 = aiMoney(b), o0 = D().opinionOf(b, a);
    ok(A.mayDo(a, b, 'gift') && A.oneAct(a, [b], MEEK), 'it acts');
    const verb = Object.keys(X.useStatecraft.getState().rest).find((k) => k.startsWith(`ai:${a}>${b}:`))!.split(':')[2];
    ok(D().opinionOf(b, a) > o0, `${verb}: they think better of it (${o0.toFixed(0)} to ${D().opinionOf(b, a).toFixed(0)})`);
    if (verb === 'gift') ok(Math.abs(m0 - aiMoney(a) - cost) < 1 && aiMoney(b) > r0, 'the money leaves one treasury and reaches the other');
    ok(cost <= VERBS.gift.money! * nationLedger(a)!.revenue.total + 1 && A.costOf('USA', 'BOL', 'gift') <= AI_STATE.most.gift * nationLedger('BOL')!.revenue.total + 1, 'a giant’s gift does not run a small country');
    ok(!A.mayDo(a, b, verb), 'and not again at once');
    rich(a, 0); regard(b, 'ARG', 10); rich('ARG', 0); ok(!A.mayDo('ARG', b, 'gift'), 'no money, no gift');
    // pressure comes from dislike, and not against a country it fears
    regard('ARG', b, -70); ok(A.ideasAbout('ARG', b, BOLD).some((i) => ['expel_diplomats', 'export_controls', 'close_border'].includes(i.verb)), 'dislike turns into pressure');
    ok(A.ideasAbout('ARG', b, BOLD).find((i) => i.verb === 'expel_diplomats')!.score > A.ideasAbout('ARG', b, MEEK).find((i) => i.verb === 'expel_diplomats')!.score, 'sooner from a warlike government');
    plain([...A.ideasAbout('ARG', b, BOLD), ...idea].map((i) => i.why), 'reasons');
    aimAs('USA', 'IRN', false, AI_STATE.aim.worth); ok(Array.isArray(aimAs('USA', 'IRN', true, 1)) && aimAs('USA', 'IRN', true, 1).length >= aimAs('USA', 'IRN', false, AI_STATE.aim.worth).length, 'a warlike government sanctions everything, a careful one what hurts them more than us');
  });

  run('ai: 4. a friendly act towards us waits on the desk, with its reason, three answers, what each does, and what silence means', () => {
    freshCampaign('CHL'); rest(); regard('BRA', 'CHL', 40); rich('BRA'); rich('ARG');
    ok(A.offerUs('BRA', 'gift', 'courting a country it wants on its side') && pending().length === 1, 'it is on the desk');
    const p = pending()[0]; ok(/Brazil offers us a gift/.test(p.headline) && /courting/.test(p.detail) && !!p.silentYes, 'who, what and why');
    ok(!A.offerUs('ARG', 'gift', 'x'), 'the world does not queue at our door: one such offer at a time');
    const ways = waysToAnswer(p); ok(ways.map((w) => w.id).join() === 'yes,middle,no' && ways.filter((w) => /if we say nothing/.test(w.hint)).length === 1, 'accept, answer in kind, refuse; one of them is what silence means');
    plain([p.headline, p.detail, p.consequence, ...ways.flatMap((w) => [w.label, w.hint])], 'card and answers');
    ok(/\$/.test(ways[0].hint) && /regard/.test(ways[2].hint), 'each says what it does');
    const t0 = useSimStore.getState().treasury, o0 = D().opinionOf('BRA', 'CHL'), m0 = aiMoney('BRA');
    answer(p, 'yes'); ok(useSimStore.getState().treasury > t0 && aiMoney('BRA') < m0 && !pending().length, 'accepted: their money is ours');
    const again = (id: 'yes' | 'middle' | 'no') => { rest(); useDiplomacyStore.setState({ cooldowns: {} }); useSimStore.setState({ treasury: 1e12 }); A.offerUs('BRA', 'gift', 'x'); const o = D().opinionOf('BRA', 'CHL'); const q = pending()[0]; answer(q, id); return D().opinionOf('BRA', 'CHL') - o; };
    const no = again('no'); ok(no < 0, `refused: they mind (${no.toFixed(0)})`);
    const mid = again('middle'); ok(mid > 0, `answered in kind: they like it (${mid.toFixed(0)})`); void o0;
    rest(); A.offerUs('BRA', 'gift', 'x'); const t1 = useSimStore.getState().treasury; later(5); dialogueTick(hours(), []); ok(!pending().length && useSimStore.getState().treasury > t1, 'silence takes it');
    rest(); A.offerUs('BRA', 'joint_exercise', 'keen to train beside an army it trusts'); const q = pending()[0]; ok(!q.silentYes && /does not happen/.test(q.consequence), 'an exercise nobody answers does not happen');
    answer(q, 'yes'); ok(U().units.some((u) => u.nation === 'CHL' && u.order?.kind === 'EXERCISE'), 'accepted, one of our units trains with them');
  });

  run('ai: 5. pressure on us comes with its reason and an answer', () => {
    freshCampaign('CHL'); rest(); useNotificationStore.setState({ log: [], toasts: [] });
    D().aiAct('BOL', 'CHL', 'expel_diplomats', 'tired of agents behind embassy doors');
    const n = useNotificationStore.getState().log.find((x) => /^act:/.test(x.id)); ok(!!n && /Bolivia/.test(n.headline + n.detail) && /tired of agents/.test(n.headline + n.detail), 'a notice says who and why');
    const c = noticeChoices(n!) as { label: string }[] | null; ok(!!c && c.length >= 2 && c.some((x) => /pass/i.test(x.label)) && c.some((x) => /kind/i.test(x.label)), 'answer in kind, or let it pass');
    plain([n!.headline, n!.detail, ...c!.map((x) => x.label)], 'notice');
  });

  run('ai: 6. treaties: notice when they no longer think enough of us, and betrayal when it pays', () => {
    freshCampaign('CHL'); rest();
    const T = () => D().treaties[pairKey('PER', 'ECU')] ?? [];
    sign('PER', 'ECU', 'TRADE'); regard('PER', 'ECU', 30); ok(!A.reviewTreaties('PER', MEEK), 'a treaty with a friend stands');
    regard('PER', 'ECU', -60); ok(A.reviewTreaties('PER', MEEK) && !!X.useStatecraft.getState().pacts[`${pairKey('PER', 'ECU')}|TRADE`]?.notice && T().includes('TRADE'), 'fallen out: it gives notice, and the treaty runs until then');
    sign('BRA', 'BOL', 'NAP'); regard('BRA', 'BOL', -50);
    ok(A.reviewTreaties('BRA', MEEK) && (D().treaties[pairKey('BRA', 'BOL')] ?? []).includes('NAP'), 'an honest government gives notice even then');
    X.useStatecraft.setState((s) => ({ pacts: Object.fromEntries(Object.entries(s.pacts).filter(([k]) => !k.startsWith(pairKey('BRA', 'BOL')))) }));
    ok(A.reviewTreaties('BRA', BOLD) && !(D().treaties[pairKey('BRA', 'BOL')] ?? []).includes('NAP'), 'a bold and faithless one tears it up when its neighbour is weak');
    sign('BRA', 'PRY', 'NAP'); regard('BRA', 'PRY', -50); A.reviewTreaties('BRA', BOLD); ok((D().treaties[pairKey('BRA', 'PRY')] ?? []).includes('NAP'), 'but the world does not see two betrayals in a year');
  });

  run('ai: 7. threats: with a reason, one it can carry out, the careful in private first; then it acts or is seen not to', () => {
    freshCampaign('CHL'); rest(); useDiplomacyStore.setState({ casusBelli: {}, grounds: {} });
    regard('COL', 'ECU', -60); ok(!A.threaten('COL', 'ECU', BOLD), 'no reason, no threat');
    D().addCasusBelli('COL', 'ECU', 'a claim on the border', 'claim' as never);
    ok(!A.threaten('COL', 'ECU', MEEK), 'the meek do not threaten');
    const sent = A.threaten('COL', 'ECU', BOLD), u = X.useStatecraft.getState().ultimatums.find((x) => x.from === 'COL'); ok(sent && !!u, `with one: ${u?.demands.map((d) => d.id).join()}`);
    rest(); ok(!A.threaten('ECU', 'BRA', BOLD), 'a weak country does not threaten one it cannot beat');
    ok(warOdds('BRA', 'ECU') > warOdds('ECU', 'BRA'), 'because it knows the odds');
    // to us
    rest(); regard('ARG', 'CHL', -60); D().addCasusBelli('ARG', 'CHL', 'a claim on the border', 'claim' as never);
    useDialogueStore.setState({ pending: [] }); const r = X.sendUltimatum('CHL', [{ id: 'TRIBUTE' }, { id: 'DEMILITARISE', pids: X.borderLand('ARG', 'CHL').slice(0, 2) }], 4, 'ARG'); ok(r.ok && pending()[0]?.kind === 'ULTIMATUM', 'theirs to us opens a card');
    const p = pending()[0], ways = waysToAnswer(p); ok(ways.map((w) => w.id).join() === 'yes,middle,no', 'yield, offer less, refuse');
    plain([p.headline, p.detail, p.consequence, ...ways.flatMap((w) => [w.label, w.hint])], 'the ultimatum');
    ok(/Argentina/.test(JSON.stringify(proposalMessage(p, hours()))), 'and it is in the messages');
    answer(p, 'no'); const x = X.useStatecraft.getState().ultimatums.find((y) => y.from === 'ARG'); ok(x?.state === 'refused' && !!x.actBy, 'refused: now it has to act');
    for (let i = 0; i < 12; i++) { later(1); X.statecraftDay(hours()); } ok(!X.useStatecraft.getState().ultimatums.some((y) => y.from === 'ARG') || !!D().wars[pairKey('ARG', 'CHL')], 'or the threat is shown to be empty');
    // silence and yielding
    const ask = (id: 'yes' | 'middle' | null) => { freshCampaign('CHL'); rest(); useDialogueStore.setState({ pending: [] }); X.sendUltimatum('CHL', [{ id: 'TRIBUTE' }, { id: 'DEMILITARISE', pids: X.borderLand('ARG', 'CHL').slice(0, 2) }], 4, 'ARG'); if (id) return answer(pending()[0], id); later(4.5); dialogueTick(hours(), []); return ''; };
    ask('yes'); ok(!X.useStatecraft.getState().ultimatums.length && Object.values(X.useStatecraft.getState().demil).some((d) => d.owner === 'CHL'), 'yielding does what was asked');
    const less = ask('middle'); ok(typeof less === 'string' && less.length > 4, `offering less is answered: ${less}`);
    ask(null); ok(X.useStatecraft.getState().ultimatums[0]?.state === 'refused', 'silence refuses');
    // in private
    freshCampaign('CHL'); rest(); useDialogueStore.setState({ pending: [] }); ok(X.privateDemand('CHL', { id: 'TRIBUTE' }, 'ARG').ok && pending()[0]?.kind === 'DEMAND', 'a private request is a card too');
    const o = D().opinionOf('ARG', 'CHL'); plain([pending()[0].headline, pending()[0].detail, pending()[0].consequence, ...waysToAnswer(pending()[0]).flatMap((w) => [w.label, w.hint])], 'the request'); answer(pending()[0], 'no'); ok(D().opinionOf('ARG', 'CHL') < o, 'turning it down costs a little regard');
  });

  const quietWar = (a: string, b: string) => { D().addCasusBelli(a, b, 'test', 'refusedUltimatum'); D().aiAct(a, b, 'declare_war', 'test'); const pk = pairKey(a, b); useDiplomacyStore.setState((s) => ({ wars: { [pk]: { ...s.wars[pk], attackerAllies: [], defenderAllies: [] } } })); return pk; };

  run('ai: 8. wars of others: the loser sues for peace, a warm country hosts, and a friend who is attacked asks for our help', () => {
    freshCampaign('CHL'); rest(); const pk = quietWar('PER', 'ECU'); useWarLedger.getState().sync(hours());
    A.aiStatecraftTurn(hours()); ok(!D().peace[pk], 'not in the first weeks');
    later(AI_STATE.sue.after + 1); useWarLedger.getState().sync(hours()); useWarLedger.getState().addScore(pk, 'attacker', 'battle' as never, 60);
    ok(X.warScore(pk, 'attacker') - X.warScore(pk, 'defender') >= AI_STATE.sue.content, `one side is well ahead (${X.warScore(pk, 'attacker').toFixed(0)} to ${X.warScore(pk, 'defender').toFixed(0)})`);
    A.aiStatecraftTurn(hours()); ok(!!D().peace[pk], 'the loser asks for terms');
    freshCampaign('CHL'); rest(); useDialogueStore.setState({ pending: [] }); quietWar('ARG', 'URY'); later(2); regard('URY', 'CHL', 60); regard('CHL', 'URY', 60); A.aiStatecraftTurn(hours());
    const p = pending().find((x) => x.kind === 'CALL'); ok(!!p && /Uruguay asks for our help/.test(p.headline), 'a friend attacked asks for our help, sworn or not');
    const w = waysToAnswer(p!); ok(w.map((x) => x.id).join() === 'yes,middle,no' && /supplies/i.test(w[1].label), 'join, send supplies, or stay out');
    const wars0 = Object.values(D().wars)[0]; answer(p!, 'yes'); ok(Object.values(D().wars)[0].defenderAllies.includes('CHL') && !wars0.defenderAllies.includes('CHL'), 'joining puts us in the war');
    // hosts
    let hosted = 0; for (const [a, b] of [['PER', 'ECU'], ['KEN', 'UGA'], ['THA', 'KHM']]) { freshCampaign('CHL'); rest(); const k = quietWar(a, b); later(30); useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [k]: { ...s.wars[k], attackerExhaustion: 70, defenderExhaustion: 70 } } })); for (const h of ACTING_POWERS) { if (h !== a && h !== b) { regard(a, h, 40); regard(b, h, 40); } } for (let i = 0; i < 6 && D().wars[k] && !D().peace[k]; i++) { A.aiStatecraftTurn(hours()); later(1); } if (D().peace[k]?.mediator) hosted++; }
    ok(hosted > 0, `worn-out sides are brought to somebody's table (${hosted} of 3)`);
  });

  run('ai: 9. armies learn, train together, and look for ground abroad; knowledge and money move between friends', () => {
    freshCampaign('CHL'); rest(); for (const n of ['FRA', 'DEU', 'USA', 'RUS', 'POL', 'KOR', 'JPN']) { rich(n, 2e12); U().ensureOrbat(n); }
    ok(!A.rethinkDoctrine('POL'), 'nobody changes doctrine in the first year');
    const pk = quietWar('RUS', 'POL'); later(60); useWarLedger.getState().sync(hours()); useWarLedger.getState().addScore(pk, 'attacker', 'battle' as never, 60);
    const was = doctrineOf('POL').id; const turned = A.rethinkDoctrine('POL'); ok(turned ? doctrineOf('POL').id === 'depth' && was !== 'depth' : was === 'depth' || was === 'people', `losing, it turns to depth (from ${was})`);
    freshCampaign('CHL'); rest(); for (const n of ['FRA', 'DEU', 'USA', 'KOR', 'GBR']) { rich(n, 2e12); U().ensureOrbat(n); }
    // drills
    regard('FRA', 'DEU', 70); regard('DEU', 'FRA', 70);
    const m = aiMoney('FRA'); let drills = 0; for (let i = 0; i < 12 && !drills; i++) { rest(); useStatecraftRest({ 'ai:us:kind': 1e12 }); A.haveSay('FRA', i); drills = U().units.filter((u) => u.order?.kind === 'EXERCISE').length; later(1); }
    ok(drills >= 2 && aiMoney('FRA') < m, 'two friendly armies exercise together, and pay for it');
    // bases
    let base = false; for (const n of ACTING_POWERS.filter((x) => rankOf(x) <= AI_DEALS.lease.rank)) { rich(n, 5e12); if (A.seekBase(n)) { base = true; break; } }
    const b = useOverseasStore.getState().bases.find((x) => !x.seed && x.owner !== 'CHL'); ok(base && (!!b || pending().some((p) => p.kind === 'LEASE')), b ? `${X.nm(b.owner)} leases a post in ${X.nm(b.host)}` : 'one asks us for a base');
    // knowledge and money
    let sold = false; for (const n of ACTING_POWERS) { const l = ACTING_POWERS.filter((x) => x !== n && D().opinionOf(n, x) >= AI_DEALS.tech.regard && D().opinionOf(x, n) >= AI_DEALS.tech.regard); l.forEach((x) => rich(x, 1e12)); if (l.length && A.sellKnowledge(n, l)) { sold = true; break; } }
    ok(sold && dealsNow().learning.length > 0, 'one friend teaches another something new, for the price of a licence');
    regard('FRA', 'DEU', 80); rich('DEU', 0); const f0 = aiMoney('FRA'); ok(A.helpOut('FRA', ['DEU']) && aiMoney('DEU') > 0 && aiMoney('FRA') < f0, 'and helps a friend whose treasury is empty');
  });

  run('ai: 10. somebody asks us for a base: rent, a counter, and it is theirs only if we say yes', () => {
    const put = () => { freshCampaign('VNM'); rest(); rich('USA', 5e12); rich('GBR', 5e12); useDialogueStore.setState({ pending: [] });
      for (const n of ACTING_POWERS.filter((x) => rankOf(x) <= AI_DEALS.lease.rank)) { rich(n, 5e12); for (const x of watchlist(n, Math.floor(hours() / 24), 'VNM')) if (x !== n) regard(x, n, -60); regard('VNM', n, 90); regard(n, 'VNM', 90); if (A.seekBase(n) && pending().some((p) => p.kind === 'LEASE')) return pending().find((p) => p.kind === 'LEASE')!; }
      return null; };
    const p = put(); ok(!!p, 'the question comes'); if (!p) return;
    plain([p.headline, p.detail, p.consequence, ...waysToAnswer(p).flatMap((w) => [w.label, w.hint])], 'the request'); ok(waysToAnswer(p).length === 3, 'yes, more rent, no');
    answer(p, 'yes'); ok(useOverseasStore.getState().bases.some((b) => b.host === 'VNM' && b.owner === p.from && !b.seed), 'yes: it is built');
    const q = put()!; const r = answer(q, 'middle'); const got = useOverseasStore.getState().bases.find((b) => b.host === 'VNM' && b.owner === q.from && !b.seed); ok(r === 'They pay it' ? !!got && (got.lease?.rent ?? q.lease!.rent * 1.25) > q.lease!.rent : !got, `asking more: ${r}`);
    const z = put()!; answer(z, 'no'); ok(!useOverseasStore.getState().bases.some((b) => b.host === 'VNM' && b.owner === z.from && !b.seed), 'no: nothing is built');
  });

  /* ---- war ------------------------------------------------------------------------------------------------------------------------------ */

  const put = (id: string, x: Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...x } : u)), rev: s.rev + 1 }));
  const land = (n: string) => U().units.filter((u) => u.nation === n && domainOfType(u.type) === 'land').sort((a, b) => (a.id < b.id ? -1 : 1));
  const feed = (...ns: string[]) => useStockpiles.setState((x) => ({ rev: x.rev + 1, stock: { ...x.stock, ...Object.fromEntries(ns.map((n) => [n, { ...x.stock[n], AMMO: 1e5, OIL: 1e5, POWER: 1e5 }])) } }));
  /** Pakistan attacks India (us, or nobody's: `me` picks the player), nobody else on either side. */
  const war = (me = 'CHL', a = 'PAK', d = 'IND') => { freshCampaign(me); U().ensureOrbat(a); U().ensureOrbat(d); feed(a, d); quietWar(a, d); };
  const battleDays = (n: number) => { for (let i = 0; i < n; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); useWarLedger.getState().sync(h); landWarDay(h); } };

  run('ai: 11. a campaign has an objective: worth having, within reach, kept until it leads nowhere, then changed', () => {
    war(); const edge = frontierWith('IND', 'PAK'), g = C.objectiveOf('PAK', 'IND', edge)!; ok(!!g && controllerOf(g.pid) === 'IND', `Pakistan goes for ${useWorldStore.getState().provinces.get(g.pid)?.name}`);
    const from = Math.min(...edge.map((p) => g.away.get(p) ?? 99)); ok(from <= AI_CAMPAIGN.deep, `${from} provinces behind the front`);
    ok(centreWeightOf(g.pid) >= [...edge].map(centreWeightOf).sort((a, b) => a - b)[Math.floor(edge.length / 2)], 'a city, not a field');
    later(4); ok(C.objectiveOf('PAK', 'IND', edge)!.pid === g.pid, 'still that a month on');
    later(13); ok(C.objectiveOf('PAK', 'IND', edge)!.pid !== g.pid, 'no nearer after a season: it picks another');
    const aim = edge.find((p) => p !== g.pid)!; C.resetAiCampaign(); X.useStatecraft.setState((s) => ({ aims: { ...s.aims, [pairKey('PAK', 'IND')]: { who: 'PAK', demands: [{ id: 'CEDE_LAND', pids: edge.slice(0, 1) }] } } }));
    const v1 = C.objectiveOf('PAK', 'IND', [aim, edge[0]])!; ok(!!v1, 'its war aims weigh in');
    ok(C.planWorth(g.pid, 'IND', g.away, () => 0) > C.planWorth(edge.reduce((m, p) => ((g.away.get(p) ?? 99) > (g.away.get(m) ?? 99) ? p : m), edge[0]), 'IND', g.away, () => 0), 'ground nearer the objective is worth more to the plan');
  });

  run('ai: 12. it attacks from more than one side, at odds of about eight in ten, gathers where it cannot yet, and does not see what it cannot see', () => {
    // the stronger of the two attacks; Pakistan, which sees two brigades for each of its own across the line, waits
    war('CHL', 'IND', 'PAK'); battleDays(3); const plans = planOffensive('IND', 'PAK'); ok(plans.length > 0, `${plans.length} thrusts planned`);
    ok(plans.every((p) => p.fire >= p.defence * OFFENSIVE.ratio - 1e-6), 'none it would more likely lose than win');
    war(); battleDays(3);
    const near = land('PAK').slice(0, 6), t = frontierWith('IND', 'PAK').find((p) => [...neighbours(p)].filter((q) => controllerOf(q) === 'PAK').length >= 2)!, sides = [...neighbours(t)].filter((q) => controllerOf(q) === 'PAK').slice(0, 2);
    const list = near.map((u, i) => ({ ...u, location: sides[i < 4 ? 0 : 1] })); ok(new Set(C.fromAllSides(list, t).slice(0, 2).map((u) => u.location)).size === 2, 'the first two brigades come from two sides');
    // fog: the same three brigades in the same place, first a few it has seen, then a few it has not
    const view = seenBy('PAK')!, known = land('IND').filter((u) => view.has(u.id)).slice(0, 3), hidden = land('IND').filter((u) => !view.has(u.id)).slice(0, 3);
    const guess = (l: Unit[]) => { const kept = U().units; useUnitStore.setState((s) => ({ units: s.units.filter((u) => !(u.nation === 'IND' && domainOfType(u.type) === 'land')).concat(l.map((u) => ({ ...u, location: t, order: undefined, strength: 1 }))), rev: s.rev + 1 })); const w: { target: number; short: Unit[] }[] = [], p = planOffensive('PAK', 'IND', w).find((x) => x.target === t); useUnitStore.setState((s) => ({ units: kept, rev: s.rev + 1 })); return p?.defence ?? (w.some((x) => x.target === t) ? Infinity : -1); };
    ok(known.length === 3 && hidden.length === 3 && guess(known) !== 0 && guess(hidden) === 0, 'troops it has not found do not change its plan');
    // a target too strong for now: mass next to it
    for (const u of land('IND')) put(u.id, { location: t, order: undefined, strength: 1, posture: 'ENTRENCH' });
    const inland = provincesOf('PAK').filter((p) => ![...neighbours(p)].some((q) => controllerOf(q) === 'IND') && landmass(p) === landmass(t)).sort((a, b) => distanceKm(a, t) - distanceKm(b, t))[3];
    useUnitStore.setState((s) => ({ control: { ...s.control }, units: s.units.map((u) => (u.nation === 'PAK' && domainOfType(u.type) === 'land' ? { ...u, location: inland, zone: undefined, order: undefined, strength: 1, posture: undefined } : u)), rev: s.rev + 1 }));
    enemyAttacks('PAK', 'IND'); const dest = land('PAK').filter((u) => u.order?.kind === 'MOVE').map((u) => (u.order as { path: number[] }).path.at(-1)!); ok(dest.length > 0, `${dest.length} brigades march`);
    // cutting off
    const pocket = provincesOf('IND').find((p) => [...neighbours(p)].filter((q) => controllerOf(q) === 'IND' && !useWorldStore.getState().provinces.get(q)?.isSea).length === 1 && [...neighbours(p)].length > 1);
    if (pocket !== undefined) { const key = [...neighbours(pocket)].find((q) => controllerOf(q) === 'IND')!; ok(C.planWorth(key, 'IND', null, (p) => (p === pocket ? 3 : 0)) >= AI_CAMPAIGN.cutsOff && C.planWorth(key, 'IND', null, () => 0) === 0, 'the last road out of a full pocket is worth taking; out of an empty one it is not'); }
  });

  run('ai: 13. cities near the front are garrisoned and stay so; a brigade far outnumbered abroad goes home', () => {
    war(); battleDays(8); const held = land('PAK').filter(C.inCity); ok(held.length > 0, `${held.length} brigades stand in cities`);
    ok(held.every((u) => centreWeightOf(u.location) >= AI_CAMPAIGN.garrison.weight), 'only in cities worth it');
    const where = new Map(held.map((u) => [u.id, u.location])); battleDays(7);
    const stayed = [...where].filter(([id, at]) => { const u = U().units.find((x) => x.id === id); return !u || u.strength <= 0 || u.location === at; }).length; ok(stayed >= 0.8 * where.size, `they are still there a week later (${stayed} of ${where.size})`);
    // abroad and far outnumbered, with a way home
    war('CHL', 'FRA', 'DEU'); const t = frontierWith('DEU', 'FRA')[0], lone = land('FRA').find((u) => u.type === 'INFANTRY')!, wall = land('DEU').filter((u) => u.type === 'ARMOURED' || u.type === 'MECHANISED').slice(0, 5);
    put(lone.id, { location: t, zone: undefined, order: undefined, strength: 1, posture: undefined }); for (const u of wall) put(u.id, { location: t, zone: undefined, order: undefined, strength: 1 });
    let left = false; for (let i = 0; i < 4 && !left; i++) { battleDays(1); const u = U().units.find((x) => x.id === lone.id); left = !!u && (u.posture === 'WITHDRAW' || u.location !== t); }
    ok(left, 'one brigade against five on their ground pulls back');
  });

  /** A city of `holder` with land all round, ringed by `by`; its garrison `inside` strong. */
  const siege = (holder: string, by: string, hold: number, ring: number, coast = false) => {
    const pid = provincesOf(holder).filter((p) => { const z = cityZone(p); return z && z.g.includes('coast') === coast && (!coast || portCell(p) !== null) && z.nb.filter((n) => zoneProvince(n) === p).length >= 2 && (coast || new Set(z.nb.map(zoneProvince)).size <= 2); }).sort((a, b) => centreWeightOf(b) - centreWeightOf(a) || a - b)[0];
    const z = cityZone(pid)!, outs = z.nb.filter((n) => zoneProvince(n) === pid), g = land(holder).filter((u) => u.type === 'INFANTRY').slice(0, hold), r = land(by).filter((u) => u.type === 'INFANTRY').slice(0, ring);
    for (const u of g) put(u.id, { location: pid, zone: z.id, order: undefined, strength: 1, posture: undefined });
    r.forEach((u, i) => put(u.id, { location: pid, zone: outs[i % outs.length], order: undefined, strength: 1, posture: undefined }));
    useSieges.setState((s) => ({ sieges: { ...s.sieges, [pid]: { pid, zone: z.id, city: 'the city', holder, by, since: hours(), people: 1e6, weight: 1, sea: false, road: false, manned: true, stores: 20, full: 30, hungryDays: 0, openDays: 0, dead: 0 } as never } }));
    return { pid, z, g, r };
  };

  run('ai: 14. a surrounded garrison cuts its way out while it can, relief comes as an army, transports come near, a kind besieger opens a corridor', () => {
    war(); let s = siege('PAK', 'IND', 6, 2); for (const u of land('PAK')) if (!s.g.some((x) => x.id === u.id)) put(u.id, { strength: 0.01 });
    C.siegeWeek('CHL'); ok(!siegeAt(s.pid)?.breakout, 'strong inside, thin outside, and fed: it does not hand them the town');
    for (let i = 0; i < 28 && siegeAt(s.pid); i++) { battleDays(1); if (i % 7 === 6) C.siegeWeek('CHL'); } ok(!siegeAt(s.pid) && controllerOf(s.pid) === 'PAK', `it beats them off from where it stands: ${s.r.filter((x) => U().units.some((u) => u.id === x.id && u.location === s.pid && u.strength > 0)).length} of ${s.r.length} still there`);
    war(); s = siege('PAK', 'IND', 6, 2); for (const u of land('PAK')) if (!s.g.some((x) => x.id === u.id)) put(u.id, { strength: 0.01 }); useSieges.setState((x) => ({ sieges: { ...x.sieges, [s.pid]: { ...x.sieges[s.pid], stores: 0 } } })); C.siegeWeek('CHL'); ok(!!siegeAt(s.pid)?.breakout, 'with nothing left to eat and nobody coming it breaks out');
    war(); s = siege('PAK', 'IND', 1, 9); for (const u of land('PAK')) if (!s.g.some((x) => x.id === u.id)) put(u.id, { strength: 0.01 }); C.siegeWeek('CHL'); ok(!siegeAt(s.pid)?.breakout, 'weak inside and food left: it holds');
    war(); s = siege('PAK', 'IND', 2, 2); const spare = land('PAK').filter((u) => !s.g.some((x) => x.id === u.id)); for (const u of spare) put(u.id, { strength: 0.01 }); ok(!C.reliefReady('PAK', siegeAt(s.pid)!), 'no army near: nobody marches in alone');
    const out = [...neighbours(s.pid)].find((p) => controllerOf(p) === 'PAK')!; spare.slice(0, 10).forEach((u) => put(u.id, { strength: 1, location: out, order: undefined })); ok(C.reliefReady('PAK', siegeAt(s.pid)!), 'ten brigades beside it: the relief is ready');
    // by air
    war('CHL', 'CHN', 'RUS'); s = siege('RUS', 'CHN', 3, 9);
    const fields = usableBases('RUS', 'AIR_BASE').map((b) => b.province).filter((p) => distanceKm(p, s.pid) > AIRLIFT_KM).sort((a, b) => distanceKm(a, s.pid) - distanceKm(b, s.pid)), base = U().units[0];
    useUnitStore.setState((x) => ({ units: [...x.units.filter((u) => u.nation !== 'RUS' || domainOfType(u.type) !== 'air'), ...[1, 2].map((i) => ({ ...base, id: `RUS:TRANSPORT:t${i}`, nation: 'RUS', type: 'TRANSPORT' as UnitType, model: undefined, zone: undefined, location: fields[0], strength: 1, order: undefined }))], rev: x.rev + 1 }));
    ok(distanceKm(fields[0], s.pid) > AIRLIFT_KM, 'the transports stand out of reach of the city'); C.siegeWeek('CHL');
    const went = U().units.filter((u) => u.id.startsWith('RUS:TRANSPORT:t') && u.order?.kind === 'TRANSFER').map((u) => distanceKm((u.order as { dest: number }).dest, s.pid)); ok(went.length > 0 && went.every((km) => km <= AIRLIFT_KM), `${went.length} fly to a field from where they can feed it`);
    const warm = ACTING_POWERS.filter((n) => temperOf(n).warm >= 0.55).length; ok(warm > 0 && warm < ACTING_POWERS.length, `${warm} governments would let civilians out of a ring`);
  });

  run('ai: 15. the fleet: the port of a city it starves first, a strait that stops their trade, warships ahead of a landing, and landings behind a front that is stuck', () => {
    const last = (u: Unit) => (u.order?.kind === 'SAIL' ? u.order.path.at(-1)! : u.location);
    war('CHL', 'IND', 'PAK'); const s = siege('PAK', 'IND', 2, 6, true); useSieges.setState((x) => ({ sieges: { ...x.sieges, [s.pid]: { ...x.sieges[s.pid], sea: true } } })); navalCommander('IND', 'PAK');
    ok(U().units.some((u) => u.nation === 'IND' && domainOfType(u.type) === 'naval' && last(u) === portCell(s.pid)), 'ships go to the port that still feeds the city');
    war('CHL', 'USA', 'IRN'); navalCommander('USA', 'IRN'); const at = new Set(U().units.filter((u) => u.nation === 'USA' && domainOfType(u.type) === 'naval').map(last)); ok(STRAITS.some((x) => at.has(x.cell)) , 'and to the strait most of their trade goes through');
    // and it breaks a strait that is shut to it
    war('CHL', 'IND', 'PAK'); const gate = [...STRAITS].sort((a, b) => distanceKm(a.cell, capitalProvinceOf('PAK')!) - distanceKm(b.cell, capitalProvinceOf('PAK')!))[0].cell, hulls = U().units.filter((u) => u.nation === 'IND' && u.type === 'FRIGATE').slice(0, 4);
    for (const u of hulls) put(u.id, { location: gate, order: undefined, strength: 1 }); useBlockades.setState((x) => ({ orders: { ...x.orders, ...Object.fromEntries(hulls.map((u) => [u.id, 'PAK'])) } }));
    let went = false; for (let i = 0; i < 4 && !went; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); navalWarDay(h); went = U().units.some((u) => u.nation === 'PAK' && u.order?.kind === 'SAIL' && last(u) === gate); }
    ok(straitsHeld().some((x) => x.cell === gate && x.against === 'PAK') && went, 'shut out of a strait, its fleet comes to open it');
    war('CHL', 'PAK', 'IND'); C.objectiveOf('PAK', 'IND', frontierWith('IND', 'PAK')); ok(C.stuckFor('PAK', 'IND') === 0, 'a new campaign is not stuck'); later(AI_SEA.stuckDays / 7 + 1); ok(C.stuckFor('PAK', 'IND') >= AI_SEA.stuckDays, 'one that has not moved for two months is');
    const landing = (stuck: boolean) => { war('CHL', 'IND', 'PAK'); C.objectiveOf('IND', 'PAK', frontierWith('PAK', 'IND')); if (stuck) later(AI_SEA.stuckDays / 7 + 1); for (let i = 0; i < 17; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); navalWarDay(h); } for (let i = 0; i < 6; i++) navalCommander('IND', 'PAK'); return U().units.filter((u) => u.nation === 'IND' && (u.order?.kind === 'LANDING')).length; };
    const a = landing(false), b = landing(true); ok(a === 0 && b > 0, `landings on a neighbour: ${a} while the front moves, ${b} once it is stuck`);
  });

  run('ai: 16. in the air: what shields the target first, then the enemy fighters’ field when it is outnumbered, a fighter with each strike', () => {
    const stage = (mine: Partial<Record<UnitType, number>>, theirs: Partial<Record<UnitType, number>>) => {
      war('CHL', 'PAK', 'IND'); const t = frontierWith('IND', 'PAK').slice().sort((a, b) => centreWeightOf(b) - centreWeightOf(a) || a - b)[0], home = [...neighbours(t)].find((p) => controllerOf(p) === 'PAK')!, base = U().units[0];
      const make = (n: string, m: Partial<Record<UnitType, number>>, at: number) => Object.entries(m).flatMap(([type, k]) => Array.from({ length: k! }, (_, i) => ({ ...base, id: `${n}:${type}:air${i}`, nation: n, type: type as UnitType, model: undefined, zone: undefined, location: at, strength: 1, order: undefined, supply: undefined, skills: undefined })));
      const troops = land('IND').slice(0, 3).map((u) => u.id), scouts = land('PAK').slice(0, 2).map((u) => u.id);
      useUnitStore.setState((s) => ({ units: [...s.units.filter((u) => domainOfType(u.type) === 'land' && !/^SAM/.test(u.type)).map((u) => (troops.includes(u.id) ? { ...u, location: t, order: undefined, strength: 1 } : scouts.includes(u.id) ? { ...u, location: home, order: undefined, strength: 1 } : u)), ...make('PAK', mine, home), ...make('IND', theirs, t)] as Unit[], rev: s.rev + 1 }));
      useBuildingStore.setState({ sites: {}, shieldHp: {} } as never); battleDays(1); useUnitStore.setState((s) => ({ units: s.units.map((u) => (/:air\d/.test(u.id) ? { ...u, order: undefined, strength: 1 } : u)), rev: s.rev + 1 }));
      if (theirs.FIGHTER) useUnitStore.setState((s) => ({ installations: [...s.installations.filter((x) => x.province !== t), { ...s.installations.find((x) => x.kind === 'AIR_BASE')!, province: t, nation: 'IND', zone: undefined, lease: undefined }], rev: s.rev + 1 }));
      // a week: each strikes once, on a day of its own; what stood on the zone it chose says what it went for
      const from = useStrikeStore.getState().events.at(-1)?.id ?? -1, start = (Math.floor(hours() / 168) + 1) * 168, batteries = () => new Set(U().units.filter((u) => u.nation === 'IND' && /^SAM/.test(u.type)).map((u) => u.zone));
      const went: string[] = [], before = batteries();
      for (let d = 0; d < 7; d++) { useSimStore.setState({ gameHours: start + d * 24 }); airWarDay(hours()); }
      for (const e of useStrikeStore.getState().events) if (e.id > from && e.side === 'PAK' && e.unitType === 'STRIKE') went.push(`STRIKE ${before.has(e.targetZone) ? 'batteries' : baseZones(e.targetPid).some((b) => b.zone === e.targetZone && b.kind === 'AIR_BASE') ? 'air base' : 'troops'}`);
      return [...went, ...U().units.filter((u) => u.nation === 'PAK' && u.type === 'FIGHTER' && u.struckAt !== undefined && u.struckAt >= start).map(() => 'FIGHTER along')];
    };

    const guns = stage({ STRIKE: 4, FIGHTER: 6 }, { SAM_LONG: 2 }); ok(guns.filter((x) => /batteries/.test(x)).length >= 1, `against batteries: ${guns.filter((x) => x.startsWith('STRIKE')).join(', ')}`);
    ok(guns.some((x) => x === 'FIGHTER along'), 'and a fighter squadron goes with them');
    const field = stage({ STRIKE: 4, FIGHTER: 2 }, { FIGHTER: 6 }); ok(field.some((x) => /air base/.test(x)), `outnumbered in the air: ${field.filter((x) => x.startsWith('STRIKE')).join(', ')}`);
    const open = stage({ STRIKE: 4, FIGHTER: 6 }, {}); ok(open.filter((x) => x.startsWith('STRIKE')).every((x) => /troops/.test(x)) && open.some((x) => /troops/.test(x)), `an open sky: ${open.filter((x) => x.startsWith('STRIKE')).join(', ')}`);
  });

  run('ai: 17. it is saved, and a world that thinks goes the same way twice', () => {
    war(); battleDays(8); flushDeferred(); ok(/aetherion-ai-campaign/.test(JSON.stringify(captureCampaign(localStorage))) && Object.keys(C.useAiCampaign.getState().goals).length > 0, 'the objectives are in the save');
    const once = () => { freshCampaign('ECU'); play(0.5); return JSON.stringify([D().wars, D().treaties, X.useStatecraft.getState().ultimatums, X.useStatecraft.getState().rest, C.useAiCampaign.getState().goals, useOverseasStore.getState().bases, pending().map((p) => [p.kind, p.from, p.at])]); };
    ok(once() === once(), 'half a year, twice: the same wars, treaties, threats, offers and campaigns');
    ok(free('BRA') && Object.keys(X.useStatecraft.getState().rest).some((k) => k.startsWith('ai:')), 'and they did act');
    void controlState;
  });

  run('ai: 18. a second war is a real war; the same news from the same place is one line that counts', () => {
    freshCampaign('CHL');
    const pk = pairKey('COL', 'VEN');
    D().aiAct('COL', 'VEN', 'declare_war', 'test');
    const paying = { war: pk, stage: 'NORMALIZATION', since: hours(), opener: 'VEN', channel: 'SUMMIT', mediator: null, stability: 1, gaps: {}, conceded: {}, rejections: 0, hardline: [] };
    useDiplomacyStore.setState({ wars: {}, peace: { [pk]: paying as never } });
    D().addCasusBelli('COL', 'VEN', 'test', 'refusedUltimatum'); D().aiAct('COL', 'VEN', 'declare_war', 'test');
    ok(!!D().wars[pk] && !D().peace[pk], 'the old settlement ends when the war starts again');
    useDiplomacyStore.setState((s) => ({ cooldowns: { ...s.cooldowns, [`${dirKey('CHL', 'BOL')}:declare_war`]: hours() + 9000 } }));
    const bound = X.sendUltimatum('BOL', [{ id: 'TRIBUTE' }]);
    ok(!bound.ok && /peace treaty/.test(bound.reason ?? ''), `while a peace treaty binds two countries neither may threaten the other (${bound.reason})`);
    later(30); D().tickWars(hours());
    ok((D().wars[pk]?.attackerExhaustion ?? 1) > 0, 'and the new war tires both sides, so it can end');
    const N = () => useNotificationStore.getState(), tell = (id: string, h: string) => N().push({ id, gameDate: '1 Jan 2026', category: 'MILITARY', severity: 'MEDIUM', headline: h, detail: 'Two brigades hit.', folds: true });
    const n = N().log.length; for (let i = 0; i < 5; i++) tell(`s${i}`, 'Enemy strike on our brigades at Arica'); tell('o', 'Enemy strike on our brigades at Iquique');
    ok(N().log.length === n + 2 && N().log.some((x) => /Two brigades hit\. 5 times so far\.$/.test(x.detail ?? '')), 'five strikes on one place are one line, a strike elsewhere another');
  });

  run('ai: 19. a new campaign starts on the old borders, even where land changed hands twice', () => {
    freshCampaign('CHL');
    const w = useWorldStore.getState(), pid = provincesOf('SYR')[0];
    for (const [from, to] of [['SYR', 'ISR'], ['ISR', 'TUR']]) { w.transfer([pid], to); useDiplomacyStore.setState((s) => ({ annexations: { ...s.annexations, [pid]: { from, to, since: 0 } as never } })); }
    freshCampaign('CHL');
    ok(w.provinces.get(pid)?.nationId === 'SYR', `it is Syria's again (${w.provinces.get(pid)?.nationId})`);
  });

  run('ai: 20. passage is asked only of the neighbour in between; a supply line asked about in any order is the same line', () => {
    freshCampaign('IND');
    D().aiAct('ARG', 'CHL', 'declare_war', 'test');
    const k = pairKey('ARG', 'CHL'), w = D().wars[k];
    ok(!!w, 'Argentina and Chile are at war');
    useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [k]: { ...w, [w.attacker === 'ARG' ? 'attackerAllies' : 'defenderAllies']: ['BRA', 'MEX', 'BOL'] } } }));
    ok(A.needsPassage('BRA', 'ARG'), 'Brazil needs a way through Argentina to reach Chile');
    ok(!A.needsPassage('MEX', 'ARG') && !A.needsPassage('ARG', 'BRA') && !A.needsPassage('BOL', 'ARG'), 'a far ally, the country at the front and a neighbour of the enemy need none');
    // the whole of Asia from Delhi, nearest first and farthest first
    const from = capitalProvinceOf('IND')!, land = [...useWorldStore.getState().provinces.keys()].filter((p) => landmass(p) === landmass(from)).sort((a, b) => a - b);
    const trace = () => supplyField([from], () => true, (p) => useWorldStore.getState().provinces.get(p)?.nationId === 'IND');
    const whole = trace(), all = new Map(land.map((p) => [p, whole.get(p)])), far = [...land].sort((a, b) => (all.get(b) ?? 0) - (all.get(a) ?? 0));
    const near = trace(), back = trace();
    ok(new Set(all.values()).size > 100 && [...far].reverse().every((p) => near.get(p) === all.get(p)) && far.every((p) => back.get(p) === all.get(p)), `${land.length} provinces, the same distance whichever is asked first`);
    ok(land.every((p) => { const d = all.get(p)!; return p === from || [...neighbours(p)].some((q) => (all.get(q) ?? Infinity) <= d); }), 'and every one of them hangs on one nearer home');
  });
}
