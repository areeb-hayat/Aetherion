/** The other countries play the game, and allies fight as one (docs/SPEC_REALISM.md 15 and 18.4): plans, mistakes, great moves, shared bases, one request at a time, and land to whoever's war it is. */
import { tellForces, useWarheads } from '@/store/warheads';
import { QUARREL } from '@/config/quarrel';
import { setQuarrel } from '@/store/quarrelState';
import { GREAT, MOVES, PLANS, type MoveId } from '@/config/aiPlans';
import { ALLIES } from '@/config/allies';
import { seenOdds, warOdds, ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { inDefencePact, pairKey } from '@/sim/diplomacy';
import { bindsToFight } from '@/config/diplomacy';
import { COALITION } from '@/config/coalition';
import { registerEscalationGate } from '@/sim/escalationChannel';
import { neighbours } from '@/sim/graph';
import { isSovereign } from '@/sim/sovereignty';
import { domainOfType, type Unit } from '@/sim/units';
import { capitalProvinceOf } from '@/sim/territory';
import { zonesOf } from '@/sim/zones';
import { flushDeferred } from '@/lib/deferredStorage';
import { armySize } from '@/sim/unitChannel';
import { errs, hurts, judges, paradeOf, planSeen, plans, prone, useAiPlans } from '@/store/aiPlans';
import { foesWeFace, groupOnFront, useStanding } from '@/store/standing';
import { lives } from '@/store/timeline';
import { advice } from '@/store/advisor';
import { alliesIn, alliesWeek, askAlly, askLeave, endLeave, leaveOdds, priceOf, wishOdds } from '@/store/allies';
import { leaveOf, useAllies } from '@/store/allyState';
import { baseState } from '@/store/baseHealth';
import { useBuildingStore } from '@/store/buildings';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { dreamUp, happen, ideas } from '@/store/greatMoves';
import { landWarDay, frontierWith } from '@/store/landWar';
import { useFrontPage, useGreatMoves, type Move } from '@/store/moveState';
import { useRegimeStore } from '@/store/regimeStore';
import { moveTrust } from '@/store/bonds';
import { trustOf } from '@/store/reputation';
import { useSimStore } from '@/store/simStore';
import { useTimeline } from '@/store/timeline';
import { controllerOf, usableBases, useUnitStore, warOwnerOf } from '@/store/unitStore';
import { useWarLedger, scoreOf } from '@/store/warLedger';
import { useWorldEvents } from '@/store/worldEvents';
import { useWorldStore } from '@/store/worldStore';
import { earnerOf } from '@/store/zoneHold';

import { BUILDINGS } from '@/config/buildings';
import { worksYield } from '@/sim/stockpiles';
import { zoneById } from '@/sim/zones';
import { depositsOf, soilWhyNot } from '@/store/deposits';
import { choose, useDilemmas } from '@/store/dilemmas';
import { happenAt, happeningsWeek, offerOf, titleOf, wordsOf } from '@/store/placeEvents';
import { happeningAt, useHappenings } from '@/store/placeState';
import { aheadOf, madeIn } from '@/store/provinceLife';
import { mainZone } from '@/store/zonePlace';
import { provincesOf } from '@/store/worldStore';

interface Tools { run: (name: string, fn: () => void) => void; ok: (cond: boolean, msg: string) => void; freshCampaign: (id: string) => void; play: (years: number, onDay?: (d: number) => void) => void }

export function alliesChecks({ run, ok, freshCampaign, play }: Tools) {
  const U = () => useUnitStore.getState(), D = () => useDiplomacyStore.getState(), W = () => useWorldStore.getState().provinces, hours = () => useSimStore.getState().gameHours, PK = pairKey('RUS', 'UKR');
  const days = (n: number, each?: () => boolean) => { for (let i = 0; i < n; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); landWarDay(h); if (each?.()) return i + 1; } return n; };
  /** Russia has attacked Ukraine, and we, Poland, fight beside Ukraine. */
  function shared(units?: (all: Unit[]) => Unit[]): void {
    freshCampaign('POL'); for (const n of ['POL', 'UKR', 'RUS']) U().ensureOrbat(n);
    D().aiAct('RUS', 'UKR', 'declare_war', 'testing'); D().joinWar(PK, 'defender', 'POL', true, 'testing', hours());
    useDiplomacyStore.setState((s) => ({ wars: { [PK]: { ...s.wars[PK], attackerAllies: [], defenderAllies: ['POL'] } } }));
    if (units) useUnitStore.setState((s) => ({ units: units(s.units), rev: s.rev + 1 }));
  }
  const foot = (all: Unit[], n: string, id: string, at: { location: number; zone?: number }): Unit => ({ ...all.find((u) => u.nation === n && u.type === 'INFANTRY')!, id, strength: 1, order: undefined, posture: undefined, ...at });
  const edge = () => frontierWith('RUS', 'UKR').filter((p) => p !== capitalProvinceOf('RUS'))[0];

  run('real: allies 1. taken ground goes to the country whose war it is, whoever took it and whichever unit comes first', () => {
    const outcome = (order: string[]) => {
      let at = 0; shared((all) => { at = edge(); const z = zonesOf(at)[0]?.id; return [...order.map((n, i) => ({ ...foot(all, n, `a${i}`, { location: at, zone: z }), aim: mainZone(at) })), foot(all, 'RUS', 'far', { location: capitalProvinceOf('RUS')!, zone: undefined })]; });
      // nobody defends it: the army Russia raises again stays out of this
      const took = days(80, () => { useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.nation === 'RUS' && u.location === at ? { ...u, location: capitalProvinceOf('RUS')!, zone: undefined, aim: undefined, order: undefined } : u)).filter((u, i, all) => u.nation !== 'RUS' || all.findIndex((x) => x.nation === 'RUS') === i) })); return controllerOf(at) !== 'RUS'; }); return { at, took, by: controllerOf(at) };
    };
    for (const o of [['POL', 'UKR'], ['UKR', 'POL'], ['POL']]) { const r = outcome(o); ok(r.by === 'UKR', `taken by ${o.join(' and ')}: it is Ukraine's after ${r.took} days (${r.by})`); }
    ok(warOwnerOf('POL', 'RUS') === 'UKR' && warOwnerOf('RUS', 'POL') === 'RUS', 'whose war it is does not depend on who stands there');
    // a friend's own ground goes back to him
    let at = 0; shared((all) => { at = frontierWith('UKR', 'RUS')[0]; return [foot(all, 'POL', 'a0', { location: at, zone: zonesOf(at)[0]?.id })]; }); useUnitStore.setState((s) => ({ control: { ...s.control, [at]: 'RUS' }, rev: s.rev + 1 }));
    days(80, () => controllerOf(at) !== 'RUS'); ok(controllerOf(at) === 'UKR' && U().control[at] === undefined, 'ground of a friend goes back to the friend');
    // and what a brigade earns on their ground follows the land
    shared((all) => { at = edge(); return [foot(all, 'POL', 'a0', { location: at, zone: zonesOf(at)[0]?.id })]; }); ok(earnerOf(at, zonesOf(at)[0]?.id) === 'UKR', `what our brigade stands on there pays the one whose war it is (${earnerOf(at, zonesOf(at)[0]?.id)})`);
  });

  run('real: allies 2. squadrons and ships use an ally\'s base only with leave, and go home when it ends', () => {
    shared(); const base = usableBases('UKR', 'AIR_BASE').sort((a, b) => a.province - b.province), mine = () => usableBases('POL', 'AIR_BASE').some((i) => controllerOf(i.province) === 'UKR');
    ok(base.length > 0 && !mine(), 'without leave none of its bases is ours to use');
    const jet = U().units.find((u) => u.nation === 'POL' && u.type === 'FIGHTER' && !u.order)!, tryAll = () => base.map((b) => U().rebase(jet.id, b.province)).find((r) => r.ok);
    ok(!tryAll(), 'a squadron cannot be sent there');
    moveTrust('UKR', 'POL', -100); ok(!leaveOdds('UKR', 'POL', 'AIR_BASE').ok && /trust/.test(leaveOdds('UKR', 'POL', 'AIR_BASE').says), `no, and it says why: ${leaveOdds('UKR', 'POL', 'AIR_BASE').says}`);
    moveTrust('UKR', 'POL', 200); useAllies.setState({ rest: {} }); const a = askLeave('UKR', 'AIR_BASE'); ok(a.ok && mine(), a.says);
    useSimStore.setState({ treasury: 1e12 }); const sent = tryAll(); ok(!!sent, 'now it can fly there'); for (let i = 0; i < 20 && U().units.find((u) => u.id === jet.id)!.order; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); U().tickUnits(h); }
    const there = U().units.find((u) => u.id === jet.id)!; ok(controllerOf(there.location) === 'UKR', `it stands at ${W().get(there.location)!.name}`);
    const inst = usableBases('UKR', 'AIR_BASE').find((i) => i.province === there.location)!; ok(U().occupancy(inst) >= 1 && U().units.filter((u) => u.location === there.location && domainOfType(u.type) === 'air').length === U().occupancy(inst), 'and takes a place there like any other');
    endLeave('UKR', 'POL', 'AIR_BASE', 'Testing.'); ok(mine() && leaveOf('UKR', 'POL', 'AIR_BASE')?.until !== undefined, 'taken back: there is time to fly home'); useSimStore.setState({ gameHours: hours() + (ALLIES.leave.home + 1) * 168 }); alliesWeek(hours());
    ok(!mine() && U().units.find((u) => u.id === jet.id)?.order?.kind === 'TRANSFER', 'then it flies home by itself');
    // the war ends: the leave ends with it
    useAllies.setState({ rest: {} }); askLeave('UKR', 'AIR_BASE'); useDiplomacyStore.setState({ wars: {} }); useSimStore.setState({ gameHours: hours() + 168 }); alliesWeek(hours()); ok(leaveOf('UKR', 'POL', 'AIR_BASE')?.until !== undefined, 'and it ends with the war');
  });

  run('real: allies 3. two allies stand and fight in one zone', () => {
    let at = 0; shared((all) => { at = frontierWith('UKR', 'RUS').sort((a, b) => zonesOf(b).length - zonesOf(a).length || a - b)[0]; const z = mainZone(at); // (a wide one: two cannot close a ring round it)
      return [foot(all, 'UKR', 'u', { location: at, zone: z }), foot(all, 'POL', 'p', { location: at, zone: z }), ...[0, 1].map((i) => ({ ...foot(all, 'RUS', `r${i}`, { location: at, zone: undefined }), aim: z }))]; });
    const both = () => ['u', 'p'].map((id) => U().units.find((u) => u.id === id)); ok(both()[0]!.zone === both()[1]!.zone, 'both in the same zone'); const least = [1, 1]; days(8, () => { both().forEach((u, i) => { least[i] = Math.min(least[i], u?.strength ?? 0); }); return false; });
    ok(least.every((x) => x < 1), `both took part in the same fight (down to ${least.map((x) => x.toFixed(2)).join(' and ')})`);
  });

  run('real: allies 4. an ally does what it promised within a few turns, or says why not', () => {
    shared(); D().applyDelta('UKR', 'POL', 60); moveTrust('UKR', 'POL', 60); let said = ''; const picks = frontierWith('RUS', 'UKR').filter((p) => wishOdds('UKR', 'attack', p).ok); ok(picks.length > 0, 'it can see a place it could attack'); if (!picks.length) return;
    const quiet = picks.sort((a, b) => U().units.filter((u) => u.location === a).length - U().units.filter((u) => u.location === b).length || a - b)[0], a = askAlly('UKR', 'attack', quiet); ok(a.ok, a.says); ok(!askAlly('UKR', 'hold', quiet).ok, 'one thing at a time');
    let done = 0; play(0.2, (d) => { const w = useAllies.getState().wishes[0]; if (!done && w && w.state !== 'asked') { done = d; said = w.state; } }); ok(done > 0 && done <= (ALLIES.wish.begins + 1) * 7, `after ${done} days: ${said}`);
    const w = useAllies.getState().wishes[0]; ok(w.state === 'doing' || !!w.says, `${w.state}: ${w.says ?? 'at it now'}`);
    ok(alliesIn(PK).some((r) => r.id === 'UKR' && r.owner && r.sent.brigades > 0 && r.doing.length > 0), `the war sheet: ${alliesIn(PK).map((r) => `${r.id} ${r.sent.brigades} brigades, ${r.doing}`).join('; ')}`);
  });

  run('real: allies 5. an ally with no way to the war sends no brigades, and a friend may ask for one thing first', () => {
    shared(); useDiplomacyStore.setState((s) => ({ wars: { [PK]: { ...s.wars[PK], defenderAllies: ['POL', 'BOL'] } } })); U().ensureOrbat('BOL'); play(0.15);
    const row = alliesIn(PK).find((r) => r.id === 'BOL'); ok(!row || (row.sent.brigades === 0 && /Too far/.test(row.doing)), `Bolivia: ${row?.doing}`); ok(!U().units.some((u) => u.nation === 'BOL' && domainOfType(u.type) === 'land' && W().get(u.location)?.nationId !== 'BOL'), 'no brigade of it left its country');
    // we began a war: a friend that is not sworn to come wants something for it
    freshCampaign('IND'); D().aiAct('IND', 'PAK', 'declare_war', 'testing'); const pk = pairKey('IND', 'PAK'); let asks = 0, free = 0;
    for (const n of ['NPL', 'BGD', 'IRN', 'RUS', 'LKA', 'AFG', 'TJK', 'FRA']) { D().applyDelta(n, 'IND', 80); moveTrust(n, 'IND', 20); const p = priceOf(pk, n); if (p) asks++; else free++; } ok(asks > 0, `${asks} of eight friends ask for something first, ${free} do not or would not come`);
  });

  run('real: allies 7. a friend called into a war over the sea sends its fleet, and later aircraft or troops; and no general is offered a front that is not there', () => {
    freshCampaign('USA'); D().aiAct('USA', 'IRN', 'declare_war', 'testing'); const pk = pairKey('USA', 'IRN'); D().joinWar(pk, 'attacker', 'GBR', true, 'testing', hours());
    const row = () => alliesIn(pk).find((r) => r.id === 'GBR')!; play(0.05); const soon = row(); ok(soon.sent.ships >= 3 && /ships/.test(soon.doing), `after three weeks: ${soon.sent.ships} ships (${soon.doing})`);
    play(0.2); const then = row(); ok(then.sent.ships > 0 && then.sent.squadrons + then.sent.brigades > 0, `after three months: ${then.sent.ships} ships, ${then.sent.squadrons} squadrons, ${then.sent.brigades} brigades`);
    freshCampaign('USA'); D().aiAct('USA', 'IRN', 'declare_war', 'testing'); ok(!frontierWith('USA', 'IRN').length && !advice().some((x) => /general the front/.test(JSON.stringify(x))), 'without a common edge nobody advises to hand the front to a general');
  });

  run('real: allies 8. a small war stays small: only the nearest few join without a treaty; and who only helps holds no land, also when a war of his own is over', () => {
    freshCampaign('NZL'); useDiplomacyStore.setState((s) => { const deltas = { ...s.deltas }; for (const n of ACTING_POWERS) if (n !== 'IRN') deltas[`${n}>IRN`] = -160; return { deltas }; });
    ok(D().opinionOf('ETH', 'IRN') < -45 && D().opinionOf('FRA', 'IRN') < -45, 'the whole world dislikes Iran'); D().aiAct('IRN', 'TUR', 'declare_war', 'testing'); const k = pairKey('IRN', 'TUR'); 
    // their parliaments all tip at the same point: when they do, not everybody may march
    const was = registerEscalationGate({ declare: () => null, join: () => null }); play(0.02); registerEscalationGate(was);
    const w = D().wars[k], free = w.defenderAllies.filter((n) => !inDefencePact(n, 'TUR') && !bindsToFight(D().pairMods(n, 'TUR').treaties)); ok(free.length > 0 && free.length <= COALITION.interest.volunteers, `beside Turkey without a treaty: ${free.join(', ') || 'nobody'}`);
    let at = 0; shared((all) => { at = edge(); return [foot(all, 'POL', 'a0', { location: at, zone: zonesOf(at)[0]?.id })]; }); const both = D().wars; useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pairKey('POL', 'RUS')]: { ...s.wars[PK], attacker: 'POL', defender: 'RUS', attackerAllies: [], defenderAllies: [] } } }));
    useUnitStore.setState((s) => ({ control: { ...s.control, [at]: 'POL' }, rev: s.rev + 1 })); days(1); ok(controllerOf(at) === 'POL', 'Poland holds it in a war of its own'); useDiplomacyStore.setState({ wars: both }); days(1); ok(controllerOf(at) === 'UKR', `when that war is over it is Ukraine's, whose war goes on (${controllerOf(at)})`);
  });

  run('real: allies 9. who helps in a war is not told he is at peace: a group can hold the front where our land meets the enemy\'s', () => {
    freshCampaign('POL'); D().aiAct('RUS', 'UKR', 'declare_war', 'testing'); ok(!foesWeFace('POL').length, 'before we join there is no front of ours');
    D().joinWar(pairKey('RUS', 'UKR'), 'defender', 'POL', true, 'testing', hours()); const f = foesWeFace('POL'); ok(f.length === 1 && f[0].foe === 'RUS' && f[0].beside === 'UKR', JSON.stringify(f));
    const g = groupOnFront('RUS'); ok(g.ok && frontierWith('POL', 'RUS').length > 0 && useStanding.getState().groups[0]?.aim === 'hold', g.reason ?? 'a group stands on the front with Kaliningrad'); ok(lives(0) === 'no' && lives(353) === 'about 400' && lives(3632) === 'about 3,600' && lives(1_234_567) === 'about 1,235,000', 'the dead are counted in words, never "0k"');
  });

  run('real: allies 6. helpers get thanks, and their part of the war money', () => {
    shared(); play(0.12); useAllies.setState((s) => ({ effort: { [`${PK}>POL`]: { ...(s.effort[`${PK}>POL`] ?? { since: 0, lost0: 0, sent: 3, worn: 0 }), owner: 'UKR', lost: 4, fought: 6 } as never } }));
    const was = trustOf('UKR', 'POL'); useDiplomacyStore.setState({ wars: {}, peace: { [PK]: { war: PK, stage: 'NORMALIZATION', since: hours(), schedule: { payer: 'RUS', payee: 'UKR', each: 1e8, paid: 0, of: 5, nextAt: hours() + 48 } } as never } });
    useSimStore.setState({ gameHours: hours() + 168 }); alliesWeek(hours()); ok(trustOf('UKR', 'POL') > was, `trust ${was.toFixed(0)} to ${trustOf('UKR', 'POL').toFixed(0)}`); ok(Math.abs((useAllies.getState().shares[PK]?.POL ?? 0) - ALLIES.share) < 1e-9, 'our part of each payment is written down');
  });

  run('real: places 1. a flood, a strike, a find and a fair happen in one place, are seen there, and do what the card says', () => {
    freshCampaign('PAK'); play(0.1); useSimStore.setState({ treasury: 1e12 }); const land = provincesOf('PAK').filter((p) => !W().get(p)!.isSea).sort((a, b) => W().get(b)!.data.population - W().get(a)!.data.population), Q = () => useDilemmas.getState().list.filter((d) => d.ctx.place && d.state === 'open'), out = (p: number) => madeIn(p), H = () => useHappenings.getState();
    const [a, b, c, d] = (useHappenings.setState({ list: [], finds: [] }), useDilemmas.setState({ list: [] }), land), w0 = out(a), rest = land.reduce((t, p) => t + out(p), 0); happenAt('flood', a, hours()); const w1 = out(a);
    ok(w1 < w0 * 0.97 && Math.abs(land.reduce((t, p) => t + out(p), 0) - rest) < rest * 1e-6, `a flood takes ${((1 - w1 / w0) * 100).toFixed(1)}% of what the province makes, and the country as a whole stays what it is`);
    ok(happeningAt(a, hours())?.kind === 'flood' && Q().length === 1 && Q()[0].title.includes(W().get(a)!.name), Q()[0].title); const money = useSimStore.getState().treasury, r = choose(Q()[0].id, 'relief'); ok(r.ok && useSimStore.getState().treasury < money && out(a) > w1 * 1.02, `help costs ${((money - useSimStore.getState().treasury) / 1e6).toFixed(0)}M and brings most of it back`);
    happenAt('strike', b, hours()); const weeks = (n: number) => { for (let i = 0; i < n; i++) { const h = hours() + 168; useSimStore.setState({ gameHours: h }); happeningsWeek(h); } }, s0 = aheadOf(b).output; weeks(3); ok(aheadOf(b).output < s0 * 0.99, `a strike takes its part every turn (${(100 - (aheadOf(b).output / s0) * 100).toFixed(2)}% in three)`); ok(offerOf(happeningAt(b, hours())!)!.run().ok, 'paid from its own card'); const s1 = aheadOf(b).output; weeks(2); ok(!happeningAt(b, hours()) && aheadOf(b).output >= s1 * 0.998, 'paid: it is over');
    const f0 = out(c); happenAt('fair', c, hours()); const f1 = out(c); offerOf(happeningAt(c, hours())!)!.run(); ok(f1 > f0 && out(c) > f1 * 1.01, 'a fair leaves the city richer, a great one more so');
    const had = depositsOf(d).length; let at = d; for (const p of land.slice(3)) if (happenAt('find', p, hours())) { at = p; break; } const f = H().finds.find((x) => x.pid === at)!; ok(!!f && (at !== d || depositsOf(at).length === had + 1) && worksYield(at, f.res) > 0, `${f?.res} found in ${W().get(at)!.name}: works on it give ${worksYield(at, f.res).toFixed(1)} a turn`);
    const code = BUILDINGS.find((x) => x.group === 'Resources' && x.needs?.includes(f.res))!; ok(!soilWhyNot(code.name, at, zoneById(f.zone)!), `a ${code.name.toLowerCase()} can stand on it`);
    freshCampaign('PAK'); play(4); const all = H().list, ours = all.filter((x) => x.nation === 'PAK').length; ok(ours >= 8 && ours <= 30 && new Set(all.map((x) => x.kind)).size === 4 && all.every((x) => /^[A-Z]/.test(titleOf(x)) && wordsOf(x).length > 20), `in four years ${ours} to us and ${all.length - ours} kept of the others: ${[...new Set(all.map((x) => x.kind))].join(', ')}`);
    flushDeferred(); ok(!!localStorage.getItem('aetherion-happenings'), 'they are in the save');
  });

  /* ---- the others ---------------------------------------------------------------------------------------------------------------------- */

  run('real: others 1. twenty years: they change their armies, their works and their friends, some lose wars they began, and no helper ever keeps land', () => {
    freshCampaign('NZL'); useWorldEvents.setState({ luck: 7 });
    const count = () => { const m = new Map<string, number>(); for (const u of U().units) m.set(u.nation, (m.get(u.nation) ?? 0) + 1); return m; }, works = () => { const m = new Map<string, number>(); for (const l of Object.values(useBuildingStore.getState().sites)) for (const s of l) if (!s.seed) m.set(s.nation, (m.get(s.nation) ?? 0) + 1); return m; }, ties = () => { const m = new Map<string, string>(); for (const [k, l] of Object.entries(D().treaties)) for (const n of k.split('|')) m.set(n, (m.get(n) ?? '') + k + l.join()); return m; };
    const u0 = count(), s0 = works(), t0 = ties(), wars = new Map<string, { a: string; d: string }>(); let stolen = ''; const since = new Map<string, number>();
    play(20, (day) => { for (const [k, w] of Object.entries(D().wars)) wars.set(`${k}@${w.since}`, { a: w.attacker, d: w.defender }); for (const [p, n] of Object.entries(U().control)) { const own = W().get(Number(p))?.nationId; if (n !== own && !Object.values(D().wars).some((w) => w.attacker === n || w.defender === n)) { const k = `${n}:${p}`; since.set(k, (since.get(k) ?? 0) + 1); if (since.get(k)! > 3) stolen ||= `${n} holds ${W().get(Number(p))?.name} on day ${day}`; } } });
    const u1 = count(), s1 = works(), t1 = ties(), A = ACTING_POWERS.filter((n) => n !== 'NZL' && isSovereign(n)), n = (f: (x: string) => boolean) => A.filter(f).length / A.length;
    const army = n((x) => Math.abs(armySize(x) - 1) > 0.03 || (u0.has(x) && u0.get(x) !== u1.get(x))), work = n((x) => (s1.get(x) ?? 0) > (s0.get(x) ?? 0)), friends = n((x) => t0.get(x) !== t1.get(x));
    ok(army > 0.6 && work > 0.8 && friends > 0.6, `of ${A.length} active countries ${Math.round(army * 100)}% changed their army, ${Math.round(work * 100)}% built, ${Math.round(friends * 100)}% changed friends`);
    ok(!stolen, `no land in a helper's hands${stolen ? `: ${stolen}` : ''}`); ok(wars.size >= 5 && wars.size <= 60, `${wars.size} wars in twenty years`);
    const told = useAiPlans.getState().errors.filter((m) => m.told), kinds = new Set(useTimeline.getState().entries.map((e) => e.name)); ok(told.length > 0, `${told.length} mistakes told, such as: ${told[0] ? [...kinds].find((k) => k.includes(useWorldStore.getState().nations.get(told[0].who)!.name)) : ''}`);
    const lost = Object.values(useWarLedger.getState().wars).filter((w) => scoreOf(w, 'defender') >= scoreOf(w, 'attacker')).length + told.filter((m) => m.kind === 'pride' || m.kind === 'blind' || m.kind === 'second').length; ok(lost > 0, `${lost} wars went badly for whoever began them`);
    const same = Object.entries(useAiPlans.getState().past).filter(([x, l]) => { const all = [...l.slice(0, 2), useAiPlans.getState().plans[x]?.id]; return all.length === 3 && all.every((p) => p === all[0]); }); ok(same.length === 0, `no country follows the same aim three times running (${same.slice(0, 4).map(([x, l]) => `${x} ${l[0]}`).join(', ')})`);
    const moves = useGreatMoves.getState().list.filter((m) => m.done === 'yes'), at = moves.map((m) => m.at).sort((a, b) => a - b), most = Math.max(...at.map((x) => at.filter((y) => y >= x && y < x + 8766).length)); ok(moves.length >= 8 && most <= GREAT.aYear && new Set(moves.map((m) => m.kind)).size >= 3, `${moves.length} great moves of ${new Set(moves.map((m) => m.kind)).size} kinds, at most ${most} in one year`);
    ok(useFrontPage.getState().pages.length >= 10, `${useFrontPage.getState().pages.length} front pages`);
  });

  run('real: others 2. the same start with another chance gives another history, and plans are saved and loaded', () => {
    const history = (luck: number) => { freshCampaign('NZL'); useWorldEvents.setState({ luck }); play(1.3); return JSON.stringify([Object.entries(useAiPlans.getState().plans).map(([n, p]) => [n, p.id, p.foe]), Object.keys(D().wars), useGreatMoves.getState().list.map((m) => [m.kind, m.by])]); };
    const a = history(11), b = history(12); ok(a !== b, 'two histories'); ok(a === history(11), 'and the same chance the same one');
    flushDeferred(); for (const [name, store] of [['aetherion-ai-plans', useAiPlans], ['aetherion-great-moves', useGreatMoves], ['aetherion-allies', useAllies]] as const) ok(store.persist.getOptions().name === name && !!localStorage.getItem(name), `${name} is in the save`);
  });

  run('real: others 3. a mistake has a reason: the proud and the badly informed see other odds, a parade frightens, and it is learnt from', () => {
    freshCampaign('NZL'); const list = ACTING_POWERS.filter(isSovereign), see = list.map((n) => judges(n, 'POL').by); ok(Math.max(...see) > 1.2 && Math.min(...see) < 0.95, `the same army looks ${Math.min(...see).toFixed(2)} to ${Math.max(...see).toFixed(2)} times its strength, from ${list.length} capitals`);
    const before = seenOdds('RUS', 'POL'); paradeOf('POL'); ok(seenOdds('RUS', 'POL') < before && Math.abs(warOdds('RUS', 'POL') - warOdds('RUS', 'POL')) < 1e-9, 'after a show of force we look stronger, and are not');
    errs({ who: 'RUS', kind: 'pride', foe: 'UKR', saw: 2, were: 1 }); const m = useAiPlans.getState().errors.find((x) => x.who === 'RUS')!; hurts(m); ok(prone('RUS', 'pride') < 0.6, `once hurt it is ${Math.round((1 - prone('RUS', 'pride')) * 100)}% less ready to err that way`);
    ok(useTimeline.getState().entries.some((e) => e.nations.includes('RUS') && e.summary.length > 10), 'and the chronicle tells it'); play(0.1); ok(!!plans('RUS') && !!PLANS[plans('RUS')!.id] && planSeen('RUS').says.length > 10, `what we make of Russia: ${planSeen('RUS').says}`);
  });

  run('real: great moves 1. each kind does what it says, by the same rules as everything else', () => {
    const go = (kind: MoveId, by: string, on: string, third?: string) => { const m: Move = { id: `t:${kind}`, kind, by, on, third, from: 0, at: hours(), signs: 2 }; useGreatMoves.setState({ list: [m] }); return happen(m); };
    freshCampaign('NZL'); play(0.1); U().ensureOrbat('IND'); U().ensureOrbat('PAK'); D().addCasusBelli('IND', 'PAK', 'testing'); useSimStore.setState({ gameHours: 8766 }); useWarheads.setState((s) => ({ store: Object.fromEntries(Object.entries(s.store).filter(([n]) => n !== 'PAK')), rev: s.rev + 1 })); tellForces(); /* (nobody dares to strike a country with nuclear weapons) */ setQuarrel('IND', 'PAK', { step: 3, by: 'IND', since: 0, why: 'test' } as never); // (nobody strikes out of a clear sky)
    const Q = QUARREL as { bold: number }, bold = Q.bold; Q.bold = 0; // (whatever temper India drew in this world)
    const fields = usableBases('PAK', 'AIR_BASE').map((i) => i.province), struck = go('strike', 'IND', 'PAK'); Q.bold = bold; ok(struck && !!D().wars[pairKey('IND', 'PAK')] && fields.some((p) => baseState(p, 'AIR_BASE').health < 1), 'a strike at dawn: it is war, and airfields are hit');
    ok(useFrontPage.getState().pages[0]?.title === 'India strikes at dawn' && useTimeline.getState().entries.some((e) => e.name === 'India strikes at dawn'), 'the world reads it on its front page, and the chronicle keeps it');
    ok(go('peace', 'PAK', 'IND') && !!D().peace[pairKey('IND', 'PAK')], 'an offer of peace: the guns stop while they talk');
    ok(go('pact', 'BGD', 'IND', 'LKA') && (D().treaties[pairKey('BGD', 'LKA')] ?? []).includes('DEFENCE'), 'a pact comes to light'); const poor = 'NPL', saw = D().opinionOf(poor, 'CHN'); ok(go('debt', 'CHN', poor) && D().opinionOf(poor, 'CHN') > saw, 'a debt is bought, and paid for out of a treasury');
    const gov = useRegimeStore.getState().regimes.VEN?.since; ok(go('coup', 'COL', 'VEN'), 'officers are ready'); play(0.15); ok(useRegimeStore.getState().regimes.VEN?.since !== gov && useRegimeStore.getState().regimes.VEN?.came === 'coup', `a coup happens (${useRegimeStore.getState().regimes.VEN?.came})`);
    ok(Object.keys(MOVES).length === 7 && Array.isArray(ideas()), 'and what stands ready is looked for in the world as it is'); useGreatMoves.setState({ list: [] }); useSimStore.setState({ gameHours: 168 * 5 }); ok(dreamUp(168 * 5) === null, 'none in the first weeks');
  });
}
