/** Slices D1 (the combat dictionary) and S1 (seeded luck, unit state, competence, the war ledger). Registered from run.ts like devChecks. */
import { existsSync, readFileSync } from 'node:fs';
import { SPEED, HOP_COST, HOP_LINK, ZONE_CAP, LETHALITY, SUPPLY, LUCK, COMPETENCE, SKILLS, SKILL_LABELS, SKILLS_OF, MORALE, CALIBRATION, SEASON_MOVE } from '@/config/combatDictionary';
import { TERRAINS } from '@/config/terrain';
import { COMBAT } from '@/config/combat';
import { SPECS } from '@/config/unitSpecs';
import { MODELS } from '@/config/models';
import { UNIT_TYPES } from '@/config/units';
import { roll, swing, upset, upsetEligible, factorsNeeded, capFactor, engagementSeed } from '@/sim/luck';
import { skillOf, competenceOf, fireFactor, moraleHold, learn, ageYears, wearOf, moraleOf, skillsFor } from '@/sim/competence';
import { useWarLedger, scoreOf } from '@/store/warLedger';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { formingUnit } from '@/store/recruit';
import { combatDictionaryMarkdown } from './combatDoc';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { buildingCost } from '@/sim/buildings';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { priceOf } from '@/store/recruit';
import { caseOf, theirRate } from '@/store/dealCase';
import { legHours } from '@/sim/movement';
import { dayOfBattle, type Fighter } from '@/sim/combat';
import { type UnitType } from '@/config/units';
import { neighbours } from '@/sim/graph';
import { hopCost, stackSpeed, effectiveSpeed, turnsFor, advance, hunger, carriedAfter, abroadBag, collapseTurns, catchChance, caught, arrivesIn, refusal, seasonOf, type Hop } from '@/sim/zoneMove';

interface Harness {
  run: (name: string, fn: () => void) => void;
  ok: (cond: boolean, what: string) => void;
  freshCampaign: (id: string) => void;
  playCampaign: (years: number) => unknown;
}

const WORDS = /[a-z][A-Z]|_|\b(undefined|NaN)\b|\[object|\b[A-Z]{3}-\d\d\b/;
const specOfCode = (c: string) => SPECS.find((s) => s.code === c)!;

export function combatChecks({ run, ok, freshCampaign, playCampaign }: Harness) {
  run('combat dictionary: every live model has a speed in zones a turn, and the speeds keep the order the spec gives', () => {
    const missing = SPECS.filter((s) => !Number.isInteger(s.speed) || s.speed < 1 || SPEED[s.code] === undefined);
    ok(missing.length === 0, `all ${SPECS.length} live models have a whole speed (${missing.map((m) => m.code).join(' ') || 'none missing'})`);
    const by = (mob: string[]) => SPECS.filter((s) => mob.includes(s.mob));
    ok(['INF-01', 'INF-05', 'INF-03', 'INF-04'].every((c) => specOfCode(c).speed === CALIBRATION.foot), `foot brigades move ${CALIBRATION.foot} zones a turn`);
    const mech = ['ARM-01', 'ARM-02', 'ARM-03', 'FUT-01', 'VEH-02', 'FUT-03'].map(specOfCode);
    ok(mech.every((s) => s.speed >= CALIBRATION.mechanised[0] && s.speed <= CALIBRATION.mechanised[1]), 'every tank and mechanised carrier moves 4 to 5');
    ok(specOfCode('VEH-02').speed > specOfCode('ARM-02').speed, 'a wheeled carrier outruns a tracked tank');
    ok(specOfCode('FIR-01').speed === CALIBRATION.towed && specOfCode('FIR-02').speed === CALIBRATION.selfPropelled && specOfCode('ADA-01').speed === CALIBRATION.selfPropelled, 'towed guns 2, self-propelled and rocket artillery 3');
    ok(specOfCode('HEL-01').speed === CALIBRATION.helicopter, 'helicopters 8');
    const surface = by(['ship']).filter((s) => s.code !== 'NAV-03');
    ok(surface.every((s) => s.speed >= CALIBRATION.surfaceShips[0] && s.speed <= CALIBRATION.surfaceShips[1]) && specOfCode('NAV-03').speed >= CALIBRATION.carriers[0] && specOfCode('NAV-03').speed <= CALIBRATION.carriers[1], 'surface ships 4 to 8, the carrier 4 to 5');
    ok(by(['sub']).every((s) => s.speed >= CALIBRATION.submarines[0] && s.speed <= CALIBRATION.submarines[1]), 'submarines 3 to 6');
    ok(specOfCode('NAV-02').speed > specOfCode('NAV-03').speed, 'a destroyer outruns a carrier');
    ok(by(['air']).every((s) => s.speed > specOfCode('HEL-01').speed - 1), 'aircraft rebase faster than anything on the ground');
  });

  run('combat dictionary: ground, zones, lethality, supply, luck and competence stay inside the rules', () => {
    ok(TERRAINS.every((t) => HOP_COST[t] >= 1), 'every ground costs at least one hop');
    ok(HOP_COST.GRASSLAND === 1 && HOP_COST.HILLS === 1.5 && HOP_COST.FOREST === 1.5 && HOP_COST.DESERT === 1.25 && HOP_COST.TUNDRA === 1.4 && HOP_COST.MOUNTAINS === 2 && HOP_COST.RAINFOREST === 2 && HOP_COST.SWAMP === 2, 'hop costs are the spec: open 1, hills and forest 1.5, desert 1.25, snow 1.4, mountain, jungle and swamp 2');
    ok(HOP_LINK.rail < HOP_LINK.road && HOP_LINK.road < 1 && HOP_LINK.road === 0.67 && HOP_LINK.rail === 0.5, 'a road leaves 0.67 and a railway 0.5 of the cost');
    ok(ZONE_CAP === 3, 'a zone holds three units of a country, in peace and in battle (owner, December 2026)');
    // lethality: the engine's own daily loss for an even fight is inside the owner's band; a breakthrough is worse
    ok(COMBAT.dailyLoss >= LETHALITY.fairPerDay[0] && COMBAT.dailyLoss <= LETHALITY.fairPerDay[1], `an even fight costs each side ${COMBAT.dailyLoss * 100}% a day, inside ${LETHALITY.fairPerDay[0] * 100}% to ${LETHALITY.fairPerDay[1] * 100}%`);
    ok(LETHALITY.breakthrough >= 0.1 && LETHALITY.breakthrough > LETHALITY.fairPerDay[1] && LETHALITY.surviveShare >= 0.8, 'a breakthrough costs 10% or more a day, and most units survive a battle');
    // supply: ammunition first, mechanised faster than foot, collapse in a few turns
    ok(SUPPLY.ammoTurns < SUPPLY.carries, 'ammunition runs out before fuel, food or anything else carried');
    ok(SUPPLY.bleedPerTurn.tracked > SUPPLY.bleedPerTurn.foot && SUPPLY.bleedPerTurn.wheeled > SUPPLY.bleedPerTurn.foot, 'mechanised bleeds faster than foot');
    const collapse = Math.ceil((MORALE.full - MORALE.rout) / SUPPLY.moraleLossPerTurn);
    ok(collapse >= SUPPLY.collapseTurns[0] && collapse <= SUPPLY.collapseTurns[1], `a push out of supply routs in ${collapse} turns: a few, never one`);
    ok(SUPPLY.reach.base >= SUPPLY.reach.depot && SUPPLY.reach.port >= SUPPLY.reach.base && SUPPLY.reach.airhead <= SUPPLY.reach.depot, 'reach in zones: a port farthest, an airhead least');
    // seasons
    ok(Object.values(SEASON_MOVE).every((s) => s.snow >= 1 && s.mud >= 1 && s.desert >= 1 && s.other >= 1) && SEASON_MOVE.winter.snow > SEASON_MOVE.summer.snow && SEASON_MOVE.spring.mud > SEASON_MOVE.summer.mud, 'weather only slows (never speeds), winter snow and spring mud most');
    // luck and competence scales
    ok(LUCK.upsetRate === 0.01 && LUCK.maxSwing <= 0.2 && LUCK.swing < LUCK.maxSwing && LUCK.singleFactorCap <= 0.25, 'luck: an upset is 1 in 100, a day swings at most 20%, one cause at most 25%');
    ok(fireFactor(COMPETENCE.start) === 1 && fireFactor(100) === 1 + COMPETENCE.fireSpread && fireFactor(0) === 1 - COMPETENCE.fireSpread && fireFactor(70) > fireFactor(50), 'fire follows skill: 1 at the starting rating, more above, less below');
    ok(SKILLS.length === 13 && SKILLS.every((s) => SKILL_LABELS[s] && !WORDS.test(SKILL_LABELS[s])) && Object.values(SKILLS_OF).every((l) => l.every((s) => SKILLS.includes(s))), 'thirteen skills, each with a plain-words name');
    ok(Object.keys(SKILLS_OF).every((t) => t in UNIT_TYPES) && MODELS.length > 0, 'every kind that uses a skill is a real unit kind');
    // the generated document is the table
    const doc = readFileSync('../docs/COMBAT_DICTIONARY.md', 'utf8').replace(/\r\n/g, '\n');
    ok(doc === combatDictionaryMarkdown(), 'docs/COMBAT_DICTIONARY.md is the table as it stands (node scripts/combat-dict.mjs rewrites it)');
    ok(!WORDS.test(doc.replace(/`[^`]*`/g, '').replace(/\|[ -]*\|/g, '').split('\n').filter((l) => !l.startsWith('# ')).join('\n').replace(/[A-Z]{3}-\d\d/g, '')), 'and its sentences name no id or code');
  });

  run('seeded luck: same seed same result, independent draws, bounded swing, upsets one in a hundred and only when the factors line up', () => {
    ok(roll('a|b|1') === roll('a|b|1') && roll('a|b|1') !== roll('a|b|2') && roll('a|b|1') !== roll('a|c|1'), 'the same engagement and day always draw the same; another battle or day draws another');
    let sum = 0; const N = 100000;
    for (let i = 0; i < N; i++) sum += roll(engagementSeed(7, 'b1', i));
    ok(Math.abs(sum / N - 0.5) < 0.005, `draws are uniform (mean ${(sum / N).toFixed(4)})`);
    let lo = 9, hi = -9, mid = 0;
    for (let i = 0; i < 20000; i++) { const s = swing(`x|${i}`, 0), w = swing(`y|${i}`, 6); lo = Math.min(lo, s, w); hi = Math.max(hi, s, w); mid += s; }
    ok(lo >= 1 - LUCK.maxSwing - 1e-9 && hi <= 1 + LUCK.maxSwing + 1e-9 && Math.abs(mid / 20000 - 1) < 0.005, `a day's swing stays inside ±${LUCK.maxSwing * 100}% (${lo.toFixed(3)} to ${hi.toFixed(3)})`);
    const spread = (u: number) => { let m = 0; for (let i = 0; i < 4000; i++) m = Math.max(m, Math.abs(swing(`z|${i}`, u) - 1)); return m; };
    ok(spread(5) > spread(0), 'the swing is wider the more uncertain the fight');
    ok(factorsNeeded(2) === 3 && factorsNeeded(1) === 2 && !upsetEligible(2, ['a', 'b']) && upsetEligible(2, ['a', 'b', 'c']) && !upsetEligible(2, ['a', 'a', 'a']), 'a two-generation gap needs three different factors lined up; repeating one counts once');
    let never = 0;
    for (let i = 0; i < 50000; i++) if (upset(`n|${i}`, 2, ['competence', 'exercises']).happens) never++;
    ok(never === 0, 'with too few factors no upset ever happens');
    const draws: boolean[] = [];
    for (let i = 0; i < 200000; i++) draws.push(upset(`u|${i}`, 2, ['competence', 'terrain', 'surprise']).happens);
    const n = draws.filter(Boolean).length, rate = n / draws.length;
    ok(rate > 0.008 && rate < 0.012, `eligible engagements end in an upset ${(rate * 100).toFixed(2)}% of the time (one in a hundred)`);
    let pairs = 0, prev = 0, run = 0, longest = 0;
    for (const d of draws) { if (d && prev) pairs++; prev = d ? 1 : 0; run = d ? 0 : run + 1; longest = Math.max(longest, run); }
    ok(pairs > 0 && longest > 300, `nothing is smoothed: upsets come back to back (${pairs} pairs) and a stretch of ${longest} engagements has none`);
    const afterUpset = pairs / Math.max(1, n);
    ok(Math.abs(afterUpset - rate) < 0.01, `and each draw is independent (an upset follows an upset ${(afterUpset * 100).toFixed(1)}% of the time)`);
    ok(capFactor(0.9) === LUCK.singleFactorCap && capFactor(-0.9) === -LUCK.singleFactorCap && capFactor(0.1) === 0.1, 'no single cause is worth more than a quarter');
    const same = Array.from({ length: 50 }, (_, i) => upset(`r|${i}`, 3, ['a', 'b', 'c', 'd']).happens).join('');
    ok(same === Array.from({ length: 50 }, (_, i) => upset(`r|${i}`, 3, ['a', 'b', 'c', 'd']).happens).join(''), 'a replay gives the same upsets (reload determinism)');
  });

  run('competence and unit state: skills are per skill, learnt in battle, faded unused, and move fire and morale; units carry age, wear and morale', () => {
    freshCampaign('IND');
    const inf = { type: 'INFANTRY', skills: undefined, skillsAt: undefined } as never;
    ok(skillsFor('INFANTRY').length > 0 && skillsFor('FIGHTER').includes('airToAir') && !skillsFor('FIGHTER').includes('siege'), 'a unit uses the skills its kind needs');
    ok(skillOf(inf, 'assault', 0) === COMPETENCE.start, `a new unit starts at ${COMPETENCE.start} in each skill`);
    const t0 = 1000;
    const a = learn(inf, ['assault'], 10, t0);
    ok(a.skills.assault === COMPETENCE.start + 10 && a.skills.defence === COMPETENCE.start, 'battle teaches only the skills it used');
    const u2 = { type: 'INFANTRY', ...a } as never;
    const later = skillOf(u2, 'assault', t0 + 7 * 24 * 52);
    ok(later < COMPETENCE.start + 10 && later > COMPETENCE.floor, `a year unused fades it (${later.toFixed(1)}), but not below the floor of ${COMPETENCE.floor}`);
    ok(skillOf({ type: 'INFANTRY', skills: { assault: 100 }, skillsAt: 0 } as never, 'assault', 7 * 24 * 5000) >= COMPETENCE.floor, 'it never fades below the floor');
    ok(learn({ type: 'INFANTRY', skills: { assault: 99 }, skillsAt: 0 } as never, ['assault'], 5, 0).skills.assault === 100, 'a skill tops out at 100');
    ok(competenceOf(u2, t0) > competenceOf(inf, t0) && moraleHold(100) > moraleHold(0) && fireFactor(skillOf(u2, 'assault', t0)) > 1, 'a veteran fires harder and holds longer than a green unit');
    // age, wear, morale
    ok(ageYears({ born: undefined }, 0) === 8 && ageYears({ born: 0 }, 360 * 24 * 2) === 2, 'a unit with no birthday counts as 8 years old; a raised unit is born on its day');
    ok(wearOf({ type: 'INFANTRY', born: 0, wear: 0 }, 360 * 24 * 10) > wearOf({ type: 'INFANTRY', born: 0, wear: 0 }, 0) && wearOf({ type: 'INFANTRY', born: 0, wear: 0.5 }, 0) === 0.5, 'wear grows with age and with the fighting');
    ok(moraleOf({}, 0) === MORALE.full && moraleOf({ morale: 40, moraleAt: 0 }, 7 * 24, MORALE.restPerTurn) === 50 && moraleOf({ morale: 95, moraleAt: 0 }, 7 * 24 * 5, MORALE.restPerTurn) === MORALE.full, 'morale starts full, is regained at rest, and never passes full');
    // a unit raised in the campaign is born on the day
    ok(formingUnit('IND', 'INFANTRY', undefined, 1, 2, 24 * 50, []).born === 24 * 50, 'a unit raised in the campaign carries its birth day');
  });

  run('combat dictionary: measured rules (a fair fight, a breakthrough, a two-generation gap, no unit that beats every other)', () => {
    const f = (id: string, type: UnitType, power = 1): Fighter => ({ id, type, power });
    for (const t of ['INFANTRY', 'MECHANISED', 'ARMOURED'] as UnitType[]) {
      const d = dayOfBattle([f('a', t), f('a2', t)], [f('d', t), f('d2', t)], 'OPEN', 0);
      const mean = (d.attackerLoss + d.defenderLoss) / 2;
      ok(mean >= CALIBRATION.fairMean[0] && mean <= CALIBRATION.fairMean[1] && Math.min(d.attackerLoss, d.defenderLoss) >= CALIBRATION.fairEach[0] && Math.max(d.attackerLoss, d.defenderLoss) <= CALIBRATION.fairEach[1], `a fair fight of ${t.toLowerCase()} in the open costs ${(d.attackerLoss * 100).toFixed(1)}% and ${(d.defenderLoss * 100).toFixed(1)}% a day`);
    }
    const big = dayOfBattle([f('a', 'ARMOURED'), f('b', 'ARMOURED'), f('c', 'ARMOURED')], [f('d', 'INFANTRY')], 'OPEN', 0);
    ok(big.defenderLoss >= CALIBRATION.breakthrough, `a decisive breakthrough costs the beaten side ${(big.defenderLoss * 100).toFixed(0)}% in a day`);
    // a fight to the break, seeded: true if the attacker wins; returns the winner's remaining share too
    const fight = (t: UnitType, pa: number, pd: number, terr: 'OPEN' | 'URBAN' | 'MOUNTAIN', k: number) => {
      let a = [0, 1, 2].map((i) => f(`a${i}`, t, pa)), d = [0, 1, 2].map((i) => f(`d${i}`, t, pd));
      const s0a = pa * 3, s0d = pd * 3;
      for (let day = 1; day <= 40; day++) {
        const r = dayOfBattle(a, d, terr, 0, [], [], 1, 1, undefined, { attackerFire: swing(`k${k}|${day}|a`, 0), defenderFire: swing(`k${k}|${day}|d`, 0) });
        a = a.map((x) => ({ ...x, power: x.power * (1 - (r.lossBy.get(x.id) ?? 0)) })); d = d.map((x) => ({ ...x, power: x.power * (1 - (r.lossBy.get(x.id) ?? 0)) }));
        const sa = a.reduce((m, x) => m + x.power, 0) / s0a, sd = d.reduce((m, x) => m + x.power, 0) / s0d;
        if (sa < 0.5 || sd < 0.5) return { attackerWins: sa > sd, keeps: Math.max(sa, sd) };
      }
      const sa = a.reduce((m, x) => m + x.power, 0) / s0a, sd = d.reduce((m, x) => m + x.power, 0) / s0d;
      return { attackerWins: sa > sd, keeps: Math.max(sa, sd) };
    };
    let worst = 100, keepsMin = 1;
    for (const t of ['INFANTRY', 'ARMOURED'] as UnitType[]) for (const terr of ['OPEN', 'URBAN', 'MOUNTAIN'] as const) {
      let up = 0, down = 0;
      for (let k = 0; k < 100; k++) { const x = fight(t, 1.3, 0.6, terr, k), y = fight(t, 0.6, 1.3, terr, k); if (x.attackerWins) up++; if (!y.attackerWins) down++; keepsMin = Math.min(keepsMin, x.keeps, y.keeps); }
      worst = Math.min(worst, up, down);
    }
    ok(worst >= CALIBRATION.gapWins, `a side two generations ahead wins ${worst} of 100 engagements at the least, attacking or defending, in the open, a city and the mountains`);
    ok(keepsMin >= CALIBRATION.winnerKeeps, `most units survive a battle: the winner keeps ${(keepsMin * 100).toFixed(0)}% at the least`);
    // rock, paper, scissors: no kind beats every other kind in every ground
    const kinds: UnitType[] = ['INFANTRY', 'MECHANISED', 'ARMOURED', 'AIRBORNE'];
    const edge = (x: UnitType, y: UnitType, terr: 'OPEN' | 'URBAN' | 'MOUNTAIN' | 'JUNGLE') => { const d = dayOfBattle([f('a', x)], [f('d', y)], terr, 0); return d.defenderLoss / Math.max(1e-9, d.attackerLoss); };
    const dominates = kinds.filter((x) => kinds.filter((y) => y !== x).every((y) => (['OPEN', 'URBAN', 'MOUNTAIN', 'JUNGLE'] as const).every((g) => edge(x, y, g) > edge(y, x, g))));
    ok(dominates.length === 0, `no kind of brigade beats every other in every ground (${dominates.join(', ') || 'none does'})`);
    ok(kinds.every((x) => kinds.some((y) => y !== x && (['OPEN', 'URBAN', 'MOUNTAIN', 'JUNGLE'] as const).some((g) => edge(y, x, g) > edge(x, y, g)))), 'every kind has something that beats it somewhere');
    const collapse = collapseTurns();
    ok(collapse >= SUPPLY.collapseTurns[0] && collapse <= SUPPLY.collapseTurns[1], `a deep push out of supply collapses in ${collapse} turns: a few, never one`);
  });

  run('movement in zones: the running engine takes a leg in turns of zone hops (S2 engine)', () => {
    const w = useWorldStore.getState();
    const land = [...w.provinces.values()].filter((p) => !p.isSea);
    let flat: [number, number] | null = null, hill: [number, number] | null = null;
    for (const p of land) for (const q of neighbours(p.id)) { const t = w.provinces.get(q)?.data.terrain; if (!flat && t === 'GRASSLAND') flat = [p.id, q]; if (!hill && t === 'MOUNTAINS') hill = [p.id, q]; }
    ok(!!flat && !!hill, 'the map has open ground and mountains to compare');
    const turns = (t: 'INFANTRY' | 'ARMOURED', a: number, b: number) => legHours(t, a, b) / (7 * 24);
    ok(turns('ARMOURED', flat![0], flat![1]) < turns('INFANTRY', flat![0], flat![1]), 'armour (four zones a turn) crosses a province in fewer turns than infantry (two)');
    const per = (t: 'INFANTRY', pair: [number, number]) => legHours(t, pair[0], pair[1]) / 24;
    ok(Number.isFinite(per('INFANTRY', flat!)) && per('INFANTRY', flat!) > 1, 'a leg is counted in turns of a week, not the old hundred kilometres a day');
    const pairs = land.slice(0, 400).flatMap((p) => [...neighbours(p.id)].filter((q) => w.provinces.get(q) && !w.provinces.get(q)!.isSea).map((q) => [p.id, q] as const));
    const mean = pairs.reduce((n, [a, b]) => n + legHours('INFANTRY', a, b) / (7 * 24), 0) / pairs.length;
    ok(mean > 0.2 && mean < 8, `a foot brigade takes ${mean.toFixed(1)} turns to cross a neighbouring province on average (a province is a few zones wide)`);
  });

  run('movement in zones: hop costs, speed and carry-over, supply reach and attrition, slipping through a screen, and plain refusals (S2 rules)', () => {
    ok(hopCost({ terrain: 'GRASSLAND' }) === 1 && hopCost({ terrain: 'MOUNTAINS' }) === 2 && hopCost({ terrain: 'HILLS' }) === 1.5, 'open ground costs a hop, mountains two, hills one and a half');
    ok(Math.abs(hopCost({ terrain: 'HILLS', road: true }) - 1.5 * 0.67) < 1e-9 && Math.abs(hopCost({ terrain: 'HILLS', rail: true }) - 0.75) < 1e-9, 'a road leaves two thirds of the cost, a railway half');
    ok(hopCost({ terrain: 'GRASSLAND', river: true }) === 2 && hopCost({ terrain: 'GRASSLAND', river: true, road: true }) === 0.67, 'a river with no bridge costs a hop more; a road crosses on its bridge');
    ok(hopCost({ terrain: 'GRASSLAND' }, 'spring') > hopCost({ terrain: 'GRASSLAND' }, 'summer') && hopCost({ terrain: 'POLAR' }, 'winter') > hopCost({ terrain: 'POLAR' }, 'summer') && hopCost({ terrain: 'DESERT' }, 'summer') > hopCost({ terrain: 'DESERT' }, 'winter'), 'spring mud, winter snow and summer desert heat slow a hop');
    ok(seasonOf(50, 0) === 'winter' && seasonOf(-30, 0) === 'summer' && seasonOf(50, 24 * 200) === 'summer' && seasonOf(-30, 24 * 200) === 'winter', 'the south has the north\'s seasons turned round');
    ok(stackSpeed([4, 2, 5]) === 2 && stackSpeed([]) === 0, 'a stack moves at its slowest unit');
    ok(effectiveSpeed(4, 0.4, true) < 4 && effectiveSpeed(4, 1, false) < 4 && effectiveSpeed(4, 1, true) === 4, 'below half strength or out of supply a unit is slower');
    const open = (n: number): Hop[] => Array.from({ length: n }, () => ({ terrain: 'GRASSLAND' as const }));
    ok(turnsFor(open(4), 4).turns === 1 && turnsFor(open(5), 4).turns === 2 && turnsFor(open(5), 2).turns === 3 && turnsFor([], 4).turns === 0, 'four open hops take a tank a turn; five take two; foot take three');
    const hills: Hop[] = Array.from({ length: 3 }, () => ({ terrain: 'HILLS' as const }));
    const a1 = advance(hills, 4, 0), a2 = advance(hills.slice(a1.hops), 4, a1.carry);
    ok(a1.hops === 2 && Math.abs(a1.carry - 1) < 1e-9 && a2.hops === 1, 'leftover movement carries over to the next turn');
    // supply
    let food: number | undefined; for (let d = 0; d < 27; d++) food = carriedAfter(food, 1, false);
    ok(food! > 0 && carriedAfter(food, 1, false) === 0 && carriedAfter(food, 1, true) === undefined, 'cut off, a brigade lives four turns on what it carries, to the day; fed again it is full');
    ok(hunger('foot', 0).morale === 0 && hunger('foot', 1).morale > 0 && hunger('foot', 1).bleed === 0 && hunger('foot', 2).bleed === 0 && hunger('foot', 3).bleed > 0 && hunger('tracked', 3).bleed > hunger('foot', 3).bleed, 'hungry it loses morale from the first turn and strength from the third, tanks faster than foot');
    ok(abroadBag('tracked', 1, 0).OIL > 5 * abroadBag('foot', 1, 0).OIL && abroadBag('foot', 1, 6).FOOD > abroadBag('foot', 1, 0).FOOD && abroadBag('foot', 1, 999).FOOD <= 3 * abroadBag('foot', 1, 0).FOOD + 1e-9 && abroadBag('foot', 0.5, 0).FOOD === abroadBag('foot', 1, 0).FOOD / 2, 'in enemy land it takes food and oil by its size, more the farther it is from home, up to three times');
    ok(collapseTurns() >= 3 && collapseTurns() <= 8, `a deep push collapses in ${collapseTurns()} turns`);
    // contact
    const base = { strength: 2, recon: 0.3, air: 0.2, speed: 4, stealth: 0.2, cover: 0.5, fog: 0.5 };
    ok(catchChance({ ...base, strength: 4 }) > catchChance(base) && catchChance({ ...base, recon: 0.9 }) > catchChance(base) && catchChance({ ...base, air: 0.9 }) > catchChance(base), 'a stronger screen, better reconnaissance and air cover catch more raiders');
    ok(catchChance({ ...base, speed: 8 }) < catchChance(base) && catchChance({ ...base, stealth: 0.9 }) < catchChance(base) && catchChance({ ...base, cover: 1 }) > catchChance({ ...base, cover: 0 }) && catchChance({ ...base, fog: 1 }) < catchChance({ ...base, fog: 0 }), 'a fast or stealthy raider slips through more, forest and hills help the screen, fog helps the raider');
    ok(catchChance({ ...base, strength: 0 }) >= 0.02 && catchChance({ ...base, strength: 99, recon: 1, air: 1, cover: 1, fog: 0, stealth: 0, speed: 1 }) <= 0.95, 'the chance is never certain either way');
    const hit = Array.from({ length: 4000 }, (_, i) => caught(`r|${i}`, base)).filter(Boolean).length / 4000;
    ok(Math.abs(hit - catchChance(base)) < 0.03 && caught('r|7', base) === caught('r|7', base), `the seeded draw follows the chance (${(hit * 100).toFixed(0)}% against ${(catchChance(base) * 100).toFixed(0)}%) and repeats`);
    // words
    const words = [arrivesIn(1), arrivesIn(3), arrivesIn(Infinity), refusal('noRoute', 'Karachi'), refusal('outOfSupply'), refusal('noBerth', 'Mumbai'), refusal('outOfRange'), refusal('atWar', 'Brazil'), refusal('beyondZone', '3')].join(' ');
    ok(arrivesIn(1) === 'arrives next turn' && arrivesIn(3) === 'arrives in 3 turns' && !WORDS.test(words) && !/ km|\bdays?\b/.test(words) && /Pick|filled up|Wait/.test(words), 'refusals and arrival times are plain words: turns and places, never kilometres or days, each with what to do instead');
  });

  run('difficulty: one set of rules for every country: an AI nation pays, fights and fears as we do, and luck keeps its bound', () => {
    freshCampaign('IND'); const w = useWorldStore.getState().provinces, all = [...w.values()].filter((p) => !p.isSea), mine = all.find((p) => p.nationId === 'IND')!;
    const def = BUILDING_BY_CODE.get('CIV-01')!, asOurs = buildingCost(def, mine), asTheirs = priceOf('FRA', 'INFANTRY'), ours = priceOf('IND', 'INFANTRY');
    freshCampaign('FRA'); ok(Math.abs(buildingCost(def, mine) / asOurs - 1) < 1e-9, 'a hospital in India costs the same whether India is ours or not'); ok(Math.abs(priceOf('FRA', 'INFANTRY') / asTheirs - 1) < 1e-9 && Math.abs(priceOf('IND', 'INFANTRY') / ours - 1) < 1e-9, 'and so does a brigade');
    ok(skillOf({ type: 'INFANTRY', nation: 'FRA' }, 'assault', 0) >= 0 && !existsSync('src/config/difficulty.ts') && !existsSync('../docs/DIFFICULTY.md'), 'the table of levels is gone');
    let m = 0, up = 0; for (let i = 0; i < 3000; i++) m = Math.max(m, Math.abs(swing(`d|${i}`, 2) - 1)); ok(m > 0 && m <= LUCK.maxSwing + 1e-9, 'a day swings, never past the bound');
    for (let i = 0; i < 100000; i++) if (upset(`h|${i}`, 2, ['a', 'b', 'c']).happens) up++; ok(up > 800 && up < 1200, `upsets stay one in a hundred (${up / 1000}%)`);
    freshCampaign('IND');
  });

  run('war ledger: a war opens a record, scores come in by cause, exhaustion is copied, it closes with the war, and it reloads the same', () => {
    freshCampaign('IND');
    const d = useDiplomacyStore.getState();
    d.addCasusBelli('IND', 'PAK', 'testing');
    d.act('declare_war', 'PAK');
    const key = Object.keys(useDiplomacyStore.getState().wars)[0];
    ok(!!key, 'a war is declared');
    useWarLedger.getState().sync(24);
    const r = useWarLedger.getState().wars[key];
    ok(!!r && r.attacker === 'IND' && r.defender === 'PAK' && r.ceasefire === 'none' && r.endedAt === undefined, 'the ledger opened a record for it, with its sides');
    const L = useWarLedger.getState();
    L.addScore(key, 'attacker', 'battle', 10); L.addScore(key, 'attacker', 'zone', 5); L.addScore(key, 'defender', 'siege', 7); L.addAim(key, 'attacker', 'the northern provinces'); L.addAim(key, 'attacker', 'the northern provinces');
    const s = useWarLedger.getState().wars[key];
    ok(scoreOf(s, 'attacker') === 15 && scoreOf(s, 'defender') === 7 && s.score.attacker.battle === 10 && s.aims.attacker.filter((x) => x === 'the northern provinces').length === 1, `score is kept by cause (battle, zone, siege...), and a stated aim is recorded once: ${JSON.stringify([s.score, s.aims])}`);
    useDiplomacyStore.setState((st) => ({ wars: { ...st.wars, [key]: { ...st.wars[key], attackerExhaustion: 0.3, defenderExhaustion: 0.6 } } }));
    useWarLedger.getState().sync(48);
    ok(useWarLedger.getState().wars[key].exhaustion.attacker === 0.3 && useWarLedger.getState().wars[key].exhaustion.defender === 0.6, 'exhaustion of each side is copied from the war each day');
    const saved = JSON.stringify(useWarLedger.getState().wars);
    useWarLedger.setState({ wars: {} }); useWarLedger.setState({ wars: JSON.parse(saved) });
    ok(JSON.stringify(useWarLedger.getState().wars) === saved, 'a save and reload keeps the record');
    useDiplomacyStore.setState((st) => { const w = { ...st.wars }; delete w[key]; return { wars: w }; });
    useWarLedger.getState().sync(72);
    const closed = useWarLedger.getState().wars[key];
    ok(closed.endedAt === 72 && scoreOf(closed, 'attacker') === 15, 'when the war ends the record closes and keeps its score');
    useWarLedger.getState().addScore(key, 'attacker', 'battle', 99);
    ok(scoreOf(useWarLedger.getState().wars[key], 'attacker') === 15, 'a closed war takes no more score');
    void playCampaign;
  });
}
