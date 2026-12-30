/** Training (slice S9; war spec 1, 12.5, 13, 21.5, 22.3, 22.4): exercises, national doctrine, generals. Registered from run.ts. */
import { COMMANDERS, COMMANDER_SKILLS, COMPETENCE, DOCTRINES, DOCTRINE_CHANGE, DOCTRINE_IDS, DOCTRINE_OF, DRILL, DRILL_AI, DRILL_FRIENDS, MORALE, SKILLS_OF, type DoctrineId, type Skill } from '@/config/combatDictionary';
import { VERBS } from '@/config/diplomacyDictionary';
import { ORDER } from '@/config/dealsDictionary';
import { MODELS, modelByCode } from '@/config/models';
import { commandCombat, commandSkill, commandSteadies } from '@/sim/commandChannel';
import { fireFactor, learn, learntOf, skillOf, skillsFor } from '@/sim/competence';
import { neighbours } from '@/sim/graph';
import { genTier } from '@/sim/deals';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { captureCampaign } from '@/lib/saveSlots';
import { flushDeferred } from '@/lib/deferredStorage';
import { aiMoney } from '@/store/aiTreasury';
import { assignCommander, commandOf, commanderFor, effectFor, leaderOf, publishCommanders, resetCommand } from '@/store/command';
import { caseOf } from '@/store/dealCase';
import { quoteDeal } from '@/store/dealDesk';
import { fillOf } from '@/store/dealItems';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { landWarDay } from '@/store/landWar';
import { useNotificationStore } from '@/store/notificationStore';
import { holderOf, usePeopleStore } from '@/store/peopleStore';
import { dismiss, personalitiesOf } from '@/store/peopleViews';
import { prestigeOf } from '@/store/prestige';
import { useTimeline } from '@/store/timeline';
import { trustOf } from '@/store/reputation';
import { useSimStore } from '@/store/simStore';
import { stockOf } from '@/store/stockpiles';
import { adoptDoctrine, aiDrillMonth, doctrineCost, doctrineOf, drillBag, drillCost, drillPrice, drillWatchers, drillWhyNot, finishDrills, freshlyDrilled, generalsFought, resetTraining, skillLines, teachable, trainedWith, unsureOf, useTraining, winsOf, wonBy } from '@/store/training';
import { controllerOf, mapEnemies, useUnitStore } from '@/store/unitStore';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\bdays?\b|\bkm\b|\b[A-Z]{2,4}-\d\d\b/;
const TURN = 7 * 24;

export function trainingChecks({ run, ok, freshCampaign, play }: Kit) {
  const U = () => useUnitStore.getState(), D = () => useDiplomacyStore.getState(), hours = () => useSimStore.getState().gameHours;
  const unit = (id: string) => U().units.find((u) => u.id === id)!;
  const own = (n: string, d: string) => U().units.filter((u) => u.nation === n && domainOfType(u.type) === d && isActive(u));
  const put = (id: string, x: Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...x } : u)), rev: s.rev + 1 }));
  const later = (turns: number) => { const h = hours() + turns * TURN; useSimStore.setState({ gameHours: h }); finishDrills(h, (t) => said.push(t)); return h; };
  let said: string[] = [];
  const begin = (n = 'IND') => { freshCampaign(n); said = []; useSimStore.setState({ treasury: 5e11 }); useDiplomacyStore.setState((s) => ({ wars: {}, rev: s.rev + 1 })); };
  const near = (a: number, b: number, by = 1e-6) => Math.abs(a - b) <= by;

  run('training: 1. an exercise costs money, ammunition and fuel, takes the unit off the line for turns, and raises the one skill drilled', () => {
    begin();
    const u = own('IND', 'land').find((x) => x.type === 'ARMOURED' && !x.order)!, bag = drillBag(u), cost = drillCost(u, U().units);
    const cash = useSimStore.getState().treasury, ammo = stockOf('IND', 'AMMO'), oil = stockOf('IND', 'OIL');
    const r = U().exercise(u.id, undefined, 'armour');
    ok(r.ok, `it begins${r.ok ? '' : `: ${r.reason}`}`);
    ok(near(cash - useSimStore.getState().treasury, cost, 1) && cost > 0 && bag.AMMO! > 0 && bag.OIL! > 0 && near(ammo - stockOf('IND', 'AMMO'), bag.AMMO!) && near(oil - stockOf('IND', 'OIL'), bag.OIL!), `it costs ${drillPrice(u)}`);
    ok(!U().move(u.id, neighbours(u.location)[0]).ok && !U().exercise(u.id).ok, 'off the line: it takes no other order');
    later(DRILL.turns - 1); ok(unit(u.id).order?.kind === 'EXERCISE', 'still out a turn before the end');
    const h = later(1), v = unit(u.id), taught = COMPETENCE.perDrillTurn * DRILL.turns;
    ok(!v.order && near(learntOf(v, 'armour', h), COMPETENCE.start + taught), `back after ${DRILL.turns} turns, armour up ${taught}`);
    ok(skillsFor('ARMOURED').filter((s) => s !== 'armour').every((s) => learntOf(v, s, h) === COMPETENCE.start), 'and nothing else up');
    ok(fireFactor(skillOf(v, 'armour', h)) > fireFactor(skillOf(u, 'armour', h)) && said.some((t) => /manoeuvre 40 to 46/i.test(t)), `it fires harder for it, and we are told (${said[0]})`);
    ok(v.record.exercises === 1, 'it is on its record');
  });

  run('training: 2. fighting teaches more than drill, drill only so far, and the unit is asked for the weakest skill when we name none', () => {
    ok(COMPETENCE.perBattleDay * 7 > COMPETENCE.perDrillTurn * COMPETENCE.jointFactor && COMPETENCE.jointFactor > 1, 'a turn of battle teaches more than a turn of any drill; a drill with allies more than one alone');
    begin();
    const u = own('IND', 'land').find((x) => x.type === 'INFANTRY')!;
    put(u.id, { skills: { assault: 55, defence: 45, night: 60 }, skillsAt: hours() });
    ok(U().exercise(u.id).ok && (unit(u.id).order as { skill?: Skill }).skill === 'defence', 'its weakest skill is drilled');
    later(DRILL.turns);
    put(u.id, { skills: { assault: COMPETENCE.drillMost - 2, defence: 90, night: COMPETENCE.drillMost }, skillsAt: hours() });
    ok(/only fighting/.test(U().exercise(u.id, undefined, 'defence').reason ?? '') && /only fighting/.test(U().exercise(u.id, undefined, 'night').reason ?? ''), 'a veteran learns no more of it from drill');
    ok(U().exercise(u.id, undefined, 'assault').ok, 'what is below the ceiling can be drilled');
    const h = later(DRILL.turns); ok(near(learntOf(unit(u.id), 'assault', h), COMPETENCE.drillMost) && learntOf(unit(u.id), 'defence', h) > COMPETENCE.drillMost, `to ${COMPETENCE.drillMost} and no further; what fighting taught is kept`);
    put(u.id, { skills: { assault: 99, defence: 99, night: 99 }, skillsAt: hours() });
    ok(!U().exercise(u.id).ok && teachable(unit(u.id), hours()).length === 0, 'and a unit with nothing left to learn is told so');
  });

  run('training: 3. veterans fade without fighting, to what garrison life keeps up, and drilling one skill never leaves a unit worse than one that never drilled', () => {
    const vet = { type: 'INFANTRY', skills: { assault: 95, defence: 95, night: 95 }, skillsAt: 0 } as unknown as Unit;
    const at = (years: number) => learntOf(vet, 'assault', years * 52 * TURN);
    ok(at(1) < 95 && at(5) < at(1) && at(20) < at(5) && at(20) > COMPETENCE.start, `95 is ${at(1).toFixed(0)} after a quiet year, ${at(5).toFixed(0)} after five, ${at(20).toFixed(0)} after twenty`);
    const t = { type: 'INFANTRY', ...learn({ type: 'INFANTRY' } as never, ['assault'], 6, 0) } as unknown as Unit;
    ok(skillsFor('INFANTRY').every((s) => [0, 1, 10, 50].every((y) => learntOf(t, s, y * 52 * TURN) >= COMPETENCE.start)), 'a drilled unit left alone is never below a unit left alone');
  });

  run('training: 4. where and when: not cut off, not with the enemy next door, not under orders; in war behind the line it can; an attack or a recall ends it', () => {
    begin();
    D().addCasusBelli('IND', 'PAK', 'testing'); D().act('declare_war', 'PAK');
    U().ensureOrbat('PAK');
    const front = own('IND', 'land').find((u) => !u.order && neighbours(u.location).some((p) => mapEnemies('IND', controllerOf(p)))), land = own('IND', 'land').filter((u) => !u.order && skillsFor(u.type).length);
    const rear = land.find((u) => !drillWhyNot(u))!;
    ok(!!rear && U().exercise(rear.id).ok, 'a unit behind the line may drill in a war');
    const border = [...Array(20000).keys()].find((p) => controllerOf(p) === 'IND' && neighbours(p).some((q) => controllerOf(q) === 'PAK'))!, line = front ?? land.find((u) => u.id !== rear.id)!;
    put(line.id, { location: border, order: undefined });
    ok(/next door/.test(U().exercise(line.id).reason ?? ''), 'one that faces the enemy may not');
    const cut = land.find((u) => u.id !== rear.id && u.id !== line.id)!; put(cut.id, { supply: 0, order: undefined });
    ok(/cut off/.test(U().exercise(cut.id).reason ?? ''), 'nor one that is cut off');
    // the enemy comes upon it
    const foe = own('PAK', 'land').find((u) => u.type === 'INFANTRY')!;
    put(foe.id, { location: rear.location, supply: 1, order: undefined });
    const before = learntOf(rear, teachable(rear, hours())[0], hours());
    const h = hours() + 24; useSimStore.setState({ gameHours: h }); landWarDay(h);
    const now = unit(rear.id);
    ok(!!now && now.order?.kind !== 'EXERCISE' && now.record.exercises === 0 && before === COMPETENCE.start, 'attacked, it breaks off and has learnt nothing from the drill');
    begin();
    const v = own('IND', 'land').find((x) => x.type === 'INFANTRY')!; U().exercise(v.id); U().halt(v.id); later(DRILL.turns);
    ok(!unit(v.id).order && learntOf(unit(v.id), 'defence', hours()) === COMPETENCE.start, 'called off by us, the same');
  });

  run('training: 5. a joint exercise teaches more, brings regard, trust and prestige, and the rivals of both see a threat', () => {
    begin();
    const [a, b] = own('IND', 'land').filter((x) => x.type === 'INFANTRY'), p = U().exercisePartners().find((n) => drillWatchers('IND', n).length)!;
    const seer = drillWatchers('IND', p)[0], fame = prestigeOf(), op = D().opinionOf(p, 'IND'), tr = trustOf(p, 'IND'), sr = D().opinionOf(seer, 'IND'), joint = VERBS.joint_exercise;
    ok(U().exercise(a.id, p, 'defence').ok && U().exercise(b.id, undefined, 'defence').ok, 'one trains with a partner, one alone');
    const h = later(DRILL.turns);
    ok(near(learntOf(unit(a.id), 'defence', h) - COMPETENCE.start, (learntOf(unit(b.id), 'defence', h) - COMPETENCE.start) * COMPETENCE.jointFactor), `${COMPETENCE.jointFactor} times as much is learnt together`);
    ok(D().opinionOf(p, 'IND') > op + joint.regard! * 0.4 && trustOf(p, 'IND') > tr && prestigeOf() > fame, `regard ${op.toFixed(0)} to ${D().opinionOf(p, 'IND').toFixed(0)}, trust ${tr.toFixed(1)} to ${trustOf(p, 'IND').toFixed(1)}, prestige ${fame.toFixed(2)} to ${prestigeOf().toFixed(2)}`);
    ok(D().opinionOf(seer, 'IND') < sr, 'a rival thinks the less of us');
    const gain = D().opinionOf(p, 'IND') - op, o2 = D().opinionOf(p, 'IND');
    U().exercise(a.id, p, 'defence'); later(DRILL.turns);
    ok(D().opinionOf(p, 'IND') - o2 < gain, 'again at once it brings less: friendship cannot be drilled into being');
    const foe = [...D().wars ? ['PAK'] : []][0];
    ok(!U().exercise(b.id, foe).ok, 'a country that dislikes us will not train with us');
  });

  run('training: 6. those we have trained with sell us arms sooner and cheaper, and it fades', () => {
    begin();
    const p = 'FRA', code = MODELS.find((m) => genTier(m.gen) === 3 && m.type === 'FIGHTER')?.code ?? MODELS.find((m) => genTier(m.gen) === 3)!.code;
    U().ensureOrbat(p);
    const c0 = caseOf(p); if (typeof c0 === 'string') { ok(false, c0); return; }
    const before = fillOf(code, 1, c0).each;
    useTraining.setState({ joint: { [['FRA', 'IND'].sort().join('|')]: { n: DRILL.partnerFull, at: hours() } } });
    ok(trainedWith('IND', p) === 1 && trainedWith(p, 'IND') === 1, 'three exercises together are as good as it gets');
    const c1 = caseOf(p); if (typeof c1 === 'string') { ok(false, c1); return; }
    ok(c1.arms.regard === c1.close.regard + DRILL_FRIENDS.regard && c1.arms.tier >= c1.close.tier, 'they count us closer for arms, and for nothing else');
    ok(fillOf(code, 1, c1).each < before, `and take less over their own price (${modelByCode.get(code)!.name}: ${(before / 1e6).toFixed(0)} to ${(fillOf(code, 1, c1).each / 1e6).toFixed(0)} million; margin ${ORDER.margin[3]})`);
    // a country that just misses the line for a design is over it
    const need = 3, line = D().opinionOf(p, 'IND');
    D().applyDelta(p, 'IND', -(c1.close.regard - 50) - 4);
    const says = () => quoteDeal({ partner: p, turns: 1, give: [{ kind: 'money', amount: 4e10 }], get: [{ kind: 'units', code, count: 1 }] });
    const c2 = caseOf(p); if (typeof c2 === 'string') { ok(false, c2); return; }
    const open = says(), k = useTraining.getState().joint; resetTraining(); const shut = says(); useTraining.setState({ joint: k });
    ok(c2.close.tier < need && c2.arms.tier >= need && /must be close to us first/.test(shut.says) && !/must be close to us first/.test(open.says), `just short of close (${line.toFixed(0)} before): refused without the training, heard with it (${open.says})`);
    useSimStore.setState({ gameHours: hours() + DRILL.partnerHalfLife * TURN });
    ok(near(trainedWith('IND', p), 0.5, 0.01), `half of it is forgotten in ${DRILL.partnerHalfLife} turns`);
  });

  run('training: 7. doctrines: none is simply better, each helps some skills and costs others, and every country has one', () => {
    for (const id of DOCTRINE_IDS) {
      const v = Object.values(DOCTRINES[id].skills) as number[], up = v.filter((x) => x > 0).reduce((a, b) => a + b, 0), down = v.filter((x) => x < 0).reduce((a, b) => a + b, 0);
      ok(up === 30 && down === -15, `${DOCTRINES[id].name}: ${up} up, ${-down} down`);
      ok(DOCTRINE_IDS.every((o) => o === id || Object.keys(DOCTRINES[id].skills).concat(Object.keys(DOCTRINES[o].skills)).some((s) => ((DOCTRINES[o].skills as Partial<Record<Skill, number>>)[s as Skill] ?? 0) < ((DOCTRINES[id].skills as Partial<Record<Skill, number>>)[s as Skill] ?? 0))), 'and no other beats it in everything');
      ok(!WORDS.test(`${DOCTRINES[id].name} ${DOCTRINES[id].says}`), 'in plain words');
    }
    begin();
    const all = usePeopleStore.getState() && [...new Set(U().units.map((u) => u.nation))], n = new Map<DoctrineId, number>();
    for (const x of [...all, ...Object.keys(DOCTRINE_OF)]) { const d = doctrineOf(x); n.set(d.id, (n.get(d.id) ?? 0) + 1); ok(d.learnt === 1 && d.locked === 0, `${x} has ${d.id}`); }
    ok(n.size === DOCTRINE_IDS.length, `all six are in use (${[...n].map(([k, v]) => `${k} ${v}`).join(', ')})`);
  });

  run('training: 8. a doctrine changed: paid for, learnt over turns, uncertain meanwhile, and not changed again for a year', () => {
    begin();
    const tank = own('IND', 'land').find((x) => x.type === 'ARMOURED')!, inf = own('IND', 'land').find((x) => x.type === 'INFANTRY')!;
    ok(doctrineOf('IND').id === 'manoeuvre' && skillOf(tank, 'armour', hours()) === COMPETENCE.start + 12 + commandSkill(tank.id, 'armour') && skillOf(inf, 'defence', hours()) < COMPETENCE.start + 1, 'India trains for manoeuvre: tanks better, infantry worse at holding');
    const cash = useSimStore.getState().treasury, cost = doctrineCost('IND');
    ok(!adoptDoctrine('manoeuvre').ok && adoptDoctrine('depth').ok && near(cash - useSimStore.getState().treasury, cost, 1), 'it is paid for');
    const first = skillOf(inf, 'defence', hours()); ok(near(first, COMPETENCE.start) && unsureOf('IND') === 1 && unsureOf('PAK') === 0, 'at first nothing is learnt, and our fights are less certain');
    useSimStore.setState({ gameHours: hours() + (DOCTRINE_CHANGE.turns / 2) * TURN });
    ok(near(skillOf(inf, 'defence', hours()), COMPETENCE.start + 7, 0.01), 'half way, half of it');
    ok(/ask again in/.test(adoptDoctrine('sea').reason ?? '') && !WORDS.test(adoptDoctrine('sea').reason ?? ''), 'it cannot be changed again yet');
    useSimStore.setState({ gameHours: hours() + (DOCTRINE_CHANGE.turns / 2) * TURN });
    ok(near(skillOf(inf, 'defence', hours()), COMPETENCE.start + 14, 0.01) && unsureOf('IND') === 0, 'then all of it, and the doubt is gone');
    useSimStore.setState({ gameHours: hours() + (DOCTRINE_CHANGE.again - DOCTRINE_CHANGE.turns) * TURN, treasury: 0 });
    ok(/treasury/.test(adoptDoctrine('sea').reason ?? ''), 'a year on it can be, for the money');
  });

  run('training: 9. generals: what they are known for adds to the skills of their units, thinner when stretched, wherever the units are', () => {
    begin('GBR');
    const mine = own('GBR', 'land'), gens = personalitiesOf('GBR').filter((v) => v.slot.startsWith('general') || v.slot === 'chief').map((v) => holderOf('GBR', v.slot)), g = gens.find((p) => p.skills.some((s) => COMMANDER_SKILLS[s]))!;
    ok(gens.every((p) => p.skills.some((s) => COMMANDER_SKILLS[s])), 'every general is known for something');
    ok(assignCommander([mine[0].id], g.id).ok, `${g.name} takes a brigade`);
    const e = effectFor(g, 1), known = Object.entries(e.skills!)[0] as [Skill, number];
    ok(commandSkill(mine[0].id, known[0]) === known[1] && known[1] > 0, `it fights at ${known[0]} +${known[1]}`);
    ok(effectFor(g, e.span * 2).skills![known[0]]! === known[1] / 2, 'half as much with twice what they can handle');
    put(mine[0].id, { location: [...Array(20000).keys()].find((p) => controllerOf(p) === 'AUS')! }); resetCommand(); publishCommanders(hours());
    ok(commandSkill(mine[0].id, known[0]) === known[1], 'the same at the other end of the world: no command range');
    ok(!commandOf(g.id)!.warnings.some((w) => /capital|far/.test(w)) && !commandOf(g.id)!.effects.some((t) => /\b(his|her)\b/.test(t)), 'and the board says nothing of distance');
    const line = skillLines(unit(mine[0].id)); ok(line.every((l) => l.total === Math.max(0, Math.min(100, l.learnt + l.doctrine + l.general))), 'a unit shows what each adds');
  });

  run('training: 10. generals gain from wins, steady their units, may be killed, may be sacked, and losing one hurts', () => {
    begin('GBR');
    const mine = own('GBR', 'land').slice(0, 4), g = holderOf('GBR', 'general1'), e0 = effectFor(g, 4);
    assignCommander(mine.map((u) => u.id), g.id);
    ok(leaderOf(mine.map((u) => unit(u.id)))?.id === g.id && commandSteadies(mine[0].id) > 0 && commandSteadies(mine[0].id) <= COMMANDERS.steadies, 'they steady the units under them');
    // seeds that spare them
    let i = 0; const spare = () => { for (; ; i++) { generalsFought(`s${i}`, 'Kent', [{ led: g, won: true }]); if (holderOf('GBR', 'general1').id !== g.id) return false; if (winsOf(g.id) >= 5) return true; } };
    const kept = spare();
    ok(kept && near(wonBy(g.id), 5 * COMMANDERS.perWin) && effectFor(g, 4).combat > e0.combat, `five battles won: ${e0.combat.toFixed(3)} to ${effectFor(g, 4).combat.toFixed(3)}`);
    ok(COMMANDERS.winMost < 0.5 && commandOf(g.id)!.effects.some((t) => /5 battles won/.test(t)), 'up to a limit, and the board says so');
    let dead = 0; const N = 4000;
    for (let k = 0; k < N; k++) { const p = holderOf('GBR', 'general2'); generalsFought(`d${k}`, 'Kent', [{ led: p, won: false }]); if (holderOf('GBR', 'general2').id !== p.id) dead++; }
    ok(near(dead / N, COMMANDERS.dies.lost, 0.01), `one lost battle in ${Math.round(N / Math.max(1, dead))} kills the general`);
    const text = usePeopleStore.getState().events.at(-1)!.text; ok(/is killed at Kent/.test(text) && !WORDS.test(text), text);
    publishCommanders(hours() + 24);
    const heart0 = unit(mine[0].id).morale ?? MORALE.full;
    ok(dismiss(g.id).ok, 'sacked'); resetCommand(); publishCommanders(hours() + 48);
    const u = unit(mine[0].id);
    ok(near(heart0 - u.morale!, COMMANDERS.lost, 0.5) && !u.commanderId && commanderFor(u).source === 'default', 'the units lose heart and wait for a new one');
    const m = u.morale; resetCommand(); publishCommanders(hours() + 72); ok(unit(mine[0].id).morale === m, 'once');
    ok(commandCombat(mine[0].id) < 1, 'and fight worse until then');
    // other countries too
    U().ensureOrbat('FRA');
    const f = own('FRA', 'land').find((x) => commanderFor(x).person?.slot === 'general1')!;
    usePeopleStore.getState().vacate('FRA', 'general1', 'died', hours()); resetCommand(); publishCommanders(hours() + 96);
    ok((unit(f.id).morale ?? 100) <= MORALE.full - COMMANDERS.lost + 0.5, 'a French one is mourned the same way');
  });

  run('training: 11. a war fought out: generals win and fall by the seed, the same twice, and difficulty does not feed on itself', () => {
    const log: string[] = [], story = () => { begin(); assignCommander(own('IND', 'land').map((u) => u.id), holderOf('IND', 'general1').id); D().addCasusBelli('IND', 'PAK', 'testing'); D().act('declare_war', 'PAK'); play(0.35); log.push(`${useTimeline.getState().entries.filter((e) => e.record?.kind === 'battle').length} battles`); return JSON.stringify([useTraining.getState(), U().units.filter((u) => u.skills).map((u) => [u.id, u.skills, u.morale])]); };
    let won = 0; const off = useTraining.subscribe((s) => { won = Math.max(won, ...Object.values(s.wins)); }); // seen as it goes: a general who falls takes the wins along
    const a = story(); off(); const b = story();
    ok(a === b, 'the same war twice ends with the same generals and the same units');
    ok(won > 0, `one general had ${won} battles won on record (${log})`);
    const base = { type: 'INFANTRY', nation: 'PAK', id: 'x' } as unknown as Unit; let v = base;
    for (let d = 0; d < 30; d++) v = { ...v, ...learn(v, ['assault'], 0, d * 24) };
    ok(near(learntOf(v, 'assault', 29 * 24), COMPETENCE.start) && SKILLS_OF.INFANTRY.includes('assault'), 'learning nothing thirty times leaves a unit where it was, at any difficulty');
  });

  run('training: 12. other countries drill in peace, pay for it as we do, and come back for a war; a drilled weaker side has one more thing an upset needs', () => {
    begin();
    for (const n of ['PAK', 'CHN', 'FRA', 'DEU']) U().ensureOrbat(n);
    const cash = aiMoney('CHN'); aiDrillMonth(U().units, 'IND');
    const out = (n: string) => U().units.filter((u) => u.nation === n && u.order?.kind === 'EXERCISE').length;
    ok(out('IND') === 0 && out('CHN') > 0 && out('CHN') <= U().units.filter((u) => u.nation === 'CHN').length / DRILL_AI.oneIn, `China has ${out('CHN')} units out, ours stay where we put them`);
    ok(aiMoney('CHN') < cash, 'and has paid');
    const n = out('CHN'); aiDrillMonth(U().units, 'IND'); ok(out('CHN') === n, 'never more than its share at a time');
    const pak = out('PAK'); D().addCasusBelli('IND', 'PAK', 'testing'); D().act('declare_war', 'PAK'); later(0.2);
    ok(pak > 0 && out('PAK') === 0 && out('CHN') === n, `Pakistan's ${pak} come home when war begins`);
    later(DRILL.turns); const some = U().units.filter((u) => u.nation === 'CHN' && u.record.lastDrill !== undefined);
    ok(some.length === n && freshlyDrilled(some, hours()) && !freshlyDrilled(some, hours() + 30 * TURN) && !freshlyDrilled(own('IND', 'land'), hours()), 'fresh from exercises for half a year');
  });

  run('training: 13. it is saved, a new campaign starts clean, and everything said is plain', () => {
    begin(); adoptDoctrine('air'); generalsFought('q', 'Kent', [{ led: holderOf('IND', 'general1'), won: true }]); flushDeferred();
    ok(/aetherion-training/.test(JSON.stringify(captureCampaign(localStorage))), 'it is in the save');
    resetTraining(); ok(doctrineOf('IND').id === 'manoeuvre' && !Object.keys(useTraining.getState().wins).length, 'and gone in a new campaign');
    const u = own('IND', 'land')[0], bad = [drillPrice(u), drillWhyNot({ ...u, order: { kind: 'FIRE', target: 1 } }) ?? '', drillWhyNot(u, 'antiSub') ?? '', drillWhyNot({ ...u, supply: 0 }) ?? '', ...skillLines(u).map((l) => l.label), ...personalitiesOf('IND').filter((p) => p.slot.startsWith('general')).flatMap((p) => [...commandOf(p.id)!.effects, ...commandOf(p.id)!.warnings])].filter((t) => WORDS.test(t));
    ok(!bad.length, `plain words (${bad.join(' | ') || 'none out of place'})`);
    ok(useNotificationStore.getState().log.every((x) => !WORDS.test(x.headline)), 'the notices too');
  });
}
