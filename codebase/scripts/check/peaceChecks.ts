/** War goals, the score, and peace written on the map (docs/SPEC_DOMINATION.md 12.1, 12.2). */
import { GOAL, GOALS, type GoalId } from '@/config/warGoals';
import { TABLE } from '@/config/diplomacyDictionary';
import { FREE, type TermItem } from '@/sim/peaceTerms';
import { pairKey } from '@/sim/diplomacy';
import { neighbours } from '@/sim/graph';
import { capitalProvinceOf } from '@/sim/territory';
import { publishControl } from '@/sim/controlChannel';
import { leaveOf } from '@/store/allyState';
import { useDialogueStore } from '@/store/dialogueStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { valueOf } from '@/store/landWar';
import { asksOf, asOffered, askMost, clickLand, LAND_COLOR, landTint, openPeace, put, send, setBrush, usePeaceDesk } from '@/store/peaceDesk';
import { aimItems, factsOf, handOf, lostOf, mostTerms, netScore, peoplesIn, piecesOf, propose, readTerms, scoreParts, termsProblem, tipOf } from '@/store/peaceTable';
import { actsOn } from '@/store/peoples';
import { usePickLand, togglePick } from '@/store/pickLand';
import { peopleOf } from '@/store/provinceLife';
import { useSimStore } from '@/store/simStore';
import { aimsHeld, goals, infamyOf, useStatecraft } from '@/store/statecraft';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { chooseGoal, goalWhyNot, landFor } from '@/store/warGoals';
import { useWarLedger } from '@/store/warLedger';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { priceOf } from '@/sim/peaceTerms';

interface Kit { run(name: string, f: () => void): void; ok(c: boolean, what: string): void; freshCampaign(n: string): void }
const D = () => useDiplomacyStore.getState(), W = () => useWorldStore.getState(), T = 168;

export function peaceChecks({ run, ok, freshCampaign }: Kit): void {
  const pk = pairKey('IND', 'PAK');
  const war = (id: GoalId, pids?: number[], by = 'IND', on = 'PAK'): void => { goals.named = { by, on, goal: { id, ...(pids ? { pids } : {}) } }; D().aiAct(by, on, 'declare_war', 'test'); useSimStore.setState((s) => ({ gameHours: s.gameHours + 6 * T })); };
  const begin = (me = 'IND'): void => { freshCampaign(me); useSimStore.setState({ gameHours: 30 * T }); for (const n of ['IND', 'PAK', 'NPL']) useUnitStore.getState().ensureOrbat(n); };
  const hold = (pids: readonly number[], by = 'IND', of = 'PAK'): void => { publishControl(new Map(), new Map([[`${by}>${of}`, [...pids]]])); useUnitStore.setState((s) => ({ control: { ...s.control, ...Object.fromEntries(pids.map((p) => [p, by])) }, rev: s.rev + 1 })); };
  const score = (side: 'attacker' | 'defender', n: number): void => useWarLedger.getState().addScore(pk, side, 'battle', n);
  const ratify = (): void => { for (let i = 0; i < 60 && D().wars[pk]; i++) { useSimStore.setState((s) => ({ gameHours: s.gameHours + 24 })); D().tickPeace(useSimStore.getState().gameHours); } };

  run('peace: 1. a war is for something: the goal is named, counts in the score as it is reached, and costs less at the table', () => {
    begin(); const near = landFor('PAK').filter((p) => neighbours(p).some((q) => W().provinces.get(q)?.nationId === 'IND')).slice(0, 2);
    ok(goalWhyNot('PAK', { id: 'land' }) !== null && goalWhyNot('PAK', { id: 'land', pids: near }) === null && goalWhyNot('PAK', { id: 'land', pids: provincesOf('IND').slice(0, 1) }) !== null && goalWhyNot('PAK', { id: 'land', pids: landFor('PAK').slice(0, GOAL.most + 1) }) !== null, 'land has to be named, be theirs, and not be too much');
    ok(!landFor('PAK').includes(capitalProvinceOf('PAK')!), 'never the capital');
    war('land', near); ok(useStatecraft.getState().aims[pk]?.goal === 'land' && /take land/.test(useWarLedger.getState().wars[pk].aims.attacker.join()), `written down: ${useWarLedger.getState().wars[pk].aims.attacker.join()}`);
    ok(aimsHeld(pk, 'attacker') === 0 && netScore(pk, 'IND') === 0, 'nothing is won yet'); hold([near[0]]);
    const half = aimsHeld(pk, 'attacker'); ok(half > 0.1 && half < 0.95 && netScore(pk, 'IND') > 0 && netScore(pk, 'PAK') === -netScore(pk, 'IND'), `one of two provinces held is ${Math.round(half * 100)}% of the goal; what is plus for one is minus for the other`);
    ok(scoreParts(pk, 'IND').some((x) => x.label === 'The goal' && x.points > 0), 'and the score says so'); hold(near);
    const f = factsOf(pk), goal: TermItem = { kind: 'province', from: 'PAK', pid: near[0] }, plain = { ...f, goal: undefined }; ok(Math.abs(priceOf(goal, f) / priceOf(goal, plain) - GOAL.price) < 1e-9, 'what the war is for costs less than anything else');
    const cap = capitalProvinceOf('PAK')!; begin(); war('regime'); ok(aimsHeld(pk, 'attacker') === 0, 'a new government: nothing yet'); hold([cap]); ok(aimsHeld(pk, 'attacker') === 1, 'their capital in our hands is all of it');
    begin(); war('vassal'); const most = [...landFor('PAK')].sort((a, b) => valueOf(b) - valueOf(a)); hold(most.slice(0, 3)); const some = aimsHeld(pk, 'attacker'); hold([cap, ...most.slice(0, 12)]); ok(some > 0 && some < 1 && aimsHeld(pk, 'attacker') > some, `a vassal: ${Math.round(some * 100)}% with three provinces, ${Math.round(aimsHeld(pk, 'attacker') * 100)}% with the capital and a dozen`);
    begin(); war('revenge'); useWarLedger.getState().addScore(pk, 'attacker', 'losses', 12); ok(aimsHeld(pk, 'attacker') > 0.05, `their army broken by ${Math.round(aimsHeld(pk, 'attacker') * 100)}% of what we want`);
    const cost = (id: GoalId): number => { begin(); const was = infamyOf('IND'); war(id, GOALS[id].picks ? near : undefined); return infamyOf('IND') - was; }; const land = cost('land'), free = cost('free'), vassal = cost('vassal'); ok(free < land && land < vassal, `the world minds freeing (${free.toFixed(1)}) less than taking (${land.toFixed(1)}), and a vassal more (${vassal.toFixed(1)})`);
  });

  run('peace: 2. every country goes to war for something that fits its reason', () => {
    begin(); const claim = chooseGoal('IND', 'PAK', 'claim'), bomb = chooseGoal('ISR', 'IRN', 'nuclear'), hit = chooseGoal('PAK', 'IND', 'attacked');
    ok(claim.id === 'land' && claim.pids!.every((p) => neighbours(p).some((q) => W().provinces.get(q)?.nationId === 'IND')), 'a claim is for land beside one\'s own'); ok(bomb.id === 'regime' && hit.id === 'revenge', 'a bomb is answered with a new government, an attack with a punishment');
    const p = landFor('IND')[0]; useDiplomacyStore.setState((s) => ({ annexations: { ...s.annexations, [p]: { from: 'PAK', to: 'IND', since: 0 } } })); const back = chooseGoal('PAK', 'IND', 'annexed'); ok(back.id === 'land' && back.pids!.includes(p), 'and what was taken is what they want back');
    begin('USA'); D().aiAct('PAK', 'IND', 'declare_war', 'test'); ok(!!useStatecraft.getState().aims[pk]?.goal, `a war among others has one too: ${useStatecraft.getState().aims[pk]?.goal}`);
  });

  run('peace: 3. on the map: a click keeps land, frees it, empties it of troops or hands it to a friend; the colours say what is too much', () => {
    begin(); const near = landFor('PAK').filter((p) => neighbours(p).some((q) => W().provinces.get(q)?.nationId === 'IND')).slice(0, 4), cap = capitalProvinceOf('PAK')!;
    war('land', near.slice(0, 1)); D().joinWar(pk, 'attacker', 'NPL', true, 'test', useSimStore.getState().gameHours); hold(near); score('attacker', 30);
    openPeace(pk); const S = usePeaceDesk.getState; ok(usePickLand.getState().now?.panel === 'peace' && S().pk === pk && S().items.length > 0 && readTerms(pk, S().items).accept, `it opens with what they would sign (${S().items.length} terms)`);
    usePeaceDesk.setState({ items: [] }); togglePick(near[0]); ok(S().items.length === 1 && landTint().get(near[0]) !== LAND_COLOR.held, 'a click takes it'); togglePick(near[0]); ok(S().items.length === 0 && landTint().get(near[0]) === LAND_COLOR.held, 'another gives it back');
    togglePick(cap); ok(S().items.length === 0 && /capital/.test(S().said?.text ?? ''), 'the capital cannot be asked for, and it says so');
    setBrush('free'); clickLand(near[1]); setBrush('empty'); clickLand(near[2]); setBrush({ ally: 'NPL' }); clickLand(near[3]); setBrush('keep'); clickLand(near[0]); const c = landTint(); ok(new Set(near.map((p) => c.get(p))).size >= 3 && S().items.length === 4, 'each in its own colour');
    clickLand(near[3]); ok(S().items.find((t) => t.pid === near[3])!.to === undefined, 'another brush changes what it means'); ok(termsProblem(pk, [{ kind: 'province', from: 'PAK', pid: near[0], to: 'USA' }]) !== null, 'only a friend in this war can get land');
    for (const p of landFor('PAK').slice(0, 12)) if (!S().items.some((t) => t.pid === p)) clickLand(p); const t = tipOf(pk, S().items); ok(t.asked > t.most && t.over.length > 0 && /without/i.test(t.says) && [...landTint().values()].includes(LAND_COLOR.over), `too much: ${t.says}`);
    ok(readTerms(pk, S().items.filter((x) => !t.over.includes(x))).accept, 'and without that they sign'); askMost(); ok(tipOf(pk, S().items).over.length === 0 && mostTerms(pk).length === S().items.length, 'one press asks for what they would sign');
    put({ kind: 'reparations', from: 'PAK', share: 1 }); put({ kind: 'reparations', from: 'PAK', share: 0.25 }); ok(S().items.filter((x) => x.kind === 'reparations').length === 1 && !asksOf('PAK').some((x) => x.kind === 'reparations'), 'one sum of money, not two');
  });

  run('peace: 4. what is signed is done: land to us, to a friend and to a country of its own; bases, rights and years without war', () => {
    begin(); const mine = landFor('PAK'), near = mine.filter((p) => neighbours(p).some((q) => W().provinces.get(q)?.nationId === 'IND')), big = [...mine].sort((a, b) => peopleOf(b) - peopleOf(a)), free = big.find((p) => !near.slice(0, 2).includes(p) && peopleOf(p) > 3e6)!, folk = peoplesIn('PAK')[0];
    war('land', near.slice(0, 1)); D().joinWar(pk, 'attacker', 'NPL', true, 'test', useSimStore.getState().gameHours); hold([near[0], near[1], free]); score('attacker', 90);
    const was = D().opinionOf('NPL', 'IND'), items: TermItem[] = [{ kind: 'province', from: 'PAK', pid: near[0] }, { kind: 'province', from: 'PAK', pid: near[1], to: 'NPL' }, { kind: 'province', from: 'PAK', pid: free, to: FREE }, { kind: 'bases', from: 'PAK' }, { kind: 'truce', from: 'PAK', share: 0.5 }, { kind: 'rights', from: 'PAK', c: folk }];
    ok(termsProblem(pk, items) === null, termsProblem(pk, items) ?? 'nothing stands against it'); const r = propose(pk, items); ok(r.ok, `they sign (${tipOf(pk, items).asked.toFixed(0)} of ${lostOf(pk, 'PAK').toFixed(0)})`); ratify(); ok(!D().wars[pk], 'the war is over');
    const owner = (p: number) => W().provinces.get(p)?.nationId ?? '', neu = owner(free); ok(owner(near[0]) === 'IND' && owner(near[1]) === 'NPL', 'ours is ours, and theirs is Nepal\'s'); ok(neu !== 'PAK' && neu !== 'IND' && controllerOf(free) === neu, `${W().nations.get(neu)?.name} stands on its own`);
    ok(D().opinionOf('NPL', 'IND') > was, 'the friend who got land thanks us'); ok(!!leaveOf('PAK', 'IND', 'AIR_BASE'), 'our aircraft may use their bases'); ok('tongue' in actsOn('PAK', folk) && 'seats' in actsOn('PAK', folk), 'a people of theirs has its language and its seats');
    ok((D().cooldowns['PAK>IND:declare_war'] ?? 0) >= useSimStore.getState().gameHours + 0.45 * TABLE.truceYears * 8640, 'and no war for ten years');
    ok(piecesOf([near[0], near[0] === big[0] ? big[1] : big[0]]).length >= 1 && termsProblem(pk, []) === 'That war is over', 'a war that is over has no table');
  });

  run('peace: 5. their offer lies on the same table: sign it, or change it and answer', () => {
    begin(); const near = landFor('PAK').filter((p) => neighbours(p).some((q) => W().provinces.get(q)?.nationId === 'IND')).slice(0, 3); war('land', near); hold(near); score('attacker', 40);
    const items = mostTerms(pk); ok(items.some((t) => near.includes(t.pid ?? -1)) && aimItems(pk).length === 3, 'our goal comes first in what we ask');
    const everything: TermItem[] = [...items, { kind: 'arms', from: 'PAK' }]; const r = readTerms(pk, everything); if (!r.accept && r.counter) { openPeace(pk); usePeaceDesk.setState({ items: everything }); send(); const o = useDialogueStore.getState().pending.find((p) => p.kind === 'PEACE'); ok(!!o && usePeaceDesk.getState().theirs === o.id && asOffered(), 'a near miss brings their own terms onto the table'); send(); } else { openPeace(pk); send(); }
    ok(D().peace[pk]?.stage === 'RATIFICATION' && !!usePeaceDesk.getState().said?.ok, `signed: ${usePeaceDesk.getState().said?.text}`); ok(handOf(pk) !== null, 'and the war is still there until the vote'); ratify(); ok(!D().wars[pk], 'then it ends');
  });
}
