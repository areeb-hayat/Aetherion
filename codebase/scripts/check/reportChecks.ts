/** Reports (slice S10; war spec 9, ship report decision 8): whose news it is, one card for each kind in a turn, the turn account, battle reports. Registered from run.ts. */
import { mainZone } from '@/store/zonePlace';
import { MONEY, NOTICES, REPORT } from '@/config/notices';
import { TIMELINE } from '@/config/timeline';
import { spendTreasury } from '@/engine/engineSingleton';
import { captureCampaign } from '@/lib/saveSlots';
import { flushDeferred } from '@/lib/deferredStorage';
import { battleReport, causes, type Tale } from '@/sim/battleReport';
import { neighbours } from '@/sim/graph';
import { portCell } from '@/sim/naval';
import { useBlockades } from '@/store/blockades';
import { navalWarDay } from '@/store/navalWar';
import { domainOfType, type Unit } from '@/sim/units';
import { resetAccount, useAccount } from '@/store/accountState';
import { newWar as freshWar } from '@/sim/war';
import { pairKey } from '@/sim/diplomacy';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { useLandBattles } from '@/store/landBattles';
import { landWarDay } from '@/store/landWar';
import { isOurs, kindOf } from '@/store/noticeRules';
import { setPlaying, useNotificationStore, WORLD_DESK } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { tellOffer } from '@/store/dealDesk';
import { useStockpiles } from '@/store/stockpiles';
import { useTimeline, type BattleRecord } from '@/store/timeline';
import { closeTurn, moneyLines, snapshot, together } from '@/store/turnAccount';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import type { GameEvent } from '@/types';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\bdays?\b|\bkm\b/;

export function reportChecks({ run, ok, freshCampaign, play }: Kit) {
  const N = () => useNotificationStore.getState(), hours = () => useSimStore.getState().gameHours;
  let seq = 0;
  const ev = (headline: string, x: Partial<GameEvent> = {}): GameEvent => ({ id: `t${seq++}`, gameDate: '1 Jan 2026', category: 'MILITARY', severity: 'HIGH', headline, ...x });
  const clear = () => { setPlaying(false); useNotificationStore.setState({ toasts: [], log: [] }); };
  const card = (kind: string) => N().toasts.find((t) => t.kind === kind);

  run('reports: 1. only what concerns our own country is shown; the rest is in the log', () => {
    freshCampaign('NGA'); clear();
    const foreign = [...useWorldStore.getState().provinces.values()].find((p) => p.nationId === 'IRN' && !p.isSea)!, own = [...useWorldStore.getState().provinces.values()].find((p) => p.nationId === 'NGA' && !p.isSea)!;
    const theirs = [ev('Ethiopia declares war on Eritrea', { detail: 'The world watches.' }), ev('Coup in Niger', { category: 'GLOBAL' }), ev('A region entrenches its autonomy', { category: 'DOMESTIC', pid: foreign.id }), ev('World chips output down 20%', { about: [] }), ev('Iran moves against Iraq', { detail: WORLD_DESK }), ev('United States of America: Head of state has died', { category: 'GLOBAL' })];
    const ours = [ev('Niger denounces us', { category: 'DIPLOMATIC' }), ev('Coup in Nigeria', { category: 'GLOBAL' }), ev('Insurgency erupts', { category: 'DOMESTIC', pid: own.id }), ev('Locked out of bond markets', { category: 'ECONOMIC' }), ev('A vote', { about: ['NGA'] }), ev('Benin asks to buy oil', { detail: 'Our depot has enough.' })];
    for (const e of [...theirs, ...ours]) N().push(e);
    ok(theirs.every((e) => !isOurs(e)) && ours.every(isOurs), `whose news it is: ${[...theirs.filter(isOurs), ...ours.filter((e) => !isOurs(e))].map((e) => e.headline).join('; ') || 'all twelve read right'}`);
    const up = new Set(N().toasts.flatMap((t) => t.items.map((x) => x.id)));
    ok(theirs.every((e) => !up.has(e.id)) && ours.every((e) => up.has(e.id)), 'theirs have no card, ours have');
    ok([...theirs, ...ours].every((e) => N().log.some((x) => x.id === e.id)), 'and the log has every one');
  });

  run('reports: 2. ten works finished in a turn are one card with ten lines; a line can be taken off; a new turn begins a new card', () => {
    freshCampaign('IND'); clear(); N().age(); setPlaying(true);
    for (let i = 0; i < 10; i++) N().push(ev(`Market ready in Place ${i}`, { category: 'ECONOMIC', severity: 'INFO', kind: 'works' }));
    ok(N().toasts.length === 1 && card('works')!.items.length === 10 && card('works')!.headline === '10 works finished', `one card: "${card('works')?.headline}"`);
    N().dismiss(card('works')!.items[3].id);
    ok(card('works')!.items.length === 9 && card('works')!.headline === '9 works finished', 'one line read and put away leaves nine');
    N().age(); N().push(ev('Factory ready in Elsewhere', { category: 'ECONOMIC', severity: 'INFO', kind: 'works' }));
    ok(card('works')!.items.length === 1 && card('works')!.headline === 'Factory ready in Elsewhere', 'the next turn has its own card, and one report is just itself');
    N().dismiss(card('works')!.id);
    ok(!N().toasts.length, 'Dismiss takes the card away');
    ok(together(['Market ready in A', 'Market ready in B', 'Farm completed — C', 'Something else']).join('|') === 'Market, 2 of them: A, B|Farm in C|Something else', 'the account names the places in one line');
    clear();
  });

  run('reports: 3. while a turn runs, small things go to the account; what we do ourselves is answered at once', () => {
    clear(); setPlaying(true);
    N().push(ev('We hear something small', { severity: 'INFO' })); ok(!N().toasts.length && N().log.length === 1, 'a small thing in a running turn has no card');
    N().push(ev('We lose a city', { severity: 'CRITICAL' })); ok(card('war')?.severity === 'CRITICAL', 'a grave one has');
    N().push(ev('We lose a village', { severity: 'MEDIUM' })); ok(card('war')!.items.length === 2 && card('war')!.severity === 'CRITICAL', 'and the card keeps the gravest tone');
    clear(); N().push(ev('We signed it', { severity: 'INFO' })); ok(N().toasts.length === 1, 'between turns even a small answer is shown');
    N().push(ev('Kept quiet by us', { severity: 'INFO', quiet: true })); ok(N().toasts.length === 1, 'unless the order itself asked for quiet');
    clear();
  });

  run('reports: 4. questions stand alone, on top, until they are answered or lapse; offers and battles gather', () => {
    clear();
    const q = [ev('A asks us', { id: 'offer:1', category: 'DIPLOMATIC' }), ev('B asks us', { id: 'offer:2', category: 'DIPLOMATIC' }), ev('Minister: we must choose', { id: 'decide:D1', category: 'DOMESTIC' })];
    q.forEach((e) => N().push(e)); N().push(ev('C offers us a deal', { id: 'trade:1', category: 'ECONOMIC' })); N().push(ev('Victory for us', { id: 'battle:T1' }));
    ok(q.every((e) => N().toasts.some((t) => t.id === e.id && t.items.length === 1)), 'each question has its own card');
    ok(NOTICES.answer.order < Math.min(...Object.entries(NOTICES).filter(([k]) => k !== 'answer').map(([, d]) => d.order)), 'and questions sort first');
    N().age(); N().push(ev('D offers us a deal', { id: 'trade:2', category: 'ECONOMIC' })); N().push(ev('Defeat for us', { id: 'battle:T2' }));
    ok(card('offers')!.items.length === 2 && card('battle')!.items.length === 2, 'last turn\'s offers and unread battle reports stay on their cards');
    for (let i = 0; i < 6; i++) N().age();
    ok(q.every((e) => N().toasts.some((t) => t.id === e.id)) && card('offers')!.items.length === 2 && !card('battle'), 'six turns later the questions still wait and the reports have gone');
    N().settle(new Set(['offer:2', 'trade:2']));
    ok(!N().toasts.some((t) => t.id === 'offer:1' || t.id === 'decide:D1') && N().toasts.some((t) => t.id === 'offer:2') && card('offers')!.items.length === 1, 'an answer given anywhere takes its question off the screen');
    // the desk's own words name only the other country: still a card, because it is put to us
    freshCampaign('IND'); clear(); setPlaying(true); tellOffer({ id: 'O9', partner: 'BRA', says: '', turns: 1, expiresIn: 3, deal: { give: [], get: [] } } as never); setPlaying(false);
    ok(card('offers')?.items[0].headline === 'Brazil offers a deal', `an offer that names only its maker has its card: ${card('offers')?.items[0].headline}`);
    clear();
  });

  run('reports: 5. the turn account: the money lines add up to the dollar, by cause, and the last turns are kept', () => {
    freshCampaign('IND'); clear(); resetAccount(); useSimStore.setState({ treasury: 5e11 });
    spendTreasury(3e9, 'build'); // before the first turn ends: it belongs to it
    const before = snapshot(), start = 5e11;
    spendTreasury(-2e9, 'goods'); spendTreasury(1e9, 'goods'); spendTreasury(7e8, 'drills');
    useSimStore.setState({ gameHours: hours() + 168, treasury: useSimStore.getState().treasury - 123456789 });
    const m = moneyLines(before), of = (l: string) => m.lines.find((x) => x.label === l)?.amount;
    ok(m.opened === start && Math.abs(m.lines.reduce((n, l) => n + l.amount, 0) - (m.now - start)) < 1, `the lines add up to what the treasury did: ${m.lines.map((l) => `${l.label} ${Math.round(l.amount / 1e6)}m`).join(', ')}`);
    ok(of(MONEY.build) === -3e9 && of(MONEY.goods) === 1e9 && of(MONEY.drills) === -7e8, 'each lump under its own cause, in and out of one cause put together');
    clear(); closeTurn(before, 7);
    const t = card('account')!;
    ok(/^Turn 7: the treasury fell by \$/.test(t.headline) && t.headline.split(' ').length <= 12 && N().toasts.length === 1, `one card: "${t.headline}"`);
    ok(useAccount.getState().records.length === 1 && Object.keys(useAccount.getState().lumps).length === 0 && useAccount.getState().opened === m.now, 'the account is kept and the next begins where this one ended');
    const b2 = snapshot(); closeTurn(b2, 8);
    ok(N().toasts.length === 1 && /did not move/.test(N().toasts[0].headline), 'a new account takes the place of the old one on screen');
    flushDeferred(); ok(/aetherion-account/.test(JSON.stringify(captureCampaign(localStorage))), 'it is in the save');
    freshCampaign('CHL'); ok(!useAccount.getState().records.length && useAccount.getState().opened === null, 'and a new campaign starts a new book');
  });

  run('reports: 6. the account says what ran short, what waits for us, what to look out for and what was finished', () => {
    freshCampaign('IND'); clear();
    useStockpiles.setState((s) => ({ stock: { ...s.stock, IND: { ...s.stock.IND, OIL: 0 } }, unmet: { ...s.unmet, IND: { OIL: 0.6 } }, rev: s.rev + 1 }));
    useDialogueStore.setState({ pending: [{ id: 'P1', kind: 'TREATY', from: 'BTN', to: 'IND', treaty: 'TRADE', at: hours(), expires: hours() + 14 * 24, headline: 'Bhutan proposes a trade agreement', detail: 'x', consequence: 'y' } as never] });
    const before = snapshot();
    for (const p of ['Agar', 'Pune']) N().push(ev(`Market ready in ${p}`, { category: 'ECONOMIC', severity: 'INFO', kind: 'works' }));
    N().push(ev('Ethiopia declares war on Eritrea', { detail: 'The world watches.' }));
    useSimStore.setState({ gameHours: hours() + 24 });
    closeTurn(before, 3);
    const s = Object.fromEntries((card('account')!.report ?? []).map((x) => [x.title, x.lines.join(' ')]));
    ok(/Oil is still short: 40% .* buy it/.test(s.Stocks ?? ''), `stocks, with what to do: ${s.Stocks}`);
    ok(/Bhutan proposes a trade agreement: 2 turns to answer/.test(s['Waiting for our answer'] ?? ''), `waiting: ${s['Waiting for our answer']}`);
    ok(/Market, 2 of them: Agar, Pune/.test(s.Finished ?? ''), `finished: ${s.Finished}`);
    ok(!/Ethiopia/.test(JSON.stringify(s)), 'and nothing about other people\'s wars');
    useDialogueStore.setState({ pending: [] }); clear();
  });

  /* -- battles ---------------------------------------------------------------------------------------------------------- */
  const stage = (us: 'DEU' | 'FRA', na = 3, nd = 3) => {
    freshCampaign(us); useUnitStore.getState().ensureOrbat(us === 'DEU' ? 'FRA' : 'DEU'); clear();
    const U = useUnitStore.getState();
    const P = [...useWorldStore.getState().provinces.values()].find((p) => p.nationId === 'DEU' && !p.isSea && ['DEU', 'FRA'].every((c) => neighbours(p.id).some((n) => controllerOf(n) === c && !useWorldStore.getState().provinces.get(n)?.isSea)))!.id; // on the border: the attacker has a way in, and supply
    const land = (n: string, k: number) => U.units.filter((u) => u.nation === n && domainOfType(u.type) === 'land' && ['INFANTRY', 'MECHANISED', 'ARMOURED'].includes(u.type)).slice(0, k).map((u) => u.id);
    const a = land('FRA', na), d = land('DEU', nd);
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.location !== P || a.includes(u.id) || d.includes(u.id)).map((u) => (a.includes(u.id) || d.includes(u.id) ? { ...u, location: P, zone: d.includes(u.id) ? mainZone(P) : undefined, aim: a.includes(u.id) ? mainZone(P) : undefined, order: undefined, strength: 1, shaken: undefined, posture: undefined } : u)) }));
    useDiplomacyStore.setState((x) => ({ wars: { ...x.wars, [pairKey('FRA', 'DEU')]: freshWar('FRA', 'DEU', hours()) } }));
    return { P, a, d };
  };
  const day = () => { const h = hours() + 24; useSimStore.setState({ gameHours: h }); landWarDay(h); };
  const report = () => N().log.find((e) => e.id.startsWith('battle:'));
  const fight = (us: 'DEU' | 'FRA', na = 3, nd = 3, each?: () => void) => { const s = stage(us, na, nd); for (let i = 0; i < 60 && !report(); i++) { day(); each?.(); } return { ...s, r: report() }; };
  const part = (e: GameEvent | undefined, t: string) => (e?.report ?? []).find((x) => x.title === t)?.lines.join(' ') ?? '';

  run('reports: 7. a battle of ours is reported in four parts: before, the story, losses and gains, and why', () => {
    const { r, P } = fight('DEU');
    ok(!!r && kindOf(r) === 'battle' && r.pid === P && /^(Victory|Defeat) at /.test(r.headline), `the report: ${r?.headline}`);
    ok(r?.report?.map((x) => x.title).join('|') === 'Before|What happened|Losses and gains|Why' && r.report.every((x) => x.lines.length > 0), 'four parts, none empty');
    ok(/We defended with .*brigade.* France had .*brigade/.test(part(r, 'Before')) && /The odds were/.test(part(r, 'Before')) && /ground/.test(part(r, 'Before')) && /suppl/.test(part(r, 'Before')) && /sky/.test(part(r, 'Before')), `forces, odds, ground, supply and sky: ${part(r, 'Before')}`);
    ok(/At first/.test(part(r, 'What happened')) && /It took (one turn|\d+ turns)\. (We|France) won/.test(part(r, 'What happened')), `the story: ${part(r, 'What happened')}`);
    ok(/Ours: .*By unit: /.test(part(r, 'Losses and gains')) && /Theirs: /.test(part(r, 'Losses and gains')) && /Civilians killed/.test(part(r, 'Losses and gains')), `the losses: ${part(r, 'Losses and gains')}`);
    console.log(`REPORT ${r?.headline}\n        ${(r?.report ?? []).map((x) => `${x.title}: ${x.lines.join(' ')}`).join('\n        ')}`);
  });

  run('reports: 8. the losses told are the strength the units really lost, and the chronicle says the same', () => {
    const s = stage('DEU'); const at: Record<string, number> = {};
    const live = () => useUnitStore.getState().units;
    for (const id of [...s.a, ...s.d]) at[id] = 1;
    let gone: string[] = [];
    for (let i = 0; i < 60 && !report(); i++) { day(); gone = [...s.a, ...s.d].filter((id) => !live().some((u) => u.id === id)); if (!report()) for (const id of [...s.a, ...s.d]) at[id] = live().find((u) => u.id === id)?.strength ?? 0; else for (const id of [...s.a, ...s.d]) at[id] = live().find((u) => u.id === id)?.strength ?? 0; }
    const rec = useTimeline.getState().entries.find((e) => `battle:${e.id}` === report()!.id)!.record as BattleRecord;
    const lost = (ids: string[]) => ids.reduce((n, id) => n + 1 - at[id], 0) * TIMELINE.menPerBrigade;
    ok(Math.abs(lost(s.a) - rec.casualties.attackerMilitary) <= 0.02 * lost(s.a) + 5 && Math.abs(lost(s.d) - rec.casualties.defenderMilitary) <= 0.02 * lost(s.d) + 5, `France lost ${Math.round(lost(s.a))} and the record says ${rec.casualties.attackerMilitary}; Germany ${Math.round(lost(s.d))} and ${rec.casualties.defenderMilitary}${gone.length ? `; ${gone.length} gone altogether` : ''}`);
    ok(!!rec.report && JSON.stringify(rec.report) === JSON.stringify(report()!.report), 'the chronicle keeps the whole report');
  });

  run('reports: 9. the causes named are the ones that were at work, from our side of the field', () => {
    const { r } = fight('FRA', 4, 1);
    ok(/^Victory/.test(r?.headline ?? '') && /we had the stronger force/i.test(part(r, 'Why')), `four against one in a great town, ${r?.headline}: ${part(r, 'Why')}`);
    const { r: r2 } = fight('DEU', 4, 1);
    ok(/^Defeat/.test(r2?.headline ?? '') && /they had the stronger force/i.test(part(r2, 'Why')), `the same fight from the other side: ${part(r2, 'Why')}`);
    const t = (why: Tale['why']): Tale => ({ before: { odds: 1, ground: 'open', fort: 0, supply: { a: 1, d: 0.4 }, sky: 'a', shield: { a: false, d: true }, rain: false }, days: 1, spent: 1, why, story: [], units: {}, prisoners: { a: 0, d: 0 } });
    ok(causes(t({ supply: Math.log(1.5), air: Math.log(1.2), numbers: -Math.log(1.3), luck: Math.log(1.01) }), 'a', true).map((c) => c.cause).join() === 'supply,air,numbers', 'heaviest first, then the strongest thing against, and nothing too light to matter');
    ok(causes(t({ upset: Math.log(1.5) }), 'a', true).some((c) => /Against the odds/.test(c.says)), 'an upset is explained');
  });

  run('reports: 10. the same fight gives the same report; one cut by a save goes on as it was; other people\'s fights leave no tale', () => {
    const one = JSON.stringify(fight('DEU').r?.report), two = JSON.stringify(fight('DEU').r?.report);
    ok(one === two && one.length > 200, 'twice the same');
    stage('DEU'); day();
    const saved = JSON.parse(JSON.stringify(useLandBattles.getState().list)) as { tale?: Tale }[];
    ok(saved.some((b) => b.tale && b.tale.days === 1 && Object.keys(b.tale.units).length === 6), 'the tale so far is in the saved battle');
    freshCampaign('CHL'); for (const n of ['FRA', 'DEU']) useUnitStore.getState().ensureOrbat(n);
    const s = stageOthers(); let fought = 0, tales = 0;
    for (let i = 0; i < 20; i++) { day(); const l = useLandBattles.getState().list; fought += l.length; tales += l.filter((b) => b.tale).length; }
    ok(s && fought > 0 && !tales && !report(), `and a fight without us keeps none, to its end (${fought} days of battle seen)`);
  });
  function stageOthers(): boolean {
    const U = useUnitStore.getState(), P = [...useWorldStore.getState().provinces.values()].find((p) => p.nationId === 'DEU' && !p.isSea)!.id;
    const pick = (n: string): Unit[] => U.units.filter((u) => u.nation === n && u.type === 'INFANTRY').slice(0, 2), ids = [...pick('FRA'), ...pick('DEU')].map((u) => u.id);
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (ids.includes(u.id) ? { ...u, location: P, order: undefined, strength: 1, posture: undefined } : u)) }));
    useDiplomacyStore.setState((x) => ({ wars: { ...x.wars, [pairKey('FRA', 'DEU')]: freshWar('FRA', 'DEU', hours()) } }));
    return ids.length === 4;
  }

  const atSea = (na: number, nb: number) => {
    freshCampaign('IND'); useUnitStore.getState().ensureOrbat('PAK'); clear();
    useDiplomacyStore.setState((x) => ({ wars: { [pairKey('IND', 'PAK')]: freshWar('IND', 'PAK', hours()) }, rev: x.rev + 1 }));
    const cell = portCell([...useWorldStore.getState().provinces.values()].find((p) => p.nationId === 'PAK' && /karachi/i.test(p.name))!.id)!;
    const made = ([['IND', 'DESTROYER', na], ['PAK', 'FRIGATE', nb]] as const).flatMap(([nation, type, n]) => Array.from({ length: n }, (_, i) => ({ ...useUnitStore.getState().units.find((u) => u.nation === nation)!, id: `${nation}:${type}:sea${i}`, nation, type, model: undefined, zone: undefined, location: cell, strength: 1, order: undefined, carrier: undefined, name: undefined }) as unknown as Unit));
    useUnitStore.setState((s) => ({ units: [...s.units.filter((u) => domainOfType(u.type) !== 'naval'), ...made], rev: s.rev + 1 }));
    return cell;
  };
  const seaDay = () => { const h = hours() + 24; useSimStore.setState({ gameHours: h }); navalWarDay(h); };
  run('reports: 13. a battle at sea of ours is one report too, when it is over', () => {
    const go = () => { const cell = atSea(6, 2); for (let i = 0; i < 90 && !report(); i++) seaDay(); return { cell, r: report() }; };
    const { cell, r } = go();
    ok(!!r && kindOf(r) === 'battle' && r.pid === cell && /^Victory at /.test(r.headline), `six destroyers against two frigates: ${r?.headline}`);
    ok(r?.report?.map((x) => x.title).join('|') === 'Before|What happened|Losses and gains|Why' && r.report.every((x) => x.lines.length > 0), 'the same four parts');
    ok(/We had 6 destroyers\. Pakistan had 2 frigates/.test(part(r, 'Before')) && /we had the stronger force/i.test(part(r, 'Why')) && /By ship/.test(part(r, 'Losses and gains')) && !/soldiers|brigade/i.test(JSON.stringify(r?.report)), 'ships, not soldiers');
    ok(!WORDS.test(JSON.stringify(r?.report?.flatMap((x) => x.lines))), 'plain words');
    ok(Object.keys(useBlockades.getState().tales).length === 0 && useTimeline.getState().entries.some((e) => `battle:${e.id}` === r?.id && !/soldiers/.test(e.detail)), 'told once, put away, and in the chronicle');
    ok(JSON.stringify(go().r?.report) === JSON.stringify(r?.report), 'the same battle twice, the same report');
    atSea(3, 3); seaDay(); flushDeferred();
    ok(Object.keys(useBlockades.getState().tales).length === 1 && /"tales":\{"\d/.test(JSON.stringify(captureCampaign(localStorage)).replace(/\\/g, '')), 'a battle still going on is in the save');
    console.log(`REPORT ${r?.headline}\n        ${(r?.report ?? []).map((x) => `${x.title}: ${x.lines.join(' ')}`).join('\n        ')}`);
  });

  run('reports: 11. plain words in every report, whatever happened', () => {
    const keys = ['ambush', 'landing', 'drop', 'storm', 'rain', 'clear', 'sky', 'reserves', 'stalemate', 'upset', 'tide', 'breaks', 'yields', 'caught', 'surrenders', 'breakout', 'city', 'sighted', 'port', 'sunk'] as const;
    const why = Object.fromEntries(['numbers', 'supply', 'skill', 'arms', 'air', 'flank', 'reserves', 'surprise', 'landing', 'ground', 'works', 'mines', 'streets', 'luck', 'upset'].map((k, i) => [k, i % 2 ? 1 : -1]));
    const t: Tale = { before: { odds: 3, ground: 'mountain', fort: 2, supply: { a: 0.6, d: 0.2 }, sky: 'd', shield: { a: true, d: true }, rain: true }, days: 1, spent: 1, why, prisoners: { a: 200, d: 30 }, units: { x: { name: '1st Armoured Brigade', type: 'ARMOURED', nation: 'FRA', side: 'a', lost: 0.4, worth: 1 }, y: { name: '2nd Infantry Brigade', type: 'INFANTRY', nation: 'DEU', side: 'd', lost: 1, gone: true, worth: 1 } }, story: keys.flatMap((k, i) => (['a', 'd'] as const).map((side) => ({ at: i * 24, k, side, name: '1st Armoured Brigade', to: 'Metz' }))) };
    const all = (['a', 'd'] as const).flatMap((us) => [true, false].flatMap((won) => battleReport(t, { us, won, place: 'Metz', them: 'France', since: 0, days: 12, men: 3000, civilians: 500, leaders: { a: 'A. Name', d: undefined }, after: 'We still hold Metz.', works: ['Market'] })));
    const text = all.flatMap((s) => [s.title, ...s.lines]).join(' ') + Object.values(MONEY).join(' ') + Object.values(NOTICES).map((k) => k.many).join(' ');
    const bad = text.match(WORDS);
    ok(!bad && text.length > 2000, bad ? `"${text.slice(Math.max(0, bad.index! - 40), bad.index! + 40)}"` : `${text.length} letters of report read clean`);
    ok(!/It took (one turn|2 turns)\./.test(text) && /It took 3 turns\./.test(text), 'the length told is never shorter than the story');
    ok(/36 tanks/.test(text) && /all it had/.test(text), 'equipment lost and units gone are named');
  });

  run('reports: 14. no report says one thing and then its opposite, over a thousand made-up battles', () => {
    let s = 7; const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647), any = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
    const kinds = ['numbers', 'supply', 'skill', 'arms', 'air', 'flank', 'reserves', 'surprise', 'landing', 'ground', 'works', 'mines', 'streets', 'luck'], bad: string[] = [];
    const clash: [RegExp, RegExp][] = [
      [/The odds were [\d.]+ to 1 for us/, /\b[Tt]hey had the stronger force\./], [/The odds were [\d.]+ to 1 against us/, /\b[Ww]e had the stronger force\./],
      [/Nobody held the sky|They held the sky/, /\b[Oo]ur aircraft held the sky/], [/Nobody held the sky|We held the sky/, /\b[Tt]heir aircraft held the sky/],
      [/Both sides were \w/, /better supplied/], [/We were nearly out of supplies; they were (well|short)/, /[Ww]e were better supplied/], [/They were better supplied/, /[Ww]e were better supplied/],
      [/We won at/, /won at .*[^W][^e] won at/], [/We were (.*?); they were \1\./, /./],
    ];
    for (let i = 0; i < 1000; i++) {
      const t = { before: { odds: 0.2 + rnd() * 4, ground: any(['open', 'mountain', 'city']), fort: any([0, 2]), supply: { a: rnd(), d: rnd() }, sky: any(['a', 'd', null] as const), shield: { a: rnd() < 0.5, d: rnd() < 0.5 }, rain: rnd() < 0.5 }, days: 5, spent: 1,
        why: Object.fromEntries(kinds.filter(() => rnd() < 0.5).map((k) => [k, rnd() * 2 - 1])), prisoners: { a: 0, d: 0 }, story: [], units: { x: { name: '1st Armoured Brigade', type: 'ARMOURED', nation: 'FRA', side: 'a', lost: rnd(), worth: 1 }, y: { name: '2nd Infantry Brigade', type: 'INFANTRY', nation: 'DEU', side: 'd', lost: rnd(), worth: 1 } } } as unknown as Tale;
      const r = battleReport(t, { us: any(['a', 'd'] as const), won: rnd() < 0.5, place: 'Metz', them: 'France', since: 0, days: 5, men: 3000, civilians: 0, leaders: { a: undefined, d: undefined }, after: 'We hold Metz.', works: [] }), text = r.flatMap((x) => x.lines).join(' ');
      for (const [a, b] of clash) if (a.test(text) && b.test(text)) bad.push(`${a.exec(text)![0]} / ${b.exec(text)![0]}`);
    }
    ok(!bad.length, bad.length ? `${bad.length} clash: ${[...new Set(bad)].slice(0, 4).join('; ')}` : 'a thousand reports, none against itself');
  });

  run('reports: 12. measured: two quiet years as India, a card or two a turn, and nothing foreign among them', () => {
    freshCampaign('IND'); clear();
    let turns = 0, cards = 0, most = 0, wrong = 0, before = snapshot(); const foreign: string[] = [];
    const nations = [...useWorldStore.getState().nations].filter(([id]) => id !== 'IND').map(([, n]) => n.name);
    setPlaying(true);
    play(2, (d) => {
      if (d % 7) return;
      setPlaying(false); closeTurn(before, ++turns);
      const up = N().toasts; cards += up.length; most = Math.max(most, up.length);
      for (const t of up) for (const e of t.items) if (!isOurs(e)) { wrong++; foreign.push(e.headline); }
      N().age(); N().settle(new Set()); before = snapshot(); setPlaying(true);
    });
    setPlaying(false);
    ok(wrong === 0, `no foreign news on a card (${foreign.slice(0, 3).join('; ')})`);
    ok(cards / turns <= 4 && most <= 9, `${(cards / turns).toFixed(1)} cards a turn on average, ${most} at most, over ${turns} turns`);
    ok(useAccount.getState().records.every((r) => Math.abs(r.money.reduce((n, l) => n + l.amount, 0) - (r.after - r.before)) < 5), 'and every turn\'s money adds up');
    ok(useAccount.getState().records.length <= 26 && REPORT.keep > 0, 'the books stay short');
    const words = useAccount.getState().records.flatMap((r) => r.sections.flatMap((s) => [s.title, ...s.lines])).join(' ').match(/[A-Z]{2,}_[A-Z]+|undefined|NaN|Infinity|\[object/);
    ok(!words, `the accounts read clean${words ? `: ${words[0]}` : ''}`);
    console.log(`REPORT account of turn ${useAccount.getState().records[0].turn}\n        ${useAccount.getState().records[0].sections.map((x) => `${x.title}: ${x.lines.join(' | ')}`).join('\n        ')}`);
    clear();
  });
}
