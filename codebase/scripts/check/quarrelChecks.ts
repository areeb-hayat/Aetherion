/** Quarrels, the way out of old hatred, warmth from trade, embargoes (docs/SPEC_CLEAR_PLAY.md 9b): a war comes only after every step, a letter names every step, an embargo leaves nothing standing. */
import { bindsToFight } from '@/config/diplomacy';
import { EMBARGO, PATH, QUARREL, STEP_LABEL, TRADE_BOND } from '@/config/quarrel';
import { gridWork } from '@/sim/powerChannel';
import { pairKey } from '@/sim/diplomacy';
import { noticeChoices } from '@/features/notifications/noticeChoices';
import { placeOrder } from '@/store/armsOrders';
import { dealsNow, setDeals } from '@/store/dealState';
import { QUARREL_ANSWERS, useDiplomacyStore, warPrice } from '@/store/diplomacyStore';
import { atStake, EMBARGO_NOTICE, recallTurn } from '@/store/embargo';
import { useEconomyStore } from '@/store/economyStore';
import { useInfluence } from '@/store/influence';
import { leasesTurn } from '@/store/leases';
import { meetingTiles } from '@/store/meetingActs';
import { useNotificationStore } from '@/store/notificationStore';
import { openBase, setBases, useOverseasStore } from '@/store/overseas';
import { pathBlock, propose, stageOf, thrownBack, verdict } from '@/store/peacePath';
import { openLine } from '@/store/powerLines';
import { calm, ease, pressOn, quarrelTurn, stepOf, stir, turnsToNext, warOpen } from '@/store/quarrel';
import { liftedOf, quarrelOf, setPath, useQuarrels } from '@/store/quarrelState';
import { whyRegard } from '@/store/regard';
import { useSimStore } from '@/store/simStore';
import { deals, signContract } from '@/store/stockTrade';
import { moveTrust } from '@/store/bonds';
import { statecraftSteps } from '@/store/statecraft';
import { noteTrade, tradeBondTurn, tradeWarmth } from '@/store/tradeBond';
import { DESIGNS } from '@/config/armsDictionary';
import { armsSellers } from '@/store/armsOrders';
import { useWorldStore } from '@/store/worldStore';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
export function quarrelChecks({ run, ok, freshCampaign, play }: Kit) {
  const D = () => useDiplomacyStore.getState(), H = () => useSimStore.getState().gameHours, on = (turns: number) => useSimStore.setState({ gameHours: H() + turns * 168 });
  const rich = () => { useSimStore.setState({ treasury: 5e12 }); useInfluence.setState((s) => ({ points: { ...s.points, PAK: 100 } })); };
  const letters = (id: string) => useNotificationStore.getState().log.filter((e) => e.id.startsWith(id));

  run('quarrel: 1. three years: every war another country starts comes out of a Crisis of four turns, but for answers and calls', () => {
    freshCampaign('IND'); const crisis: Record<string, number> = {}; const seen = new Set(Object.entries(D().wars).map(([k, w]) => `${k}@${w.since}`)), climbs: string[] = []; let bad = 0, wars = 0;
    const off = useQuarrels.subscribe((s, p) => { for (const [k, q] of Object.entries(s.quarrels)) { const was = p.quarrels[k]; if (was?.step === q.step) { if (q.aim && !was.aim && climbs.includes(k)) climbs.splice(climbs.lastIndexOf(k), 1); continue; } /* (a spark at the border goes straight to a Crisis, and says so: store/flashpoints) */ if (q.step - (was?.step ?? 0) > 1 && q.step !== 2) climbs.push(k); if (q.step === 3) crisis[k] = q.since; } });
    const offWar = useDiplomacyStore.subscribe((s) => { for (const [k, w] of Object.entries(s.wars)) { const id = `${k}@${w.since}`; if (seen.has(id)) continue; seen.add(id); if (w.ground && QUARREL_ANSWERS.has(w.ground)) continue; wars++; if (!(H() - (crisis[k] ?? Infinity) >= QUARREL.up * 168 - 1)) { bad++; console.log('  war out of nothing:', k, w.attacker, w.ground); } } });
    try { play(3); } finally { off(); offWar(); }
    ok(bad === 0, `${wars} wars begun, ${bad} without the steps`); ok(climbs.length === 0, `${climbs.length} quarrels jumped a step`);
    console.log('  open quarrels:', Object.entries(useQuarrels.getState().quarrels).map(([k, q]) => `${k} ${STEP_LABEL[q.step]}`).join(', ') || 'none');
    ok(Object.keys(useQuarrels.getState().quarrels).length < 60, `${Object.keys(useQuarrels.getState().quarrels).length} quarrels in the world, not everybody with everybody`);
  });

  run('quarrel: 2. India cannot attack us out of the blue: each step is told, with the reason, the next step and buttons that calm it', () => {
    freshCampaign('PAK'); rich(); useNotificationStore.setState({ log: [] });
    ok(!warOpen('IND', 'PAK'), 'no war out of Calm'); D().addCasusBelli('IND', 'PAK', 'a border raid', 'incident');
    for (let step = 1; step <= 3; step++) {
      ok(pressOn('IND', 'PAK', 'our raid across the border') && stepOf('IND', 'PAK') === step, `it goes to ${STEP_LABEL[step]}`);
      ok(!pressOn('IND', 'PAK', 'again') && stepOf('IND', 'PAK') === step, 'and no further the same turn');
      const e = letters('quarrel:').find((x) => x.id.startsWith(`quarrel:IND:${step}:`)); ok(!!e && /Reason: .+\. If nothing changes: .+ in 4 turns/.test(e.detail ?? ''), e ? `${e.headline}. ${e.detail}` : `no letter for ${STEP_LABEL[step]}`);
      const ways = e ? noticeChoices(e) : []; ok(ways.some((w) => w.id === 'calm') && ways.length <= 3, `its buttons: ${ways.map((w) => w.label).join(', ')}`);
      if (step < 3) on(QUARREL.up);
    }
    ok((D().sanctions['IND>PAK'] ?? []).length > 0, 'at Sanctions the goods really are banned');
    ok(!warOpen('IND', 'PAK') && turnsToNext('IND', 'PAK') === QUARREL.up, 'a fresh Crisis is no war yet'); on(QUARREL.up);
    ok(meetingTiles('IND', 'friendship').tiles.some((t) => t.id === 'calm'), 'the table offers to calm it');
    D().aiAct('IND', 'PAK', 'declare_war', 'test'); ok(D().wars[pairKey('IND', 'PAK')]?.ready === 1 && !quarrelOf('IND', 'PAK'), 'a war out of a Crisis finds us fully ready, and the quarrel is now the war');
  });

  run('quarrel: 3. what calms it lowers it one step; two armies pulled back cannot attack; left alone it cools', () => {
    freshCampaign('PAK'); rich(); stir('IND', 'PAK', 1, 'words'); const r = D().act('envoy', 'IND'); ok(r.ok && stepOf('PAK', 'IND') === 0, `an envoy ends a strained quarrel (${r.ok ? 'sent' : r.reason})`);
    on(1); ok(!pressOn('IND', 'PAK', 'words'), 'and they leave it alone for a while'); on(QUARREL.rest); stir('IND', 'PAK', 1, 'words'); on(4); pressOn('IND', 'PAK', 'words'); on(4); pressOn('IND', 'PAK', 'words'); ok(stepOf('IND', 'PAK') === 3, 'a Crisis');
    let went = 0; for (let i = 0; i < 40 && stepOf('IND', 'PAK') === 3; i++) { rich(); if (calm('IND', 'apart').ok) went++; else on(1); }
    ok(went === 1 && stepOf('IND', 'PAK') === 2 && (D().cooldowns['IND>PAK:declare_war'] ?? 0) > H() + 7 * 168 && !D().availability('declare_war', 'IND').ok, 'both pull back: neither can attack for eight turns');
    ease('IND', 'PAK', true); ok(stepOf('IND', 'PAK') === 0, 'all the way');
    stir('BTN', 'PAK', 1, 'words'); for (let i = 0; i < 12; i++) { on(1); quarrelTurn(H()); } ok(stepOf('BTN', 'PAK') === 0, 'nobody drives it: it is over');
  });

  run('quarrel: 4. we may skip steps, and each one costs us standing, told before', () => {
    freshCampaign('PAK'); rich(); const calmly = warPrice('PAK', 'IND', false);
    stir('PAK', 'IND', 2, 'us', true); const later = warPrice('PAK', 'IND', false);
    ok(calmly.skip === 3 && later.skip === 1 && calmly.prestige - later.prestige === 2 * QUARREL.skip.standing, `from Calm ${calmly.prestige}, from Sanctions ${later.prestige}`); ok(/skip 3 steps/.test(calmly.says), calmly.says);
  });

  run('quarrel: 5. trade makes friends: both sides warm, more for what one lacks, up to a limit of its own, and it fades', () => {
    freshCampaign('PAK'); const turn = (n: number, lack: boolean) => { for (let i = 0; i < n; i++) { noteTrade('IRN', 'PAK', 3e7, 'OIL', lack); tradeBondTurn(Math.floor(H() / 168), []); on(1); } };
    const before = D().opinionOf('PAK', 'IRN'); turn(1, true); const buyer = tradeWarmth('PAK', 'IRN'), seller = tradeWarmth('IRN', 'PAK'); ok(buyer > seller && seller > 0, `after a turn: the buyer ${buyer.toFixed(2)}, the seller ${seller.toFixed(2)}`);
    turn(80, true); const most = tradeWarmth('PAK', 'IRN'); ok(most > 5 && most <= TRADE_BOND.most, `after 80 turns ${most.toFixed(1)}`); ok(Math.abs(D().opinionOf('PAK', 'IRN') - before - most) < 1.5, 'and it is in what they think of us');
    ok(whyRegard('IRN', 'PAK').some((w) => w.says === 'Sells us oil') || whyRegard('IRN', 'PAK').some((w) => /Sells us/.test(w.says)), whyRegard('IRN', 'PAK').map((w) => `${w.says} ${w.v.toFixed(0)}`).join(', '));
    on(52); ok(tradeWarmth('PAK', 'IRN') < most * 0.4, `a year after it stopped ${tradeWarmth('PAK', 'IRN').toFixed(1)}`);
    freshCampaign('PAK'); play(0.4); const b = Object.keys(useQuarrels.getState().bonds); ok(b.some((k) => !k.includes('PAK')), `${b.length} warm sides after 20 turns, others among themselves too`); ok(JSON.stringify(useQuarrels.getState()).length < 200_000, `${Math.round(JSON.stringify(useQuarrels.getState()).length / 1000)} kB in a save`);
  });

  run('quarrel: 6. the way to friendship with India: five steps, each in its time, and what it lifts stays lifted', () => {
    freshCampaign('PAK'); const first = D().opinionOf('IND', 'PAK'); let turns = 0; const took: number[] = [];
    ok(!propose('CHN').ok || stageOf('PAK', 'CHN') === 1, 'no matter');
    for (let i = 0; i < 700 && stageOf('PAK', 'IND') < 5; i++) {
      rich(); const at = stageOf('PAK', 'IND');
      if (i % 4 === 0) { D().applyDelta('IND', 'PAK', 1.5); moveTrust('IND', 'PAK', 1); } // what gifts, envoys and deals bring a patient player
      noteTrade('PAK', 'IND', 8e7, 'WHEAT', true); tradeBondTurn(Math.floor(H() / 168), []);
      if (!pathBlock('PAK', 'IND') && verdict('IND', 'PAK', at === 3 ? { kind: 'line' } : undefined).yes) { const r = propose('IND', at === 3 ? { kind: 'line' } : undefined); if (r.ok) took.push(turns); else console.log('  ', r.says); }
      on(1); turns++;
    }
    ok(stageOf('PAK', 'IND') === 5, `five steps, at turns ${took.join(', ')}`); ok(Math.abs(liftedOf('PAK', 'IND') - PATH.reduce((n, p) => n + p.lifts, 0)) < 1e-9 && D().opinionOf('IND', 'PAK') > first + 40, `they saw us at ${first.toFixed(0)}, now ${D().opinionOf('IND', 'PAK').toFixed(0)}`);
    ok(!meetingTiles('IND', 'friendship').tiles.some((t) => t.id === 'path'), 'and there is no next step');
    const l = liftedOf('PAK', 'IND'); D().act('sanctions', 'IND'); ok(stageOf('PAK', 'IND') === 3 && liftedOf('PAK', 'IND') === l, 'sanctions throw it two steps back, and take nothing of what was lifted');
    thrownBack('PAK', 'IND', true); ok(stageOf('PAK', 'IND') === 0 && Math.abs(liftedOf('PAK', 'IND') - l / 2) < 1e-9, 'a war, to the start, and half of it stays');
    setPath('PAK', 'IND', { stage: 1, since: H(), lifts: [10, 0, 0, 0, 0], quiet: -1e9 }); ok(/must be kept another 13 turns/.test(pathBlock('PAK', 'IND') ?? ''), pathBlock('PAK', 'IND') ?? 'open');
  });

  run('quarrel: 7. an embargo on us ends every deal of every kind, says which before it is pressed, and lifting it brings none back', () => {
    for (const ours of [false, true]) {
      freshCampaign('PAK'); rich(); useNotificationStore.setState({ log: [] }); const h = H(), P = [...useWorldStore.getState().provinces.values()], home = P.find((p) => p.nationId === 'CHN')!.id;
      if (!D().pairMods('PAK', 'CHN').treaties.includes('TRADE')) D().aiAct('CHN', 'PAK', 'trade_agreement'); useDiplomacyStore.setState((s) => ({ treaties: { ...s.treaties, [pairKey('PAK', 'CHN')]: s.treaties[pairKey('PAK', 'CHN')].filter((t) => !bindsToFight([t])) } }));
      signContract('CHN', { money: 1e6 }, { bag: { OIL: 0.01 } } as never, 20); placeOrder('CHN', 'PAK', Object.keys(DESIGNS).find((d) => armsSellers(d).some((x) => x.seller === 'CHN'))!, 4, 1e6); openLine('CHN', 'PAK', 1, 1e6, 40); gridWork.again();
      useEconomyStore.setState((s) => ({ finance: { ...s.finance, loans: [...s.finance.loans, { ...(s.finance.loans[0] ?? {}), id: 'TL', kind: 'bilateral', lender: 'CHN', outstanding: 1e9, principal: 1e9 } as never] } }));
      setDeals({ lent: [...dealsNow().lent, { id: 'TB', borrower: 'CHN', principal: 1e8, owed: 1e8, rate: 0.03, turns: 40, since: h } as never] });
      useOverseasStore.setState((s) => ({ stakes: [...s.stakes, { id: 'TS', investor: 'PAK', host: 'CHN', amount: 1e9 } as never] })); openBase({ host: 'CHN', kind: 'AIR_BASE' in {} ? 'AIR' as never : 'AIR' as never, tier: 1, province: home, rent: 1e6, until: h + 1e5, land: 0 } as never); if (!useOverseasStore.getState().bases.some((b) => b.owner === 'PAK' && b.host === 'CHN')) setBases((l) => [...l, { ...l[0], id: 'TO', owner: 'PAK', host: 'CHN', province: home, leaveBy: undefined, seed: undefined, until: h + 1e6 } as never]);
      if (!D().pairMods('PAK', 'CHN').treaties.includes('TRANSIT')) D().aiAct('CHN', 'PAK', 'transit');
      const list = atStake('CHN'), kinds = new Set(list.map((x) => x.id.split(':')[0])); ok(['treaty', 'deal', 'power', 'arms', 'loan', 'lent', 'stake', 'base', 'transit'].every((k) => kinds.has(k)), `at stake: ${list.map((x) => x.says).join('; ')}`);
      if (ours) { const r = D().act('embargo', 'CHN'); ok(r.ok, r.ok ? 'ordered' : r.reason ?? ''); } else D().aiAct('CHN', 'PAK', 'embargo', 'test');
      const left0 = atStake('CHN').map((x) => x.id.split(':')[0]); ok(!left0.some((k) => ['treaty', 'deal', 'power', 'arms'].includes(k)), `at once, left: ${left0.join(', ')}`);
      const e = letters(EMBARGO_NOTICE)[0]; ok(!!e && list.every((x) => (e.detail ?? '').includes(x.says)), `one letter names all of it: ${e?.detail}`); if (!ours && e) ok(noticeChoices(e).map((c) => c.id).join() === 'sellers,talk,map', noticeChoices(e).map((c) => c.label).join(', '));
      ok(useOverseasStore.getState().stakes.find((s) => s.id === 'TS')?.frozen === true, 'what we invested is frozen'); ok(stepOf('PAK', 'CHN') === 2, 'and it is a quarrel at Sanctions');
      for (let i = 0; i <= EMBARGO.recall; i++) { on(1); rich(); leasesTurn(H()); for (const _ of statecraftSteps(H(), false)); recallTurn(H()); }
      const late = atStake('CHN').map((x) => x.id.split(':')[0]).filter((k) => k !== 'stake' && k !== 'lent'); ok(late.length === 0 || (late.length === 1 && late[0] === 'base'), `after ${EMBARGO.recall} turns: ${late.join(', ') || 'nothing'}`);
      ok(!dealsNow().lent.some((l) => l.id === 'TB' && !l.stopped), 'what they owed us was paid, or is called in'); const n = deals().length; D().aiAct(ours ? 'PAK' : 'CHN', ours ? 'CHN' : 'PAK', 'lift_embargo', 'test'); ok(deals().length === n && !D().pairMods('PAK', 'CHN').treaties.includes('TRADE'), 'lifting it brings nothing back');
    }
  });
}
