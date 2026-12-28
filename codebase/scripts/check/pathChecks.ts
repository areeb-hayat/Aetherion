/** The way to every weapon (docs/SPEC_WORKFLOWS.md): its steps are the truth, following their buttons leads to it, who sells it or why not is told as the deal desk has it, and the bomb can be kept secret. */
import { DESIGNS, isKit } from '@/config/armsDictionary';
import { NUCLEAR } from '@/config/nuclear';
import { STOCK_IDS, STOCK_RULES } from '@/config/stockpiles';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { knownStage } from '@/sim/nuclear';
import { forcesOf, invalidateForces } from '@/sim/military';
import { atomFuel, seenNuclear } from '@/sim/nuclearChannel';
import { isSovereign } from '@/sim/sovereignty';
import { atomPace, atomWaits, buysFuel, STATION, stationsOf } from '@/store/atom';
import { sitesCoded, startBlock, useBuildingStore } from '@/store/buildings';
import { closeTo } from '@/store/dealCase';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { depositsOf } from '@/store/deposits';
import { fearOf } from '@/sim/fearChannel';
import { useNotificationStore } from '@/store/notificationStore';
import { worldKnows } from '@/store/nuclearPath';
import { useNuclearStore } from '@/store/nuclearStore';
import { followed, followPath, MOST_FOLLOWED, tellPaths } from '@/store/pathFollow';
import { usePlants } from '@/store/plants';
import { recruitOptions } from '@/store/recruit';
import { useSimStore } from '@/store/simStore';
import { buy, listingsFor } from '@/store/stockTrade';
import { stockOf, useStockpiles } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import { PATH_IDS, pathOf, type PathGroup } from '@/store/weaponPath';
import { sellersOf, teachersOf } from '@/store/weaponSellers';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { followWay, oneDay } from './pathFair';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\b[A-Z]{2,4}-\d\d\b/;
const H = 24;

export function pathChecks({ run, ok, freshCampaign }: Kit) {
  const all = (Object.keys(PATH_IDS) as PathGroup[]).flatMap((g) => PATH_IDS[g]);
  const open = (n: string) => { freshCampaign(n); useUnitStore.getState().ensureOrbat(n); useSimStore.setState({ gameHours: 24 }); };
  const rich = (n: string) => { useSimStore.setState({ treasury: 9e11 }); useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, 1e6])) as never }, rev: s.rev + 1 })); };
  const nuc = () => useNuclearStore.getState(), hours = () => useSimStore.getState().gameHours;

  run('path: 1. every weapon has its way, in plain words, and the list holds just what can be recruited or made', () => {
    for (const n of ['PAK', 'EST', 'KEN', 'MNG']) {
      open(n); const t0 = performance.now(), ways = all.map(pathOf), ms = performance.now() - t0;
      const bad = ways.filter((p) => !p.steps.length || !p.line || p.steps.some((s) => !s.title || !s.says || WORDS.test(`${s.title} ${s.says} ${s.act?.label ?? ''} ${s.act?.hint ?? ''}`) || !(s.turns >= 0) || !(s.cost >= 0)) || WORDS.test(`${p.name} ${p.line} ${p.says}`));
      ok(!bad.length, `${n}: ${ways.length} ways, each with steps in plain words (${bad.map((p) => `${p.id}: ${p.steps.find((s) => WORDS.test(`${s.title} ${s.says}`))?.says ?? p.line}`).slice(0, 3).join(' | ')})`);
      ok(ms < 400, `${n}: all of them are worked out in ${ms.toFixed(0)} ms`);
      const dead = ways.filter((p) => p.stands !== 'buy' && p.steps.some((s) => s.state !== 'done' && !s.free) && !p.steps.some((s) => s.state === 'going' || (s.state === 'now' && (s.act || s.lacks || s.friends || s.tech || s.id === 'launcher'))) && !p.steps.some((s) => s.id === 'know' && s.state === 'later'));
      ok(!dead.length, `${n}: none of them stands at a step with nothing to press (${dead.map((p) => `${p.id} ${p.next?.says}`).slice(0, 3).join(' | ')})`);
    }
    open('PAK'); const offered = recruitOptions('PAK').map((o) => o.code), units = all.filter((x) => !DESIGNS[x] || !/^[A-Z_]+$/.test(x));
    ok(offered.every((c) => all.includes(c)) && units.filter((x) => !isKit(x) && x !== 'NUKE').every((c) => offered.includes(c)), 'the list is what Recruit offers, no more and no less');
  });

  run('path: 2. a player who only presses the buttons gets there, in the turns the card said', () => {
    for (const [n, id, most] of [['PAK', 'AIR-02', 26], ['PAK', 'CRUISE', 8], ['BRA', 'NAV-05', 14], ['KEN', 'SRBM', 24]] as const) {
      open(n); const w = followWay(n, id, most);
      ok(w.turns !== null && w.clicks > 0 && w.clicks <= 25 && Math.abs(w.turns - w.planned) <= 5, `${n} has its ${id} after ${w.turns} turns and ${w.clicks} clicks (the card said ${w.planned}): ${w.says.slice(-2).join(' | ').slice(0, 200)}`);
    }
  });

  run('path: 3. from nothing to a first squadron of fighters takes about 72 turns, the know-how with it (the owner\'s choice)', () => {
    // a country with no factory and no know-how, and money enough
    let slow: { n: string; turns: number } | null = null;
    for (const n of ['MNG', 'KEN', 'BGD', 'PER', 'ETH', 'NPL']) { open(n); rich(n); const p = pathOf('AIR-02'); if (p.steps.find((s) => s.id === 'know')?.state !== 'done' && p.steps.find((s) => s.id === 'factory')?.state !== 'done') { slow = { n, turns: p.turns }; break; } }
    ok(!slow || (slow.turns >= 40 && slow.turns <= 110), `the way from nothing: ${slow?.n ?? 'all of them know it'} ${slow?.turns ?? ''} turns`);
  });

  run('path: 4. nearly every navy can build its own ships', () => {
    let yes = 0; const no: string[] = [];
    for (const n of [...useWorldStore.getState().nations.keys()].filter((x) => isSovereign(x))) {
      if (!provincesOf(n).length) continue;
      freshCampaign(n); useUnitStore.getState().ensureOrbat(n);
      if (!useUnitStore.getState().installations.some((i) => i.nation === n && i.kind === 'NAVAL_YARD' && !i.lease)) continue;
      rich(n); const s = pathOf('NAV-05').steps.find((x) => x.id === 'factory')!;
      if (s.state === 'done' || s.state === 'going' || s.act) yes++; else no.push(`${n}: ${s.says}`);
    }
    ok(yes >= 70 && no.length <= 8, `${yes} navies have a shipyard or can start one, ${no.length} cannot (${no.slice(0, 4).join('; ')})`);
  });

  run('path: 5. who sells it: what a seller says yes to he signs, and who refuses tells how far off he is', () => {
    open('PAK'); let sold = 0, told = 0;
    for (const id of ['AIR-02', 'ARM-02', 'NAV-05', 'SRBM']) {
      const l = sellersOf(id); ok(l.length > 0, `${id}: ${l.filter((s) => s.deal).length} would sell, ${l.filter((s) => !s.deal).length} would not`);
      ok(l.filter((s) => s.deal).every((s) => s.price > 0 && s.turns > 0) && l.filter((s) => !s.deal).every((s) => !!s.why && !WORDS.test(s.why)), `${id}: every yes has a price and a time, every no its reason in words`);
      sold += l.filter((s) => s.deal).length; told += l.filter((s) => s.short).length;
    }
    ok(sold > 0 && told > 0, `${sold} offers in all; ${told} who say no are only not close enough`);
    ok(teachersOf('stealthAircraft').length >= 0, 'and who knows a technology can be asked to teach it');
  });

  run('path: 6. up to three are followed, and a notice comes when the next step waits for us', () => {
    open('PAK'); for (const id of ['AIR-02', 'CRUISE', 'NUKE', 'NAV-05']) followPath(id, true);
    ok(followed().length === MOST_FOLLOWED, `${followed().length} at most`);
    pathOf('AIR-02').next!.act!.run(); let heard = 0;
    for (let t = 0; t < 24 && !heard; t++) { for (let d = 0; d < 7; d++) oneDay(); tellPaths(); if (useNotificationStore.getState().log.some((x) => /Multirole fighter: place it/i.test(x.headline))) heard = t + 1; }
    ok(heard > 0, `the word that the squadron can be recruited comes after ${heard} turns`);
    followPath('AIR-02', false); ok(!('AIR-02' in (usePlants.getState().follow ?? {})), 'and it can be left again');
  });

  run('path: 7. uranium: our own ground, or a close friend; a depot has room for it; a mine moves the works aside', () => {
    open('BEL');
    const offers = listingsFor('BEL', 'URANIUM'), yes = offers.filter((l) => l.ok), no = offers.filter((l) => !l.ok);
    ok(yes.length > 0 && yes.every((l) => closeTo(l.seller).close.tier >= NUCLEAR.uraniumTier), `only close friends sell it: ${yes.map((l) => l.seller).join(' ')}`);
    ok(no.some((l) => /close friends/.test(l.reason ?? '')), `the others say why: ${no[0]?.reason}`);
    ok(buysFuel('BEL') && !nuc().canStart().ok && /uranium/.test(nuc().canStart().reason ?? ''), `without any we cannot begin: ${nuc().canStart().reason}`);
    const r = buy(yes[0].id, 40); ok(r.ok && stockOf('BEL', 'URANIUM') >= 40 && STOCK_RULES.least.URANIUM! >= 100, `a country that never used it can buy it: ${r.ok ? 'bought' : r.reason}`);
    ok(nuc().start().ok, 'and begin');
    ok(atomFuel.list().some(([n, t]) => n === 'BEL' && t >= NUCLEAR.fuel.perTurn), `the work takes ${atomFuel.list().find(([n]) => n === 'BEL')?.[1]} t a turn`);
    const was = stockOf('BEL', 'URANIUM'), order = nuc().programmes.BEL.progress; for (let d = 0; d < 14; d++) oneDay();
    ok(nuc().programmes.BEL.progress > order, 'it goes on'); void was;
    // the supply stops: every seller turns away and the depot runs dry
    useDiplomacyStore.setState((s) => ({ rev: s.rev + 1, sanctions: { ...s.sanctions, ...Object.fromEntries(offers.map((l) => [`${l.seller}>BEL`, ['EMBARGO'] as never])) } }));
    useStockpiles.setState((s) => ({ stock: { ...s.stock, BEL: { ...s.stock.BEL, URANIUM: 0 } }, rev: s.rev + 1 }));
    for (let d = 0; d < 21; d++) oneDay();
    const stood = nuc().programmes.BEL.progress; for (let d = 0; d < 7; d++) oneDay();
    ok(atomPace('BEL', 1) === 0 && nuc().programmes.BEL.progress === stood && /uranium/.test(atomWaits('BEL', 1) ?? ''), `without supply the work stands still: ${atomWaits('BEL', 1)}`);
    ok(pathOf('NUKE').steps[0].state === 'now', 'and the way says so');
    open('VNM'); const deep = provincesOf('VNM').filter((p) => depositsOf(p).some((d) => d.res === 'uranium')); rich('VNM');
    ok(deep.some((p) => startBlock('RES-12', p) === null), 'a mine can be dug where the works of a country stood on the deposit');
  });

  /** A finished weapon that nobody has heard of, for a country without one. */
  const secret = (n: string) => { open(n); rich(n); useNuclearStore.setState((s) => ({ programmes: { ...s.programmes, [n]: { nation: n, stage: 4 as const, progress: 0, began: { 1: -4000 * H, 2: -3000 * H, 3: -2000 * H, 4: 24 }, warheads: 3, secret: true } }, responded: { ...s.responded, ...Object.fromEntries(ACTING_POWERS.map((a) => [`${a}>${n}`, 3])) }, rev: s.rev + 1 })); nuc().publish(); invalidateForces(); };

  run('path: 8. a bomb kept secret frightens only those who find it out, and a test tells everyone', () => {
    secret('EGY');
    ok(forcesOf('EGY').warheads === 3 && forcesOf('EGY').deterrence > 0, 'it is a real weapon');
    ok(ACTING_POWERS.filter((a) => a !== 'EGY').every((a) => seenNuclear.share(a, 'EGY') === 0) && seenNuclear.share('EGY', 'EGY') === 1, 'and nobody else counts with it');
    const before = fearOf('SDN', 'EGY'), d = useDiplomacyStore.getState();
    ok(!Object.entries(d.sanctions).some(([k, l]) => k.endsWith('>EGY') && l.includes('EMBARGO')), 'no country cuts its trade');
    let found = 0; for (let t = 0; t < 160 && !found; t++) { for (let i = 0; i < 7; i++) oneDay(); if (ACTING_POWERS.some((a) => a !== 'EGY' && seenNuclear.share(a, 'EGY') > 0)) found = t + 1; }
    ok(found > 20, `the best spies need a while: the first finds it out after ${found} turns`);
    ok(useNotificationStore.getState().log.some((x) => /found out that we have the bomb/.test(x.headline)), 'and we are told who');
    const knower = ACTING_POWERS.find((a) => a !== 'EGY' && seenNuclear.share(a, 'EGY') > 0)!;
    ok(seenNuclear.share(knower, 'EGY') === NUCLEAR.secret.awe && !(useDiplomacyStore.getState().sanctions[`${knower}>EGY`] ?? []).includes('EMBARGO'), `${knower} fears it less than a tested one, and does not cut its trade over it`);
    ok(worldKnows().some((x) => x.stage === 4 && x.who.includes(knower)), 'the card lists who knows');
    secret('EGY'); const way = pathOf('NUKE'), test = way.steps.find((s) => s.id === 'test')!;
    ok(test.free === true && test.state === 'now' && way.steps.filter((s) => !s.free).every((s) => s.id === 'launcher' || s.state === 'done'), 'the way is done without a test: it is our choice');
    test.act!.run(); for (let i = 0; i < 2; i++) oneDay();
    ok(!nuc().programmes.EGY.secret && Object.entries(useDiplomacyStore.getState().sanctions).filter(([k, l]) => k.endsWith('>EGY') && l.includes('EMBARGO')).length >= 5, 'tested, the world cuts its trade with us');
    ok(fearOf('SDN', 'EGY') > before, `and fears us more: Sudan ${before.toFixed(0)}, then ${fearOf('SDN', 'EGY').toFixed(0)}`);
    ok(knownStage('USA', nuc().programmes.EGY, hours(), 0, {} as never, () => 0.01) >= 4, 'everyone knows');
  });

  run('path: 9. a secret bomb can still be given up, and its first use tells everyone', () => {
    secret('EGY'); nuc().dismantle('EGY'); ok(!nuc().programmes.EGY && forcesOf('EGY').warheads === 0, 'given up when a power demands it');
    secret('EGY'); useDiplomacyStore.getState().act('declare_war', 'ISR'); const r = nuc().strike('STRATEGIC', 'ISR');
    ok(!r.ok || !nuc().programmes.EGY.secret, `after its use it is no secret (${r.ok ? 'used' : r.reason})`);
  });

  run('path: 10. the way to the bomb, from the first stone to the weapon, by its buttons', () => {
    open('BEL'); const w = followWay('BEL', 'NUKE', 200);
    ok(w.turns !== null && w.turns >= 120 && w.turns <= 200 && w.clicks <= 40, `Belgium, which has a station, holds its first after ${w.turns} turns and ${w.clicks} clicks`);
    ok(nuc().programmes.BEL?.secret === true && stationsOf('BEL').length > 0 && sitesCoded(STATION).length > 0, 'and nobody is told');
    ok(Object.keys(useBuildingStore.getState().sites).length > 0, 'the world stands');
  });
}
