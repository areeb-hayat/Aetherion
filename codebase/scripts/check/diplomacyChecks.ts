import { QUARREL } from '@/config/quarrel';
/** Slice S7 (D2): relations, treaties with terms, reasons for war, ultimatums, the peace table, hosts, friends and coalitions. Registered from run.ts. */
import { readFileSync } from 'node:fs';
import { diplomacyDictionaryMarkdown } from './diplomacyDoc';
import { CALL, DIPLO_CALIBRATION as C, GROUNDS, MEDIATE, PACT, PACTS, RELATION, SCORE, TABLE, ULTIMATUM, VERBS, WAR_COST, WORLD, type GroundId } from '@/config/diplomacyDictionary';
import { ACTIONS, type TreatyType } from '@/config/diplomacy';
import { TURN_DAYS } from '@/config/stockpiles';
import { WAR_RULES } from '@/config/war';
import { pairKey, dirKey, baselineOpinion } from '@/sim/diplomacy';
import { dialogueSelfCheck, treatyVerdict } from '@/sim/dialogue';
import { diplomacyView, answerProposal } from '@/sim/dialogueEngine';
import { peaceTermsSelfCheck, type TermItem } from '@/sim/peaceTerms';
import { fearOf } from '@/sim/fearChannel';
import { recruitRefusal } from '@/sim/stockChannel';
import { neighbours } from '@/sim/graph';
import { domainOfType } from '@/sim/units';
import { cachedLegitimacy, setLegitimacyCache, setPurgeUnrest } from '@/sim/regime';
import { useRegimeStore } from '@/store/regimeStore';
import { capitalProvinceOf } from '@/sim/territory';
import { evaluate } from '@/sim/coalition';
import { COALITION } from '@/config/coalition';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { aiTick } from '@/sim/aiScheduler';
import { useBonds, goodwill, trustMoved, freshness, dread } from '@/store/bonds';
import { useDialogueStore } from '@/store/dialogueStore';
import { useDiplomacyStore, groundOf, warPrice, warSize } from '@/store/diplomacyStore';
import { trustOf } from '@/store/reputation';
import { prestigeOf, usePrestige } from '@/store/prestige';
import * as X from '@/store/statecraft';
import * as T from '@/store/peaceTable';
import { useWarLedger } from '@/store/warLedger';
import { valueOf } from '@/store/landWar';
import { useNotificationStore } from '@/store/notificationStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { usePeopleStore } from '@/store/peopleStore';
import { governmentFor } from '@/sim/economy';
import { useSimStore } from '@/store/simStore';
import { GAME } from '@/config/victories';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
/** Words a player must never read: codes, store names, days as a unit of time. */
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|\[object|casus belli|\bdays?\b|\bkm\b/;

export function diplomacyChecks({ run, ok, freshCampaign, play }: Kit) {
  const D = () => useDiplomacyStore.getState(), hours = () => useSimStore.getState().gameHours, nm = X.nm;
  const news = () => useNotificationStore.getState().log, said = (re: RegExp) => news().some((n) => re.test(n.headline));
  const plain = (list: (string | undefined | null)[], what: string) => { const bad = list.find((x) => x && WORDS.test(x)); ok(!bad, `${what} read as plain words${bad ? `: "${bad}"` : ''}`); };
  const pass = (turns: number, each?: () => void) => { for (let i = 0; i < turns; i++) { const h = hours() + TURN_DAYS * 24; useSimStore.setState({ gameHours: h }); X.statecraftDay(h); each?.(); } };
  const offers = (kind: string) => useDialogueStore.getState().pending.filter((p) => p.kind === kind);
  const reply = (kind: string, yes: boolean) => { const p = offers(kind)[0]; if (p) answerProposal(useDialogueStore.getState().take(p.id)!, yes, hours()); return p; };
  const quietWar = (a: string, b: string, over = {}) => { D().addCasusBelli(a, b, 'test', 'refusedUltimatum'); D().aiAct(a, b, 'declare_war', 'test'); const pk = pairKey(a, b); useDiplomacyStore.setState((s) => ({ wars: { [pk]: { ...s.wars[pk], ...over } }, rev: s.rev + 1 })); return pk; };
  const hold = (pids: number[], by: string) => useUnitStore.setState((s) => ({ control: { ...s.control, ...Object.fromEntries(pids.map((p) => [p, by])) }, rev: s.rev + 1 }));
  const wear = (pk: string, attacker: number, defender: number) => useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pk]: { ...s.wars[pk], attackerExhaustion: attacker, defenderExhaustion: defender } } }));
  /** Ratification takes its weeks; the rest of the world stands still. */
  const ratify = (pk: string) => { for (let i = 0; i < 60 && D().wars[pk]; i++) { useSimStore.setState({ gameHours: hours() + 24 }); D().tickPeace(hours()); } return !D().wars[pk]; };

  run('statecraft: the table obeys its own rules and the page is the table', () => {
    ok(peaceTermsSelfCheck(), 'the peace table adds up');
    for (const [id, v] of Object.entries(VERBS)) ok(Math.abs(v.regard ?? 0) <= C.biggestMove && Math.abs(v.ours ?? 0) <= C.biggestMove, `${id} moves regard by ${v.regard ?? 0}, never more than ${C.biggestMove}`);
    ok(ACTIONS.every((a) => VERBS[a.id]), 'every act a player can take has its row');
    ok(RELATION.yearly.gift < RELATION.yearly.trust && RELATION.yearly.trust < RELATION.yearly.fear, 'gifts fade first, fear last');
    ok(PACTS.ALLIANCE.trust >= Math.max(...(Object.keys(PACTS) as TreatyType[]).map((t) => PACTS[t].trust)), 'betraying an ally is the worst breach');
    const families = new Set(Object.values(GROUNDS).map((g) => g.family));
    ok(families.size === 5, 'reasons for war come from four families, or there is none');
    ok(WAR_COST.prestige / (WAR_COST.prestige + WAR_COST.noReason) <= C.goodReason, 'the best reason costs a fraction of no reason');
    ok(readFileSync('../docs/DIPLOMACY_DICTIONARY.md', 'utf8').replace(/\r\n/g, '\n') === diplomacyDictionaryMarkdown(), 'docs/DIPLOMACY_DICTIONARY.md is the table as it stands (node scripts/combat-dict.mjs rewrites it)');
    plain([...Object.values(GROUNDS).map((g) => g.words), ...Object.values(PACTS).map((p) => p.oblige), ...ACTIONS.flatMap((a) => [a.label, a.blurb])], 'reasons, obligations and acts');
  });

  run('statecraft: friendship cannot be bought, a gift is worth half when repeated, and no act moves regard past the limit', () => {
    freshCampaign('IND');
    const them = ACTING_POWERS.find((n) => n !== 'IND' && Math.abs(baselineOpinion(n, 'IND')) < 6 && !D().pairMods(n, 'IND').treaties.length)!;
    const rich = () => { useSimStore.setState({ treasury: 9e12 }); usePrestige.setState({ points: 90 }); };
    rich();
    const o0 = D().opinionOf(them, 'IND');
    ok(D().act('gift', them).ok, `a gift goes to ${nm(them)}`);
    const first = D().opinionOf(them, 'IND') - o0;
    useSimStore.setState({ gameHours: hours() + VERBS.gift.turns * TURN_DAYS * 24 });
    const g1 = goodwill(them, 'IND'), share = freshness('IND', them, 'gift');
    D().act('gift', them);
    const second = goodwill(them, 'IND') - g1;
    ok(first > 5 && share === RELATION.repeat && Math.abs(second - first / 2) < 0.6, `the first is worth ${first.toFixed(1)}, the next ${second.toFixed(1)}`);
    let most = 0;
    const kind = ACTIONS.filter((a) => a.kind === 'positive' && !a.effect.addTreaty && !a.effect.restore).map((a) => a.id);
    for (let t = 0; t < (C.spamYears * 360) / TURN_DAYS; t++) {
      useSimStore.setState({ gameHours: hours() + TURN_DAYS * 24 }); rich();
      for (const id of kind) { const o = D().opinionOf(them, 'IND'); if (D().act(id, them).ok) most = Math.max(most, Math.abs(D().opinionOf(them, 'IND') - o)); }
    }
    const v = treatyVerdict('IND', them, 'ALLIANCE', diplomacyView());
    ok(!v.accept && !treatyVerdict('IND', them, 'DEFENCE', diplomacyView()).accept, `${C.spamYears} years of every kind act leaves ${nm(them)} at ${D().opinionOf(them, 'IND').toFixed(0)}: no alliance, no defence pact (${v.reason})`);
    ok(goodwill(them, 'IND') <= RELATION.goodwillMost + 1e-6 && most <= C.biggestMove, `goodwill stops at ${RELATION.goodwillMost}, no act moved regard more than ${most.toFixed(1)}`);
    const again = D().act('gift', them);
    ok(!D().act('gift', them).ok && !!D().availability('gift', them).reason, `and it cannot be sent twice in a turn (${again.ok ? D().availability('gift', them).reason : again.reason})`);
  });

  run('statecraft: treaties run for a term, end with notice, are renewed by those who want to, and breaking one is remembered for years', () => {
    freshCampaign('IND');
    const friend = ACTING_POWERS.filter((n) => n !== 'IND').sort((a, b) => D().opinionOf(b, 'IND') - D().opinionOf(a, 'IND'))[0], pk = pairKey('IND', friend);
    const sign = (t: TreatyType) => useDiplomacyStore.setState((s) => ({ treaties: { ...s.treaties, [pk]: [...(s.treaties[pk] ?? []).filter((x) => x !== t), t] }, rev: s.rev + 1 }));
    useDiplomacyStore.setState({ treaties: {} });
    sign('NAP'); sign('TRADE'); pass(1);
    const v = X.pactsWith(friend);
    ok(v.length === 2 && /Runs another (99|100) turns/.test(v[0].runs), `the pact says how long it runs: ${v[0].runs}`);
    plain(v.flatMap((p) => [p.label, p.oblige, p.runs, p.notice, p.breaking]), 'treaty terms');
    // notice
    const t0 = trustOf(friend, 'IND');
    ok(X.giveNotice('IND', friend, 'TRADE').ok && D().pairMods('IND', friend).treaties.includes('TRADE'), 'notice is given, and the treaty still binds');
    pass(PACTS.TRADE.notice + 1);
    ok(!D().pairMods('IND', friend).treaties.includes('TRADE') && Math.abs(trustOf(friend, 'IND') - t0) < 0.5, 'it ends when the notice runs out, and costs no trust');
    // expiry and renewal
    pass(PACTS.NAP.turns - PACT.askBefore - PACTS.TRADE.notice - 2);
    pass(2);
    const ask = offers('TREATY').find((p) => p.renew);
    if (X.wouldRenew('IND', friend, 'NAP')) {
      ok(!!ask, `${nm(friend)} asks for another term before it runs out`);
      if (ask) answerProposal(useDialogueStore.getState().take(ask.id)!, true, hours());
      pass(PACT.askBefore + 2);
      ok(D().pairMods('IND', friend).treaties.includes('NAP'), 'renewed, it runs on');
    } else ok(!ask, 'a country that thinks little of us lets it run out');
    pass(PACTS.NAP.turns + 2);
    if (offers('TREATY').some((p) => p.renew)) reply('TREATY', false);
    pass(PACT.askBefore + 2);
    ok(!D().pairMods('IND', friend).treaties.includes('NAP'), 'left alone, it ends on its day');
    // breaking
    sign('NAP'); pass(1);
    const other = ACTING_POWERS.find((n) => n !== 'IND' && n !== friend)!, before = trustOf(friend, 'IND'), name0 = trustOf(other, 'IND'), pres = prestigeOf();
    ok(X.breakPact('IND', friend, 'NAP').ok, 'we tear it up');
    const after = trustOf(friend, 'IND');
    ok(before - after >= C.betrayal.still && trustOf(other, 'IND') < name0 && prestigeOf() < pres, `their trust falls from ${before.toFixed(0)} to ${after.toFixed(0)}, others trust us less too, and our prestige falls`);
    ok(groundOf(friend, 'IND').id === 'brokenPact', 'and it gives them a reason for war');
    useSimStore.setState({ gameHours: hours() + C.betrayal.years * 360 * 24 });
    ok(before - trustOf(friend, 'IND') >= C.betrayal.still, `${C.betrayal.years} years later it is still ${(before - trustOf(friend, 'IND')).toFixed(0)} below where it was`);
    ok(!treatyVerdict('IND', friend, 'NAP', diplomacyView()).accept || trustOf(friend, 'IND') >= PACTS.NAP.needs.trust, 'and no signature is given to a word nobody believes');
  });

  run('statecraft: a war costs what its size and its reason say, and the reason is read off the world', () => {
    freshCampaign('USA');
    const p = (a: string, b: string, why?: GroundId) => { useDiplomacyStore.setState({ casusBelli: {}, grounds: {} }); if (why) D().addCasusBelli(a, b, 'x', why); return warPrice(a, b); };
    const cuba = p('USA', 'CUB'), china = p('USA', 'CHN');
    const skip = 3 * QUARREL.skip.standing; // (both out of a calm sky: three steps skipped)
    ok(china.prestige - skip > (cuba.prestige - skip) * 1.4 && china.stability > cuba.stability * 3, `a war with no reason costs ${cuba.prestige} prestige and ${cuba.stability} stability against Cuba, ${china.prestige} and ${china.stability} against China`);
    const good = p('USA', 'CHN', 'authorised');
    ok(good.prestige <= china.prestige * C.goodReason && good.stability === 0, `with the best reason ${good.prestige} and nothing at home`);
    ok(cuba.anger < china.anger && warSize('USA', 'CUB') === WAR_COST.size[0], 'and the world is less angry over a small one');
    D().addCasusBelli('USA', 'CHN', 'x', 'border');
    ok(D().grounds[dirKey('USA', 'CHN')] === 'authorised', 'a poorer reason never replaces a better one');
    plain([cuba.says, china.says, good.says], 'the stakes');
    // live reasons
    useDiplomacyStore.setState({ casusBelli: {}, grounds: {}, treaties: { ...D().treaties, [pairKey('BRA', 'ARG')]: ['DEFENCE'] } });
    quietWar('CHL', 'ARG');
    ok(groundOf('BRA', 'CHL').id === 'defendAlly', 'a country attacking one we are sworn to gives us a reason');
    ok(evaluate(D().wars[pairKey('CHL', 'ARG')], 'BRA', COALITION.passes.obligation, 0).kind !== 'none', 'and a defence pact is called on, like an alliance');
    useDiplomacyStore.setState((s) => ({ wars: {}, sanctions: { ...s.sanctions, [dirKey('CHL', 'PER')]: ['SANCTIONS', 'EMBARGO'] } }));
    ok(groundOf('PER', 'CHL').id === 'heavySanctions', 'so does a full cut of trade and money');
    useUnitStore.getState().ensureOrbat('CHL');
    const u = useUnitStore.getState().units.find((x) => x.nation === 'CHL' && domainOfType(x.type) === 'land')!;
    useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === u.id ? { ...x, location: provincesOf('BOL')[0] } : x)), rev: s.rev + 1 }));
    ok(groundOf('BOL', 'CHL').id === 'theirTroops', 'so do their troops on our land');
    // recognition
    const pid = provincesOf('CHL')[1];
    usePoliticsStore.setState((s) => ({ breakaways: { ...s.breakaways, [pid]: { since: 0, strength: 100, entrenched: true } } }));
    ok(!D().availability('recognise', 'CUB').ok && D().availability('recognise', 'CHL').ok && D().act('recognise', 'CHL').ok, 'a breakaway region can be recognised, where there is one');
    ok(groundOf('USA', 'CHL').id === 'persecution' && D().act('unrecognise', 'CHL').ok && groundOf('USA', 'CHL').id === 'none', 'its cause becomes ours until we take it back');
  });

  run('statecraft: ultimatums are given in to, refused, answered with less, or called as a bluff', () => {
    freshCampaign('USA');
    const near = X.borderLand('USA', 'MEX').slice(0, 2);
    ok(near.length === 2 && near.every((p) => [...neighbours(p)].some((q) => useWorldStore.getState().provinces.get(q)?.nationId === 'USA')), 'the land to demand is along the border');
    ok(!!X.demandProblem('USA', 'MEX', [{ id: 'CEDE_LAND', pids: [capitalProvinceOf('MEX')!] }]) && !!X.demandProblem('USA', 'GBR', [{ id: 'TRIBUTE' }]) && !!X.demandProblem('USA', 'MEX', [{ id: 'LIFT_SANCTIONS' }]) && !!X.demandProblem('USA', 'MEX', [{ id: 'VASSAL' }]) === false, 'no capital, nothing of an ally, nothing they have not done; a country can be asked to become a vassal only across a very large gap');
    const odds = X.demandOdds('USA', 'MEX', [{ id: 'CEDE_LAND', pids: near }]), quiet = X.demandOdds('USA', 'MEX', [{ id: 'CEDE_LAND', pids: near }], true);
    ok(odds.chance >= quiet.chance && odds.reasons.length >= 3, `odds are shown with their reasons (${Math.round(odds.chance * 100)}%, in private ${Math.round(quiet.chance * 100)}%)`);
    plain([odds.says, ...odds.reasons.map((r) => r.label), X.demandWords({ id: 'CEDE_LAND', pids: near })], 'odds and demands');
    // the same demand of countries of every kind: some yield, some do not, and it is the same on a replay
    const ask = (them: string) => { freshCampaign('USA'); useDiplomacyStore.setState({ casusBelli: {}, grounds: {} }); const r = X.sendUltimatum(them, [{ id: 'TRIBUTE' }, { id: 'DEMILITARISE', pids: provincesOf(them).filter((p) => p !== capitalProvinceOf(them)).slice(0, 2) }], 4); if (!r.ok) return null; pass(1); const u = X.useStatecraft.getState().ultimatums.find((x) => x.to === them); return u ? u.state : 'yielded'; };
    const tried = ACTING_POWERS.filter((n) => n !== 'USA' && !X.demandProblem('USA', n, [{ id: 'TRIBUTE' }])).slice(0, 40), out = new Map(tried.map((n) => [n, ask(n)] as const)), of = (s: string) => tried.filter((n) => out.get(n) === s);
    ok(of('yielded').length > 0 && of('refused').length > 0, `${tried.length} countries asked: ${of('yielded').length} give in, ${of('countered').length} offer less, ${of('refused').length} refuse`);
    ok(tried.slice(0, 6).every((n) => ask(n) === out.get(n)), 'and the same campaign gets the same answers');
    // given in to
    const soft = of('yielded')[0];
    freshCampaign('USA'); const cash = useSimStore.getState().treasury, p0 = prestigeOf(), f0 = fearOf(soft, 'USA');
    ask(soft);
    ok(useSimStore.getState().treasury > cash && prestigeOf() > p0 && fearOf(soft, 'USA') > f0, `the money is paid, our prestige rises, and they fear us more (${f0.toFixed(0)} to ${fearOf(soft, 'USA').toFixed(0)})`);
    ok(said(/gives in/) && dread(soft, 'USA') > 0 && Object.values(X.useStatecraft.getState().demil).some((z) => z.owner === soft), `${nm(soft)} pays, takes its troops out, and fears us more`);
    // refused: a reason, a limited war, or a bluff
    const hard = of('refused').find((n) => { ask(n); return D().availability('declare_war', n).ok; })!;
    ask(hard);
    ok(groundOf('USA', hard).id === 'refusedUltimatum' || GROUNDS[groundOf('USA', hard).id].good >= GROUNDS.refusedUltimatum.good, `${nm(hard)} refuses, and that is a good reason for war`);
    const pBefore = prestigeOf(), tr = trustOf(hard, 'USA');
    pass(ULTIMATUM.act + 1);
    ok(said(/bluff is called/i) && prestigeOf() < pBefore && trustOf(hard, 'USA') < tr && groundOf('USA', hard).id !== 'refusedUltimatum', 'doing nothing costs prestige and trust, and the reason is gone');
    ask(hard);
    const strike = D().act('declare_war', hard);
    ok(strike.ok && X.useStatecraft.getState().aims[pairKey('USA', hard)]?.who === 'USA' && !D().wars[pairKey('USA', hard)].unprovoked, 'going to war over it is a war with limited aims, and nobody calls it unprovoked' + (strike.reason ? ` (${strike.reason})` : ''));
    ok(!X.useStatecraft.getState().ultimatums.length, 'and the ultimatum is spent');
    // an offer of less
    const some = of('countered')[0];
    if (some) { ask(some); const o = offers('COUNTER')[0]; ok(!!o && o.demands!.length === 1, `${nm(some)} offers less: ${o?.detail}`); plain([o?.headline, o?.detail, o?.consequence], 'their offer'); reply('COUNTER', false); ok(X.useStatecraft.getState().ultimatums[0]?.state === 'refused', 'turning it down counts as a refusal'); }
    // in private
    freshCampaign('USA');
    const r0 = D().opinionOf(hard, 'USA');
    ok(!X.privateDemand(hard, { id: 'REGIME' }).ok && D().opinionOf(hard, 'USA') < r0 && D().opinionOf(hard, 'USA') > r0 - 10 && !X.privateDemand(hard, { id: 'TRIBUTE' }).ok, 'a refusal in private costs a little warmth, and we cannot ask again at once');
    plain(news().flatMap((n) => [n.headline, n.detail]), 'the news');
  });

  run('statecraft: what decides a ratification belongs to its campaign and its save', () => {
    freshCampaign('IND');
    useRegimeStore.getState().publishLegitimacy(hours());
    const was = cachedLegitimacy('PAK'), kept = useRegimeStore.getState().support;
    ok(kept.PAK === was, `support is kept with the game (${was.toFixed(2)})`);
    setLegitimacyCache([['PAK', 0.01]]); useRegimeStore.getState().syncOverrides();
    ok(cachedLegitimacy('PAK') === was, 'a loaded game reads the support it was saved with');
    setLegitimacyCache([['PAK', 0.01]]); freshCampaign('IND');
    ok(cachedLegitimacy('PAK') !== 0.01, 'and a new campaign starts without the last one\'s');
  });

  run('statecraft: a war of ours ends at the table, on terms both sides wrote', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 5e11 });
    useUnitStore.getState().ensureOrbat('PAK');
    const pk = quietWar('IND', 'PAK'), cap = capitalProvinceOf('PAK')!;
    const land = X.borderLand('IND', 'PAK').slice(0, 4), give = (pid: number): TermItem => ({ kind: 'province', from: 'PAK', pid });
    ok(!!T.termsProblem(pk, []) && !T.propose(pk, [give(land[0])]).ok, 'nobody listens in the first turns');
    pass(TABLE.firstTurns + 1);
    ok(/capital/.test(T.termsProblem(pk, [give(cap)]) ?? '') && /not theirs/.test(T.termsProblem(pk, [give(provincesOf('CHN')[0])]) ?? ''), 'no capital, and nothing that is not theirs');
    const r0 = T.propose(pk, land.map(give));
    ok(!r0.ok && !!D().wars[pk], `an even war buys nothing: ${r0.reason}`);
    ok(!T.propose(pk, [give(land[0])]).ok, 'and a refusal closes the table for a while');
    pass(TABLE.restTurns + 1); useDialogueStore.setState({ pending: [] });
    // we win: ground held, they are worn out, prisoners taken
    hold(land, 'IND'); wear(pk, 0.1, 0.75);
    useWarLedger.getState().open(pk, D().wars[pk]); for (const p of land) useWarLedger.getState().addScore(pk, 'attacker', 'zone', 2 * valueOf(p));
    useWarLedger.getState().addCaptives('IND', 'PAK', 3000);
    const hand = T.handOf(pk)!;
    ok(hand.leverage > TABLE.offersAt, `${hand.says} (${hand.leverage.toFixed(0)} points)`);
    const everything: TermItem[] = [...land.map(give), { kind: 'vassal', from: 'PAK' }, { kind: 'regime', from: 'PAK' }];
    ok(!T.readTerms(pk, everything).accept, 'they still do not sign everything away');
    const far = provincesOf('PAK').filter((p) => p !== cap && !land.includes(p));
    const terms: TermItem[] = [...land.slice(0, 2).map(give), { kind: 'reparations', from: 'PAK', share: 0.5 }, { kind: 'demilitarise', from: 'PAK', pid: far[0] }, { kind: 'arms', from: 'PAK' }, { kind: 'prisoners', from: 'IND' }];
    wear(pk, 0.1, 0.95);
    const read = T.readTerms(pk, terms);
    ok(read.accept, `${read.says} (short by ${read.short.toFixed(1)})`);
    const units = useUnitStore.getState().units.filter((u) => u.nation === 'PAK').length, pres = prestigeOf();
    ok(T.propose(pk, terms).ok && D().peace[pk]?.stage === 'RATIFICATION', 'they agree and it goes to be ratified');
    ok(ratify(pk), 'the treaty is ratified and the war is over');
    const cash = useSimStore.getState().treasury;
    const mine = (p: number) => useWorldStore.getState().provinces.get(p)?.nationId === 'IND';
    ok(land.slice(0, 2).every(mine) && !land.slice(2).some(mine), 'the two provinces signed for are ours, the two we only held go back');
    const sch = D().peace[pk]?.schedule;
    ok(!!sch && sch.payer === 'PAK' && sch.payee === 'IND' && Math.abs(cash - 5e11) < 1e9, 'reparations come as payments over the years, not as a cheque as well');
    ok(X.demilitarised(far[0], 'PAK') && !X.demilitarised(far[0], 'IND') && !useUnitStore.getState().units.some((u) => u.nation === 'PAK' && u.location === far[0]), 'their troops have left the zone, and may not come back');
    ok(!!recruitRefusal('PAK') && useUnitStore.getState().units.filter((u) => u.nation === 'PAK').length === units, `their army is capped, not deleted (${recruitRefusal('PAK')})`);
    ok(X.captivesOf('IND', 'PAK') === 0, 'the prisoners are home');
    ok((D().cooldowns[`${dirKey('PAK', 'IND')}:declare_war`] ?? 0) - hours() > (WAR_RULES.truceYears / GAME.truce) * 0.9 * 360 * 24 && prestigeOf() > pres, 'a treaty binds both, and winning at the table is worth prestige');
    ok(D().grounds[dirKey('PAK', 'IND')] === 'annexed', 'but land not accepted for good stays a reason to come back');
    plain([hand.says, read.says, ...terms.map((t) => X.termWords(t, t.from === 'IND' ? 'PAK' : 'IND')), ...news().flatMap((n) => [n.headline, n.detail])], 'the table and the news');
  });

  run('statecraft: the other side offers, counters and names its price; a limited war can stop where it was meant to', () => {
    freshCampaign('IND');
    let pk = quietWar('IND', 'PAK');
    const land = X.borderLand('IND', 'PAK').slice(0, 3);
    hold(land, 'IND'); pass(MEDIATE.after); useDialogueStore.setState({ pending: [] }); X.useStatecraft.setState({ rest: {} }); wear(pk, 0.05, 0.7); pass(1);
    const p = offers('PEACE')[0];
    ok(!!p && p.from === 'PAK' && p.items!.some((t) => t.kind === 'province' && t.from === 'PAK'), `losing, they ask for peace: ${p?.detail}`);
    plain([p?.headline, p?.detail, p?.consequence], 'the offer');
    ok(dialogueSelfCheck(diplomacyView()), 'a campaign resumed in the middle of this war still passes the start-up test');
    ok(T.lostOf(pk, 'PAK') > 0 && T.readTerms(pk, p!.items!).accept, 'and it is an offer they would sign');
    ok(!/refused/.test(T.termsProblem(pk, p!.items!) ?? ''), 'and their offer does not stop us from making one of our own');
    reply('PEACE', true);
    ok(ratify(pk) && land.some((x) => useWorldStore.getState().provinces.get(x)?.nationId === 'IND'), 'accepted, it is signed and the land is ours');
    // they are winning
    freshCampaign('IND'); pk = quietWar('CHN', 'IND');
    const lostLand = X.borderLand('CHN', 'IND').slice(0, 3);
    hold(lostLand, 'CHN'); pass(MEDIATE.after); useDialogueStore.setState({ pending: [] }); X.useStatecraft.setState({ rest: {} }); wear(pk, 0.05, 0.9); pass(1);
    const d = offers('PEACE')[0];
    ok(!!d && d.items!.every((t) => t.from === 'IND') && T.readTerms(pk, d.items!).accept, `winning, they name their price: ${d?.detail}`);
    // a near miss comes back with less
    freshCampaign('IND'); pk = quietWar('IND', 'PAK'); hold(land, 'IND'); pass(TABLE.firstTurns + 1); useDialogueStore.setState({ pending: [] });
    const give = (pid: number): TermItem => ({ kind: 'province', from: 'PAK', pid }), wish: TermItem[] = [...land.map(give), { kind: 'reparations', from: 'PAK', share: 1 }];
    let countered = false;
    for (let e = 0; e <= 1 && !countered; e += 0.05) { wear(pk, 0, e); const r = T.readTerms(pk, wish); countered = !r.accept && !!r.counter?.length; }
    ok(countered && !T.propose(pk, wish).ok && offers('PEACE')[0]?.items!.length < wish.length, 'close to a deal, they answer with less than we asked');
    // limited aims
    freshCampaign('IND'); useDiplomacyStore.setState({ casusBelli: {}, grounds: {} });
    X.useStatecraft.setState({ ultimatums: [{ id: 'U1', from: 'IND', to: 'PAK', demands: [{ id: 'CEDE_LAND', pids: land.slice(0, 2) }], sentAt: 0, answerAt: 0, deadline: 1, state: 'sent' }] });
    X.refused(X.useStatecraft.getState().ultimatums[0]);
    ok(D().act('declare_war', 'PAK').ok, 'war over the two provinces we demanded'); pk = pairKey('IND', 'PAK');
    useDiplomacyStore.setState((s) => ({ wars: { [pk]: { ...s.wars[pk], defenderAllies: [], attackerAllies: [] } } }));
    ok(X.useStatecraft.getState().aims[pk].demands[0].pids!.length === 2 && !T.canSettle(pk) && !T.settle(pk).ok, 'the war is for those two and we do not hold them yet');
    hold([land[0]], 'IND');
    const half = X.warScore(pk, 'attacker');
    hold(land.slice(0, 2), 'IND');
    ok(X.warScore(pk, 'attacker') - half > SCORE.aims * 0.2 && X.aimsHeld(pk, 'attacker') === 1, 'holding what the war was for counts extra in the score');
    pass(TABLE.firstTurns + 1);
    ok(!!D().wars[pk] && said(/have what we went to war for/) && T.canSettle(pk), 'holding it all does not end the war: we are told, and may offer to stop');
    useDialogueStore.setState({ pending: [] }); wear(pk, 0.02, 0.5);
    const s = T.settle(pk);
    ok(s.ok && D().peace[pk]?.agreed?.binding === false, `they agree to stop there (${s.reason ?? 'agreed'})`);
    ok(ratify(pk) && land.slice(0, 2).every((x) => useWorldStore.getState().provinces.get(x)?.nationId === 'IND'), 'the two provinces are signed over');
    ok(X.resuming('PAK', 'IND') && (D().cooldowns[`${dirKey('PAK', 'IND')}:declare_war`] ?? 0) <= hours() + 1 && D().hasCasusBelli('PAK', 'IND'), 'it binds nobody: either may start again');
    ok(/tears up the settlement/.test(warPrice('IND', 'PAK').says), 'and is told what that would cost');
  });

  run('statecraft: a whole war played out: it goes on until terms are signed, and a good reason keeps the world calm', () => {
    freshCampaign('IND');
    play(0.03);
    D().addCasusBelli('IND', 'PAK', 'they refused our ultimatum', 'refusedUltimatum');
    ok(D().act('declare_war', 'PAK').ok, 'India goes to war with Pakistan over a refused ultimatum');
    const pk = pairKey('IND', 'PAK');
    let offered = 0, signed = 0, sanctions = 0, unasked = false;
    play(1.2, (day) => {
      sanctions = Math.max(sanctions, Object.entries(D().sanctions).filter(([k, l]) => l.length && k.endsWith('>IND')).length);
      const p = offers('PEACE').find((x) => x.war === pk);
      if (p && !offered) offered = day;
      if (p) reply('PEACE', true);
      if (!offered && D().peace[pk]?.stage === 'RATIFICATION') unasked = true;
      if (!D().wars[pk] && !signed) signed = day;
    });
    ok(offered > 0 && signed > offered && !said(/has frozen/), `terms are offered in turn ${Math.ceil(offered / 7)} and signed in turn ${Math.ceil(signed / 7)}`);
    ok(!unasked, 'and nothing is signed over our heads');
    ok(sanctions < 12, `${sanctions} countries sanction us at the worst: a fair reason does not isolate a country`);
    plain(news().filter((n) => n.category === 'DIPLOMATIC').flatMap((n) => [n.headline, n.detail]), 'a year of diplomatic news');
  });

  run('statecraft: friends are asked and answer for themselves, a third country can host talks, and an aggressor meets a coalition', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 5e11 });
    useDiplomacyStore.setState((s) => ({ treaties: { ...s.treaties, [pairKey('IND', 'BTN')]: ['DEFENCE'] }, rev: s.rev + 1 }));
    // called on
    const call = () => { useDialogueStore.setState({ pending: [] }); const pk = quietWar('CHN', 'BTN'); return { pk, p: offers('CALL')[0] }; };
    let c = call();
    ok(!!c.p && c.p.from === 'BTN' && !D().wars[c.pk].defenderAllies.includes('IND'), `we are asked, not marched in: ${c.p?.detail}`);
    plain([c.p?.headline, c.p?.detail, c.p?.consequence], 'the call');
    for (let i = 1; i <= 3; i++) { useSimStore.setState({ gameHours: hours() + 24 }); aiTick(hours()); }
    ok(!!D().wars[c.pk] && !D().wars[c.pk].defenderAllies.includes('IND'), 'and the days when others join do not join us');
    const t0 = trustOf('BTN', 'IND'), pr = prestigeOf();
    useDialogueStore.setState({ pending: [c.p!] }); reply('CALL', false);
    ok(trustOf('BTN', 'IND') < t0 - 15 && prestigeOf() < pr, 'staying out breaks our word, and it shows');
    freshCampaign('IND'); useDiplomacyStore.setState((s) => ({ treaties: { ...s.treaties, [pairKey('IND', 'BTN')]: ['DEFENCE'] }, rev: s.rev + 1 }));
    c = call(); const cash = useSimStore.getState().treasury;
    X.answerCall(c.p!, 'supplies');
    ok(useSimStore.getState().treasury < cash && !D().wars[c.pk].defenderAllies.includes('IND'), 'or we send supplies and stay out of the fighting');
    freshCampaign('IND'); useDiplomacyStore.setState((s) => ({ treaties: { ...s.treaties, [pairKey('IND', 'BTN')]: ['DEFENCE'] }, rev: s.rev + 1 }));
    c = call(); reply('CALL', true);
    ok(D().wars[c.pk].defenderAllies.includes('IND'), 'or we join');
    // calling
    freshCampaign('IND'); useDiplomacyStore.setState((s) => ({ treaties: { ...s.treaties, [pairKey('IND', 'BGD')]: ['ALLIANCE'], [pairKey('IND', 'NPL')]: ['ALLIANCE'] }, rev: s.rev + 1 }));
    D().applyDelta('BGD', 'IND', 80); D().applyDelta('NPL', 'IND', -200);
    const pk = quietWar('PAK', 'IND'), yes = X.callOdds(pk, 'BGD'), no = X.callOdds(pk, 'NPL');
    ok(yes.join && !no.join, `one ally would come (${yes.score.toFixed(0)}: ${yes.says}), one would not (${no.score.toFixed(0)}: ${no.says})`);
    ok(X.callAlly(pk, 'BGD', 'join').ok && D().wars[pk].defenderAllies.includes('BGD'), 'and the one that comes is in the war');
    const n0 = trustOf('BRA', 'NPL'); X.callAlly(pk, 'NPL', 'join');
    ok(trustOf('BRA', 'NPL') < n0, 'the one that stays out loses its good name');
    plain([yes.says, no.says, ...news().flatMap((n) => [n.headline, n.detail])], 'their answers');
    // hosting
    freshCampaign('CHE'); usePrestige.setState({ points: 60 });
    const w = quietWar('IND', 'PAK', { front: 0 });
    D().applyDelta('IND', 'CHE', 40); D().applyDelta('PAK', 'CHE', 40);
    const early = X.mediateWar(w);
    ok(!early.ok && /want to talk/.test(early.reason ?? ''), `a fresh war does not want a host (${early.reason})`);
    X.useStatecraft.setState({ rest: {} }); wear(w, 0.6, 0.6);
    const p1 = prestigeOf();
    ok(X.mediateWar(w).ok && D().peace[w]?.mediator === 'CHE', 'worn out, they come to our table');
    D().tableAgreed(w, { items: [], binding: true, by: 'IND' }, hours());
    ok(ratify(w) && prestigeOf() > p1, 'they sign, and the host is thanked for it');
    freshCampaign('IND');
    const own = quietWar('IND', 'PAK'); wear(own, 0.3, 0.6); pass(MEDIATE.after + 1);
    const m = offers('MEDIATION')[0];
    ok(!!m && !!nm(m.from), `somebody offers to host ours: ${m?.headline}`);
    plain([m?.headline, m?.detail, m?.consequence], 'the offer to host');
    reply('MEDIATION', true);
    ok(D().peace[own]?.channel === 'MEDIATOR', 'and accepting stops the guns');
    // a coalition
    freshCampaign('DEU');
    const calm = X.worldOpinionOf('RUS');
    X.addInfamy('RUS', 60); useDiplomacyStore.setState((s) => ({ deltas: { ...s.deltas, ...Object.fromEntries(ACTING_POWERS.filter((n) => n !== 'RUS').map((n) => [dirKey(n, 'RUS'), (s.deltas[dirKey(n, 'RUS')] ?? 0) - 20])) }, rev: s.rev + 1 }));
    pass(1);
    const co = X.coalitionAgainst('RUS');
    ok(X.worldOpinionOf('RUS') < calm - 10 && !!co && co.members.length >= WORLD.coalition.least, `a country everyone fears and dislikes meets a coalition: ${co?.members.map(nm).join(', ')}`);
    const victim = ACTING_POWERS.find((n) => n !== 'RUS' && n !== 'DEU' && co && !co.members.includes(n))!;
    const cw = quietWar('RUS', victim);
    ok(co!.members.some((n) => evaluate(D().wars[cw], n, COALITION.passes.obligation, 0).kind !== 'none'), `its members answer for ${nm(victim)}`);
    ok(!X.coalitionAgainst('CHE') && X.worldWord(X.worldOpinionOf('CHE')).length > 3, 'and nobody forms one against a quiet country');
    void CALL;
  });

  run('statecraft: vassals, imposed governments, new leaders; land breaks away one province a turn; it reloads the same', () => {
    freshCampaign('USA');
    X.makeVassal('CUB', 'USA');
    ok(X.lordOf('CUB') === 'USA' && D().pairMods('CUB', 'USA').treaties.includes('VASSAL'), 'a vassal has a lord');
    D().addCasusBelli('CUB', 'JAM', 'x', 'authorised');
    const cash = useSimStore.getState().treasury; pass(2);
    ok(useSimStore.getState().treasury > cash && X.lordOf('CUB') === 'USA', 'it pays every turn');
    ok(!X.giveNotice('CUB', 'USA', 'VASSAL').ok, 'and cannot simply give notice');
    freshCampaign('CUB'); X.makeVassal('CUB', 'USA');
    ok(/vassal/.test(D().availability('declare_war', 'JAM').reason ?? ''), `a vassal starts no wars (${D().availability('declare_war', 'JAM').reason})`);
    freshCampaign('USA');
    const g0 = governmentFor('CUB');
    X.carryOut('CUB', 'USA', [{ id: 'REGIME' }]);
    ok(governmentFor('CUB') === governmentFor('USA') && g0 !== governmentFor('CUB'), `a government is put in office (${g0} becomes ${governmentFor('CUB')})`);
    // a new leader
    pass(1); D().act('gift', 'BRA'); const felt = goodwill('BRA', 'USA');
    usePeopleStore.getState().vacate('BRA', 'head', 'retired', hours()); pass(1);
    ok(goodwill('BRA', 'USA') < felt * 0.75 && goodwill('BRA', 'USA') > 0, `a new leader in Brazil keeps part of what the last one felt (${felt.toFixed(1)} to ${goodwill('BRA', 'USA').toFixed(1)})`);
    // the slow breaking up of a country
    freshCampaign('PAK');
    let worst = 0, all = 0;
    const seen = new Set<string>();
    play(0.45, () => { // (since 2026-12-24 a province boils for four turns before it rises, and a country sees one revolt in three turns at most)
      const nation = 'IND', now = hours();
      setPurgeUnrest([[nation, 90]]);
      const fresh = Object.entries(usePoliticsStore.getState().breakaways).filter(([p, b]) => useWorldStore.getState().provinces.get(Number(p))?.nationId === nation && b.since > now - TURN_DAYS * 24);
      worst = Math.max(worst, fresh.length); fresh.forEach(([p]) => seen.add(p)); all = seen.size;
    });
    ok(all > 0 && worst <= 1, `a country in open revolt loses a province at a time (${all} in twenty-three turns, never more than ${worst} in one)`);
    // reload
    freshCampaign('IND'); useSimStore.setState({ treasury: 5e11 });
    D().act('gift', 'BRA'); X.sendUltimatum('PAK', [{ id: 'TRIBUTE' }], 4); X.addInfamy('IND', 9); X.demilitarise('PAK', 'IND', [provincesOf('PAK')[3]]);
    const both = [useBonds, X.useStatecraft] as const, saved = both.map((s) => JSON.stringify((s as unknown as { persist: { getOptions: () => { partialize?: (x: unknown) => unknown } }; getState: () => unknown }).persist.getOptions().partialize?.(s.getState()) ?? s.getState()));
    const look = () => [goodwill('BRA', 'IND'), trustMoved('BRA', 'IND'), X.infamyOf('IND'), X.useStatecraft.getState().ultimatums.length, X.demilitarised(provincesOf('PAK')[3], 'PAK')].join();
    const before = look();
    X.resetStatecraft(); useBonds.setState({ good: {}, trust: {}, dread: {}, last: {} });
    ok(look() !== before, 'a new campaign starts clean');
    both.forEach((s, i) => (s as unknown as { setState: (x: unknown) => void }).setState(JSON.parse(saved[i])));
    ok(look() === before, 'and a saved one reads the same');
    void controllerOf;
  });
}
