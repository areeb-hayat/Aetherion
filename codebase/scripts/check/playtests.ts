/**
 * Scripted playtests: eleven scenes from the war spec, played with whole game days (the same tick the game runs, the rest of the world included) and the orders a player gives.
 * The seeds are the campaign's own, so each scene goes the same way every time. PLAY_LOGS=1 writes what happened, turn by turn, to docs/trace/plays/.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { RADIUS_KM, SHIELD } from '@/config/air';
import { AIRCRAFT } from '@/config/armsDictionary';
import { LOAN } from '@/config/dealsDictionary';
import { MINISTER } from '@/config/govern';
import { TECHS } from '@/config/research';
import { STRAITS } from '@/config/straits';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { aiTick } from '@/sim/aiScheduler';
import { blockadeCut } from '@/sim/damageChannel';
import type { Deal, DealItem } from '@/sim/deals';
import { dirKey, pairKey } from '@/sim/diplomacy';
import { answerProposal } from '@/sim/dialogueEngine';
import { neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { portCell } from '@/sim/naval';
import { hasNoGovernment, isSovereign } from '@/sim/sovereignty';
import { capitalProvinceOf } from '@/sim/territory';
import { domainOfType, type Unit } from '@/sim/units';
import { zoneProvince } from '@/sim/zones';
import { getNationStat } from '@/features/menu/nationStats';
import { advice } from '@/store/advisor';
import { forecastStrike } from '@/store/airWar';
import { askOrder, confirmNow, follow } from '@/store/askOrder';
import { blockadeOrder, blockadesNow, EVERYONE, straitsNow, tradeCut } from '@/store/blockades';
import { breakLoan } from '@/store/loans';
import { moveTrust } from '@/store/bonds';
import { build, buildOptions, publish, useBuildingStore } from '@/store/buildings';
import * as K from '@/store/dealDesk';
import { dealsNow } from '@/store/dealState';
import { useDialogueStore } from '@/store/dialogueStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { battleAt, battleClusters, battlePids, valueOf } from '@/store/landWar';
import * as L from '@/store/leases';
import { useNotificationStore } from '@/store/notificationStore';
import { useOverseasStore } from '@/store/overseas';
import { handOf, propose } from '@/store/peaceTable';
import { knows, startResearch, techTree } from '@/store/research';
import * as R from '@/store/regions';
import { trustOf } from '@/store/reputation';
import { shields } from '@/store/shields';
import { cityZone, siegeAt, surroundCity } from '@/store/siegeWar';
import { useSimStore } from '@/store/simStore';
import * as X from '@/store/statecraft';
import { useStatsStore } from '@/store/statsStore';
import { STOCK_IDS } from '@/config/stockpiles';
import { useStockpiles } from '@/store/stockpiles';
import { useUIStore } from '@/store/uiStore';
import { controllerOf, movesFor, usableBases, useUnitStore } from '@/store/unitStore';
import { useWarLedger } from '@/store/warLedger';
import { roundsOf, useWarfare } from '@/store/warfare';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const TURN = 168, YEAR = 8760, WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|casus belli/;

export function playtests({ run, ok: check, freshCampaign }: Tools) {
  const U = () => useUnitStore.getState(), D = () => useDiplomacyStore.getState(), W = () => useWorldStore.getState(), hours = () => useSimStore.getState().gameHours, cash = () => useSimStore.getState().treasury;
  const name = (p: number) => W().provinces.get(p)?.name ?? '?', nm = X.nm, pct = (x: number) => `${Math.round(x * 100)}%`, mn = (x: number) => `$${(x / 1e6).toFixed(1)}M`, bn = (x: number) => `$${(x / 1e9).toFixed(2)}B`;
  let lines: string[] = [], from = 0, heard = new Set<string>(), us = '';
  const turn = () => Math.floor((hours() - from) / TURN) + 1, say = (t: string) => lines.push(`- Turn ${turn()}: ${t}`);
  const ok = (c: boolean, m: string) => { check(c, m); lines.push(`- ${c ? 'As it should be' : '**WRONG**'}: ${m}`); };
  /** The news of the day that is ours goes into the log. */
  const listen = () => { for (const n of [...useNotificationStore.getState().log].reverse()) if (!heard.has(n.id)) { heard.add(n.id); if (n.severity === 'CRITICAL' || n.severity === 'HIGH') say(n.headline); } };
  /** One whole game day, as the game plays it. */
  const day = (n = 1) => { for (let i = 0; i < n; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); aiTick(h); const s = useSimStore.getState(); s.setSnapshot(h, s.treasury + ((useEconomyStore.getState().financing?.treasuryDriftPerYear ?? 0) * 24) / YEAR); listen(); watch?.(); } };
  /** Looks in on every day of a scene, not only at the end of its turns. */
  let watch: (() => void) | null = null;
  const turns = (n: number, each?: (t: number) => void) => { for (let i = 1; i <= n; i++) { day(7); each?.(i); } };
  const start = (n: string) => { freshCampaign(n); us = n; useSimStore.setState({ gameHours: 0 }); useStatsStore.setState({ tally: {} }); useUIStore.setState({ pick: null, confirm: null }); from = 0; heard = new Set(useNotificationStore.getState().log.map((x) => x.id)); };
  const scene = (file: string, title: string, f: () => void) => run(`play: ${title}`, () => {
    lines = []; f();
    if (process.env.PLAY_LOGS) { mkdirSync('../docs/trace/plays', { recursive: true }); writeFileSync(`../docs/trace/plays/${file}.md`, `# Scripted playtest: ${title}\n\nPlayed by \`scripts/check/playtests.ts\`; the same every time. Written with \`PLAY_LOGS=1\`.\n\n${lines.join('\n')}\n`); }
  });
  const war = (them: string) => { D().addCasusBelli(us, them, 'they refused our ultimatum', 'refusedUltimatum'); const r = D().act('declare_war', them); say(`We declare war on ${nm(them)}`); return r.ok; };
  const get = (id: string) => U().units.find((u) => u.id === id);
  const own = (n: string, f: (u: Unit) => boolean = () => true) => U().units.filter((u) => u.nation === n && u.strength > 0 && f(u)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const land = (u: Unit) => domainOfType(u.type) === 'land';
  /** Where an army stands when the scene opens. Everything after that is orders. */
  const post = (ids: string[], at: (i: number) => Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => { const i = ids.indexOf(u.id); return i < 0 ? u : { ...u, strength: 1, order: undefined, zone: undefined, ...at(i) }; }), rev: s.rev + 1 }));
  const fill = (n: string, k = 5000) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, k])) }, rev: s.rev + 1 }));
  const near = (them: string, regard: number, trust = 85) => { useDiplomacyStore.setState((s) => ({ deltas: { ...s.deltas, [dirKey(them, us)]: (s.deltas[dirKey(them, us)] ?? 0) + regard - s.opinionOf(them, us) }, rev: s.rev + 1 })); for (let i = 0; i < 6 && Math.abs(trustOf(them, us) - trust) > 1; i++) moveTrust(them, us, trust - trustOf(them, us)); };
  const border = (a: string, b: string) => provincesOf(b).filter((p) => !W().provinces.get(p)?.isSea && [...neighbours(p)].some((n) => W().provinces.get(n)?.nationId === a));
  const news = (re: RegExp) => useNotificationStore.getState().log.some((n) => re.test(n.headline));

  scene('01-land-war', 'a land war with several fights joined into one battle', () => {
    start('IND'); day(); ok(war('PAK'), 'the war is declared');
    const front = border('IND', 'PAK'), mine = own('IND', (u) => land(u) && !u.order).slice(0, 40);
    let most = 0, joined = 0, orders = 0; const phases = new Set<string>(), taken = new Set<number>();
    watch = () => { const c = battleClusters(); most = Math.max(most, battlePids().length); joined = Math.max(joined, ...c.map((x) => x.pids.length), 0); };
    turns(14, () => {
      const goals = provincesOf('PAK').filter((p) => controllerOf(p) === 'PAK' && [...neighbours(p)].some((n) => controllerOf(n) === 'IND'));
      for (const u0 of mine) { const u = get(u0.id); if (!u || u.order || u.strength < 0.5 || battlePids().includes(u.location)) continue; const to = [...goals].sort((a, b) => distanceKm(u.location, a) - distanceKm(u.location, b) || a - b)[orders % 3]; if (to !== undefined && U().move(u.id, to).ok) orders++; }
      const c = battleClusters(); most = Math.max(most, battlePids().length); joined = Math.max(joined, ...c.map((x) => x.pids.length), 0);
      for (const p of battlePids()) { const b = battleAt(p)!; phases.add(b.phase); }
      for (const p of provincesOf('PAK')) if (controllerOf(p) === 'IND') taken.add(p);
      say(`${battlePids().length} provinces fought over in ${c.length} battles; we hold ${taken.size} of theirs`);
    });
    watch = null;
    ok(front.length > 0 && orders > 10, `${orders} marching orders were taken`);
    ok(most > 1 && joined > 1, `up to ${most} provinces fought over at once, up to ${joined} of them joined in one battle`);
    ok(phases.size > 1, `the fights went through their stages (${[...phases].join(', ')})`);
    ok(taken.size > 0, `ground changed hands: ${[...taken].slice(0, 5).map(name).join(', ')}`);
    const w = useWarLedger.getState().wars[pairKey('IND', 'PAK')]; ok(!!w && Object.values(w.score.attacker).some((x) => (x ?? 0) > 0), `the war is scored (${JSON.stringify(w?.score)})`);
    ok(own('IND', land).some((u) => u.strength < 1) && own('PAK', land).some((u) => u.strength < 1), 'both armies are bled');
  });

  scene('02-siege', 'a city is ringed, runs out of food and falls', () => {
    const foe = 'NPL'; start('IND'); U().ensureOrbat(foe); day(); war(foe);
    const fits = (pid: number) => { const z = cityZone(pid); return !!z && !z.g.includes('coast') && z.nb.filter((n) => zoneProvince(n) === pid).length >= 2 && z.nb.every((n) => [foe, 'IND'].includes(W().provinces.get(zoneProvince(n))?.nationId ?? '')); };
    const pid = provincesOf(foe).filter((p) => p !== capitalProvinceOf(foe) && fits(p)).sort((a, b) => a - b)[0], z = cityZone(pid)!, free = z.nb.filter((n) => zoneProvince(n) === pid);
    const foot = own('IND', (u) => u.type === 'INFANTRY' || u.type === 'MECHANISED').slice(0, 9).map((u) => u.id), inside = own(foe, land).slice(0, 2).map((u) => u.id);
        post(foot, (i) => ({ location: pid, zone: free[Math.floor(i / 3) % free.length] })); post(inside, () => ({ location: pid, zone: z.id }));
    const r = surroundCity(pid); ok(r.ok, `our brigades spread round ${name(pid)} (${r.reason ?? 'done'})`);
    day(2); const s = siegeAt(pid); ok(!!s && s.by === 'IND', `the ring closes round ${inside.length} brigades`);
    let t = 0, hungry = 0; while (controllerOf(pid) !== 'IND' && t < 30) { t++; day(7); const x = siegeAt(pid); if (x && x.hungryDays > 0 && !hungry) { hungry = t; say('The food has run out'); } }
    ok(controllerOf(pid) === 'IND', `the city is ours after ${t} turns`); ok(hungry > 0, `its food lasted ${hungry} turns`);
    ok((useStatsStore.getState().tally.IND?.prisoners ?? 0) > 0, `${Math.round(useStatsStore.getState().tally.IND?.prisoners ?? 0)} prisoners`);
  });

  scene('03-blockade', 'a port is shut, then a strait', () => {
    start('IND'); day(); war('PAK');
    const port = provincesOf('PAK').find((p) => /karachi/i.test(name(p)))!, cell = portCell(port)!;
    const fleet = own('IND', (u) => ['DESTROYER', 'FRIGATE', 'CRUISER'].includes(u.type) && !u.order), first = fleet.slice(0, 20).map((u) => u.id); // a fleet: six ships against their whole navy win once in twelve tries
    const r = blockadeOrder(first, [cell], 'PAK'); ok(r.ok, `ships sent off ${name(port)}: ${r.ok ? r.says : r.reason}`);
    let shut = 0, lost = 0; turns(5, () => { shut = Math.max(shut, blockadeCut(port)); for (const b of blockadesNow(U().units, hours())) if (b.target === 'PAK') lost = Math.max(lost, tradeCut(b)); say(`${pct(blockadeCut(port))} of its trade is stopped`); });
    ok(shut > 0.3, `the port loses up to ${pct(shut)} of its ships`); ok(lost > 0, `and Pakistan loses up to ${pct(lost)} of its sea trade`);
    // the strait, against everyone
    start('USA'); day(); const hormuz = STRAITS[0], ships = own('USA', (u) => u.type === 'DESTROYER' && !u.order).sort((a, b) => distanceKm(a.location, hormuz.cell) - distanceKm(b.location, hormuz.cell)).slice(0, 5).map((u) => u.id);
    const kwt = provincesOf('KWT').find((p) => portCell(p) !== null)!, before = D().opinionOf('KWT', 'USA');
    const q = blockadeOrder(ships, [hormuz.cell], EVERYONE); ok(q.ok, `${hormuz.name}: ${q.ok ? q.says : q.reason}`);
    let kuwait = 0, held = false; turns(8, () => { kuwait = Math.max(kuwait, blockadeCut(kwt)); held ||= straitsNow().some((x) => x.name === hormuz.name && x.by === 'USA' && x.share > 0); say(`Kuwait's ports lose ${pct(blockadeCut(kwt))}`); });
    ok(held && kuwait > 0.3, `everything behind it is shut in: Kuwait loses up to ${pct(kuwait)}`); ok(D().opinionOf('KWT', 'USA') < before, `and Kuwait thinks less of us (${before.toFixed(0)} to ${D().opinionOf('KWT', 'USA').toFixed(0)})`);
  });

  /** Pakistan with working shields over the place we mean to hit. */
  const shielded = (pid: number, n: number) => { useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), ...Array.from({ length: n }, (_, i) => ({ id: `${pid}:play${i}`, pid, code: SHIELD.large.code, nation: 'PAK', doneAt: 0, startedAt: 0, cost: 0 }) as never)] } })); publish(hours()); };
  const grid = (p: number) => 1 - (U().infra[`${p}:POWER`]?.health ?? 1);
  const target = () => border('IND', 'PAK').sort((a, b) => valueOf(b) - valueOf(a) || a - b)[0];

  scene('04-air', 'an air battle over shield sites', () => {
    start('IND'); day(); war('PAK'); fill('IND'); fill('PAK');
    const at = target(); shielded(at, 2);
    const jets = own('IND', (u) => RADIUS_KM[u.type] !== undefined && !u.order && !u.carrier), able = (m: 'STRIKE' | 'PATROL') => jets.filter((u) => distanceKm(u.location, at) <= RADIUS_KM[u.type]! && U().fly(u.id, m, at, m === 'STRIKE' ? 'POWER' : undefined).ok).slice(0, 6);
    const patrol = able('PATROL').map((u) => u.id), sent: string[] = []; for (const u of jets) if (!patrol.includes(u.id) && sent.length < 12) { const f = U().fly(u.id, 'STRIKE', at, 'AIR_DEFENCE'); if (f.ok) sent.push(u.id); }
    ok(sent.length > 0 && patrol.length > 0, `${sent.length} squadrons go for the missile sites of ${name(at)}, ${patrol.length} fly over it`);
    const f = forecastStrike(sent, patrol, at, 'AIR_DEFENCE'); ok(!!f && f.sams > 0, `told first: ${f?.sams} missile sites and ${f?.interceptors} squadrons in the way, about ${f?.lostAircraft.toFixed(1)} aircraft lost`);
    const h0 = shields('PAK').find((x) => x.pid === at)!.health; let hit = 0, worn = 1, air = 1;
    turns(8, (i) => { if (i === 4) { for (const id of sent) { U().ground(id); U().fly(id, 'STRIKE', at, 'POWER'); } say('With the sites hurt, they go for the power'); } hit = Math.max(hit, grid(at)); worn = Math.min(worn, ...shields('PAK').filter((x) => x.pid === at).map((x) => x.health)); air = Math.min(air, ...[...sent, ...patrol].map((id) => get(id)?.strength ?? 0)); say(`Its power is ${pct(grid(at))} out; its weakest site stands at ${pct(worn)}`); });
    ok(hit > 0, `the grid is hit (${pct(hit)} out at the worst)`); ok(air < 1, `the shield takes its toll: our worst squadron is at ${pct(air)}`); ok(worn <= h0, `a site stands at ${pct(worn)}`);
    ok(own('PAK', (u) => domainOfType(u.type) === 'air').some((u) => u.strength < 1), 'and their squadrons are hurt too');
  });

  scene('05-missiles', 'a missile salvo against a shielded and a bare place', () => {
    start('IND'); day(); war('PAK'); fill('IND'); fill('PAK');
    const bats = own('IND', (u) => u.type === 'CRUISE' && !u.order).slice(0, 3).map((u) => u.id), at = target(), beside = provincesOf('IND').sort((a, b) => distanceKm(a, at) - distanceKm(b, at))[0];
    post(bats, () => ({ location: beside })); shielded(at, 1); const c0 = roundsOf('IND').CRUISE, h0 = shields('PAK').find((x) => x.pid === at)!.health;
    const other = border('IND', 'PAK').filter((p) => p !== at && distanceKm(p, at) > 500).sort((a, b) => distanceKm(beside, a) - distanceKm(beside, b))[0];
    ok(bats.length > 0 && bats.every((id) => U().fly(id, 'STRIKE', at, 'POWER').ok), `${bats.length} batteries aim at the power of ${name(at)}`); turns(1);
    const withIt = grid(at), site = shields('PAK').find((x) => x.pid === at)?.health ?? 0; say(`${pct(withIt)} of the power is out under the shield, which stands at ${pct(site)}`);
    ok(roundsOf('IND').CRUISE < c0, `missiles spent: ${c0} to ${roundsOf('IND').CRUISE}`); ok(site < h0 || withIt > 0, 'the salvo costs them something');
    for (const id of bats) U().ground(id); useWarfare.setState((x) => ({ stocks: { ...x.stocks, IND: { ...roundsOf('IND'), CRUISE: c0 } } })); const at2 = other ?? at; post(bats, () => ({ location: provincesOf('IND').sort((a, b) => distanceKm(a, at2) - distanceKm(b, at2))[0] }));
    ok(bats.map((id) => U().fly(id, 'STRIKE', at2, 'POWER').ok).every(Boolean), `then all of them at ${name(at2)}, which has no shield of its own`); turns(1);
    ok(grid(at2) > 0, `${pct(grid(at2))} of its power is out`); ok(grid(at2) >= withIt, 'a bare place is hit at least as hard');
  });

  const deal = (partner: string, get: DealItem[]): Deal => ({ partner, turns: 1, give: [], get });
  scene('06-arms-and-research', 'aircraft ordered from France and a discovery bought', () => {
    start('IND'); useSimStore.setState({ treasury: 2e12 }); day(8); U().ensureOrbat('FRA'); for (const n of ['FRA', 'USA', 'GBR', 'DEU', 'KOR', 'JPN']) near(n, 80, 90);
    const d = K.namePrice(deal('FRA', [{ kind: 'made', design: 'AIR-02', count: 18, price: 0 }])); ok(!!d, `France names its price: ${d ? K.dealWords(d).get : 'none'}`);
    const r = K.sendDeal(d!); ok(r.ok, `${AIRCRAFT['AIR-02'].name}: signed (${r.reason ?? `it answers in ${r.waits ?? 0} turns`})`);
    const sellers = ['FRA', 'USA', 'GBR', 'DEU', 'KOR', 'JPN'], ask = (n: string, tech: string) => K.namePrice(deal(n, [{ kind: 'tech', tech }])), t = [...TECHS].sort((a, b) => a.cost - b.cost).find((x) => !knows('IND', x.id) && x.needs.every((n) => knows('IND', n)) && sellers.some((n) => ask(n, x.id))), who = t ? sellers.find((n) => ask(n, t.id))! : '';
    ok(!!t, `${who && nm(who)} has something we have not learnt: ${t?.name}`);
    if (t) { const x = ask(who, t.id)!, q = K.sendDeal(x); ok(q.ok, `we buy ${t.name} (${q.reason ?? 'signed'}): ${K.dealWords(x).get}`); }
    const m0 = cash(); let left = 99, came = 0, learnt = 0, told = false;
    turns(112, (i) => { if (learnt && came) return; if (t && !learnt && knows('IND', t.id)) { learnt = i; say(`We know ${t.name}`); } const o = dealsNow().arms.find((x) => x.seller === 'FRA' && x.buyer === 'IND'); if (o) left = o.left; else if (left < 99 && !came) { came = i; say('The aircraft are all here'); told = news(/can be recruited/); } if (cash() < 1e11) useSimStore.setState({ treasury: 1e12 }); });
    ok(learnt > 0, `the discovery is learnt after ${learnt} turns`); ok(came > 0, `the aircraft come after ${came} turns`); ok(told, 'and we are told they can be recruited'); void m0;
  });

  scene('07-loan', 'a loan is taken and not paid back', () => {
    start('IND'); day(8); for (const n of ACTING_POWERS) if (n !== us) near(n, 60);
    const o = K.loanOffers()[0], c0 = cash(); ok(!!o, `${o && nm(o.lender)} would lend at ${o && pct(o.rate)}`);
    const r = K.sendDeal({ partner: o.lender, turns: 1, give: [], get: [{ kind: 'loan', amount: 5e9, rate: o.rate + 0.02, turns: 104, pledge: 'stock' }] }); ok(r.ok, `we borrow ${bn(5e9)} against our depots (${r.reason ?? 'signed'})`); if (r.waits) turns(r.waits);
    ok(cash() > c0, 'the money is here'); const id = useEconomyStore.getState().finance.loans[0].id, owed = () => useEconomyStore.getState().finance.loans.find((l) => l.id === id)?.outstanding ?? 0, t0 = trustOf(o.lender, us), o0 = owed();
    turns(3); ok(owed() < o0, `paid on time, it shrinks: ${bn(o0)} to ${bn(owed())}`);
    for (let i = 1; i <= LOAN.missed.ask + 3; i++) { for (let d2 = 0; d2 < 7; d2++) { useSimStore.setState({ treasury: -5e10 }); day(); } }
    ok(news(/We miss a payment/), 'a missed payment is news'); const terms = K.offers().find((x) => x.terms === id); ok(!!terms, `they offer new terms: ${terms?.says}`); say('We turn them down and stop paying for good'); ok(breakLoan(id).ok && !owed(), 'the debt is broken');
    ok(trustOf(o.lender, us) < t0 && (D().sanctions[dirKey(o.lender, us)] ?? []).length > 0, `${nm(o.lender)} trusts us less (${t0.toFixed(0)} to ${trustOf(o.lender, us).toFixed(0)}) and puts sanctions on us`);
  });

  scene('08-ultimatum', 'an ultimatum is refused, a war is fought, talked over and signed away', () => {
    start('IND'); day(); const near2 = X.borderLand('IND', 'PAK').slice(0, 3), dem: Parameters<typeof X.sendUltimatum>[1] = [{ id: 'CEDE_LAND', pids: near2 }];
    const odds = X.demandOdds('IND', 'PAK', dem); say(`Our chance: ${pct(odds.chance)}. ${odds.says}`); const r = X.sendUltimatum('PAK', dem, 3); ok(r.ok, `the ultimatum is sent (${r.reason ?? 'done'})`);
    turns(4); const refused = !near2.every((p) => W().provinces.get(p)?.nationId === 'IND'); ok(refused && (D().casusBelli[dirKey('IND', 'PAK')] ?? []).length > 0, 'it is refused, and that is a reason for war');
    ok(D().act('declare_war', 'PAK').ok, 'we go to war over it'); const pk = pairKey('IND', 'PAK'), army = own('IND', (u) => land(u) && !u.order).slice(0, 30);
    let signed = 0, froze = 0, tried = 0;
    turns(90, (i) => {
      if (signed) return; if (!D().wars[pk]) { signed = i; say('The war is over'); return; }
      const stage = D().peace[pk]?.stage; if (stage && !froze) { froze = i; say(`The guns stop: ${stage.toLowerCase()}`); } if (stage) return;
      const goals = provincesOf('PAK').filter((p) => controllerOf(p) === 'PAK' && [...neighbours(p)].some((n) => controllerOf(n) === 'IND'));
      for (const u0 of army) { const u = get(u0.id); if (!u || u.order || u.strength < 0.6 || battlePids().includes(u.location)) continue; const to = [...goals].sort((a, b) => distanceKm(u.location, a) - distanceKm(u.location, b) || a - b)[0]; if (to !== undefined) U().move(u.id, to); }
      const p = useDialogueStore.getState().pending.find((x) => x.kind === 'PEACE' && x.war === pk); if (p) { say(`${p.headline}: ${p.detail}`); answerProposal(useDialogueStore.getState().take(p.id)!, true, hours()); return; }
      const hand = handOf(pk); if (i > 12 && i % 6 === 0 && hand) { tried++; const held = near2.filter((x) => controllerOf(x) === 'IND').map((pid) => ({ kind: 'province' as const, from: 'PAK', pid })); const a = propose(pk, held.length ? held : []); say(`We propose peace: ${a.ok ? 'they agree' : a.reason}`); }
    });
    ok(froze > 0, `the talks stop the guns in turn ${froze} of the war (${tried} offers of ours)`); ok(signed > froze, `and it is signed in turn ${signed}`); ok(!D().wars[pk] && !news(/has frozen/), 'the war is over, not frozen');
  });

  scene('09-base', 'a base is leased abroad and squadrons are sent to it', () => {
    start('IND'); useSimStore.setState({ treasury: 5e11 }); day(8); near('OMN', 88, 92);
    const r = L.requestBase('OMN', 'AIR', 2); ok(r.ok, `Oman leases us an air base (${r.reason ?? 'signed'})`); if (r.waits) turns(r.waits); const b = useOverseasStore.getState().bases.find((x) => x.owner === 'IND' && x.host === 'OMN')!;
    const go = own('IND', (u) => domainOfType(u.type) === 'air' && !u.order && !u.carrier).filter((u) => movesFor(u.id).some((m) => m.province === b.province && !m.reason)).slice(0, 2); const s0 = go.map((u) => u.id);
    ok(s0.length > 0 && s0.every((id) => U().rebase(id, b.province).ok), `${s0.length} squadrons leave for ${name(b.province)}`); let there = 0; turns(4, (i) => { if (!there && s0.every((id) => get(id)?.location === b.province && !get(id)?.order)) { there = i; say('They have landed'); } });
    ok(there > 0, `they land within ${there} turns`); ok(usableBases('IND', 'AIR_BASE').some((i) => i.province === b.province), 'and the base is ours to use');
    turns(8); ok(s0.every((id) => get(id)?.location === b.province), 'they are still there two months later'); const back = own('IND', (u) => s0.includes(u.id))[0]; const home = movesFor(back.id).find((m) => !m.reason && controllerOf(m.province) === 'IND'); ok(!!home && U().rebase(back.id, home.province).ok, 'and one can be called home');
  });

  scene('10-region', 'a region under a minister who steals, and the audit', () => {
    start('IND'); useSimStore.setState({ treasury: 5e11 }); day(8); const r = R.regionsNow()[0], list = R.candidates(r.id), worst = [...list].sort((a, b) => R.skimShare(b.person) - R.skimShare(a.person))[0];
    let salt = worst.salt, most = R.skimShare(worst.person); for (let s = 0; s < 60; s++) { R.useRegions.setState((x) => ({ posts: { ...x.posts, [r.id]: { salt: s, since: 0, budget: 1, policy: 'balanced', purse: 0, spent: 0, given: 0, works: 0, skimmed: 0 } as never } })); const v = R.skimShare(R.ministerOf(r.id)!); if (v > most) { most = v; salt = s; } } R.useRegions.setState({ posts: {} });
    const a = R.appoint(r.id, salt, R.budgetsFor(r)[2]); ok(a.ok, `${R.ministerOf(r.id)?.name} gets ${r.name}, and takes ${pct(most)} of what passes`);
    turns(30); const p = () => R.useRegions.getState().posts[r.id]; ok((p()?.skimmed ?? 0) > 0 && !news(/stealing/), `${bn(p()?.skimmed ?? 0)} is gone and nobody says so`); ok((p()?.works ?? 0) > 0 || (p()?.spent ?? 0) > 0, 'some of the rest is built with');
    let found = 0; for (let k = 1; k <= 6 && !found; k++) { const x = R.audit(r.id); ok(x.ok, `audit ${k} is ordered (${x.reason ?? 'paid'})`); turns(MINISTER.audit.turns + 1); if (news(/stealing/)) found = k; } ok(found > 0, `audit ${found} finds it`);
    const out = R.letGo(r.id); ok(out.ok, 'and the minister goes'); turns(4); ok(!R.useRegions.getState().posts[r.id] || R.useRegions.getState().posts[r.id].salt !== salt, 'the post is free again');
  });

  scene('11-first-minute', 'the first minutes of a country with almost nothing', () => {
    const poor = [...W().nations.keys()].filter((n) => !hasNoGovernment(n) && isSovereign(n) && provincesOf(n).length >= 3 && capitalProvinceOf(n) !== undefined).sort((a, b) => (getNationStat(a)?.gdp ?? 0) - (getNationStat(b)?.gdp ?? 0) || (a < b ? -1 : 1)).find((n) => (getNationStat(n)?.gdp ?? 0) > 1e9)!;
    start(poor); say(`We are ${nm(poor)}, with ${mn(cash())}`); ok(own(poor, land).length > 0, `${own(poor, land).length} units to begin with`); let built = '', moved = '', learning = '';
    for (let i = 0; i < 8 && !(built && moved && learning); i++) {
      const list = advice(), a = list.find((x) => (x.build && !built) || (x.unit && !moved) || (x.id === 'research' && !learning)); if (!a) break; ok(!WORDS.test(`${a.text} ${a.why}`), `"${a.text}" (${a.why})`); follow(a);
      if (a.build) { const cap = provincesOf(poor).find((p) => buildOptions(p).some((x) => x.ok)); if (cap === undefined) { built = 'none'; continue; } const o = buildOptions(cap).find((x) => x.ok)!; useUIStore.getState().pick?.go(cap); built = build(o.code, cap).ok ? 'yes' : 'none'; say(`We begin a ${o.name.toLowerCase()} in ${name(cap)}`); }
      else if (a.unit) { askOrder(a.pid!); confirmNow(); moved = get(a.unit)?.order ? 'yes' : 'none'; } else learning = techTree(poor).some((x) => startResearch(x.id).ok) ? 'yes' : 'none';
    }
    ok(built === 'yes', 'a building is started by doing what the advisor says'); const c0 = cash(); turns(12); ok(cash() > 0 && !news(/bankrupt/i), `three months on it is not broke (${mn(c0)} to ${mn(cash())})`); ok(!Object.keys(D().wars).some((k) => k.includes(poor)), 'nor at war');
    ok(!useNotificationStore.getState().log.some((n) => WORDS.test(`${n.headline} ${n.detail ?? ''}`)), 'and all it was told reads as plain words');
  });
}
