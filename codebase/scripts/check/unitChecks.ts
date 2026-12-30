/** Slice 12 (docs/SPEC_DOMINATION.md 7): the new units, and the one job each of them does better than anybody else. Registered from run.ts. */
import { fieldedAtStart } from '@/store/research';
import { existsSync } from 'node:fs';
import { DESIGNS, STUDIED_AT } from '@/config/armsDictionary';
import { AIR_WAR, SPEED, UNIT_LIFE } from '@/config/combatDictionary';
import { MODELS, modelByCode, PLAIN } from '@/config/models';
import { PURPOSE } from '@/config/purpose';
import { PROJECTS, TECHS } from '@/config/research';
import { airRoleOf, jobOf, JOBS, MIX, roleOf, seaRoleOf } from '@/config/unitJobs';
import { fightOn, SPEC_BY_CODE, specOf } from '@/config/unitSpecs';
import type { UnitType } from '@/config/units';
import { pieceOf } from '@/features/living/shown';
import { dayOfBattle, type Fighter } from '@/sim/combat';
import { flyRaid } from '@/sim/airRaid';
import { provinceCoastal } from '@/sim/geography';
import { neighbours } from '@/sim/graph';
import { seaLift } from '@/sim/seaFight';
import type { Unit } from '@/sim/units';
import { aimOf } from '@/store/zoneStrike';
import { raidOver } from '@/store/airWar';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { pickModel, recruitOptions } from '@/store/recruit';
import { knows } from '@/store/research';
import { inView } from '@/store/sight';
import { useSimStore } from '@/store/simStore';
import { engineersAt, fordAhead, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { battlefield } from '@/store/zoneFight';

const NEW = ['ARM-04', 'ARM-05', 'ARM-06', 'VEH-01', 'INF-07', 'INF-08', 'INF-09', 'INF-10', 'AIR-04', 'ATK-03', 'ATK-04', 'DRN-01', 'DRN-03', 'NAV-12', 'NAV-13', 'NAV-07'];

export function unitChecks({ run, ok, freshCampaign }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void }) {
  const U = () => useUnitStore.getState(), W = () => useWorldStore.getState().provinces, hours = () => useSimStore.getState().gameHours, set = (id: string, x: Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...x } : u)), rev: s.rev + 1 }));
  const like = (code: string) => ({ type: modelByCode.get(code)!.type, model: code }), f = (id: string, code: string, power = 1): Fighter => ({ id, ...like(code), power });
  const loss = (att: string, def: string, ground: Parameters<typeof dayOfBattle>[2]) => dayOfBattle([f('a', att)], [f('d', def)], ground, 0);

  run('new units: 1. every one of them can be found out, made or trained, has a picture, a speed, a life and a plain line that says what it is for', () => {
    for (const c of NEW) {
      const m = modelByCode.get(c)!, t = TECHS.find((x) => x.id === m?.tech);
      ok(!!m && SPEC_BY_CODE.has(c) && SPEED[c] > 0 && UNIT_LIFE[c] > 0 && !!PURPOSE[c] && !!JOBS[c], `${c}: ${PURPOSE[c]}`);
      ok(!!t && t.unlocks.includes(c) && (!!STUDIED_AT[t.id] || !!PROJECTS[t.id]?.demands), `${m.name} comes from ${t?.name}`); ok(!!DESIGNS[c]?.needs, `and is made of ${JSON.stringify(DESIGNS[c]?.needs)}`);
      ok(existsSync(`src/features/living/pictures/${pieceOf(like(c))}.webp`), `with a photograph: ${pieceOf(like(c))}`);
    }
    ok(new Set(NEW.map((c) => pieceOf(like(c)))).size === NEW.length, 'no two of them look the same');
  });

  run('new units: 2. each does its own job better than anything else of its kind', () => {
    const best = (type: UnitType, of: (c: { type: UnitType; model: string }) => number) => MODELS.filter((m) => m.type === type && m.year <= 2027).map((m) => ({ c: m.code, v: of({ type, model: m.code }) })).sort((a, b) => b.v - a.v)[0].c;
    ok(best('ARMOURED', (c) => SPEED[c.model]) === 'ARM-04' && !!JOBS['ARM-04'].scout, 'the light tank is the fastest, and scouts');
    ok(best('ARMOURED', (c) => roleOf(c)!.attack * fightOn(c, 'URBAN') * modelByCode.get(c.model)!.power) === 'ARM-05', 'the heavy tank is the one for a town');
    const hunter = loss('ARM-06', 'ARM-02', 'OPEN').defenderLoss / loss('ARM-02', 'ARM-02', 'OPEN').defenderLoss, onFoot = loss('ARM-06', 'INF-01', 'OPEN').defenderLoss / loss('ARM-02', 'INF-01', 'OPEN').defenderLoss; ok(onFoot < 0.6, `a tank destroyer does ${onFoot.toFixed(2)} of a tank's harm to soldiers`);
    const holds = loss('ARM-02', 'ARM-06', 'OPEN').attackerLoss / loss('ARM-02', 'ARM-02', 'OPEN').attackerLoss; ok(holds > 1.6, `and ${holds.toFixed(2)} times a tank's to tanks that come at it (${hunter.toFixed(2)} when it goes to them)`);
    ok(best('INFANTRY', (c) => fightOn(c, 'MOUNTAIN') * roleOf(c)!.attack) === 'INF-08' && fightOn(like('INF-08'), 'OPEN') < 1, 'mountain troops in the mountains, and only there');
    ok(best('INFANTRY', (c) => SPEED[c.model]) === 'INF-07', 'lorries are quickest'); ok(best('MECHANISED', (c) => (roleOf(c)!.attack + roleOf(c)!.defence) * modelByCode.get(c.model)!.power) === 'VEH-01', 'the fighting vehicle fights');
    ok(best('FIGHTER', (c) => (modelByCode.get(c.model)!.gen <= 3.5 ? airRoleOf(c)!.airToAir * modelByCode.get(c.model)!.power : 0)) === 'AIR-04' && airRoleOf(like('AIR-04'))!.airToGround === 0, 'an interceptor beats the fighter of its age, and carries no bomb');
    ok(best('STRIKE', (c) => specOf(c)!.dmg.soft ?? 0) === 'ATK-04' && (AIR_WAR.exposure['ATK-04'] ?? 1) > 1 && AIR_WAR.exposure['ATK-03'] <= AIR_WAR.stealthy, 'the gunship for soldiers, seen by all; the stealth strike jet by few');
    ok(best('DESTROYER', (c) => seaRoleOf(c)!.antiAir) === 'NAV-13', 'the cruiser shields the fleet'); const per = (c: string) => (specOf(like(c))!.dmg.ship ?? 0) / DESIGNS[c].cost; ok(per('NAV-12') > 2 * per('NAV-05'), 'a missile boat sinks more for its price than a frigate');
    ok(seaLift([{ strength: 1, model: 'NAV-07' }]) === seaLift([]) + 1 && seaLift([{ strength: 1, model: 'NAV-06' }]) === seaLift([]) + 2 && DESIGNS['NAV-07'].cost * 3 < DESIGNS['NAV-06'].cost, 'a landing ship carries one brigade, for a quarter of the price');
  });

  const war = () => { freshCampaign('PAK'); U().ensureOrbat('IND'); useDiplomacyStore.getState().addCasusBelli('PAK', 'IND', 'testing'); useDiplomacyStore.getState().act('declare_war', 'IND'); };
  run('new units: 3. engineers bridge a river for everybody, marines come ashore at full force, and light tanks see two provinces ahead', () => {
    war(); const foot = U().units.find((u) => u.nation === 'PAK' && u.type === 'INFANTRY' && !jobOf(u))!, other = U().units.find((u) => u.nation === 'PAK' && u.type === 'INFANTRY' && u.id !== foot.id)!;
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.nation === 'PAK' && u.model === 'INF-10' ? { ...u, model: undefined } : u)), rev: s.rev + 1 }));
    const wet = [...W().values()].filter((x) => x.nationId === 'PAK' && !x.isSea).flatMap((x) => [...neighbours(x.id)].map((q) => [x.id, q] as const)).find(([a, b]) => W().get(b)?.nationId === 'IND' && fordAhead(foot, a, b))!;
    ok(!!wet && !engineersAt('PAK', wet[0]), 'a river nobody has bridged'); for (const c of ['ARM-04', 'INF-09', 'INF-10']) ok(!fordAhead({ ...foot, ...like(c) }, wet[0], wet[1]), `${modelByCode.get(c)!.name} does not wait at it`);
    set(other.id, { model: 'INF-10', location: wet[0], order: undefined }); ok(engineersAt('PAK', wet[0]) && !fordAhead(foot, wet[0], wet[1]), 'and with engineers on the bank nobody does');
    const coast = [...W().values()].find((p) => p.nationId === 'IND' && !p.isSea && provinceCoastal(p))!, b = battlefield(U().units, hours()), z = U().units.find((u) => u.nation === 'IND' && u.zone !== undefined)?.zone ?? 0, def = U().units.filter((u) => u.nation === 'IND' && u.type === 'INFANTRY').slice(0, 1);
    const at = (model?: string) => b.fieldOf(coast.id, z, [{ ...foot, model }], def, 0, { landed: new Set([foot.id]) }).ashore; ok(at('INF-09') === 1 && at() < 0.75, `marines on the beach ${at('INF-09')}, others ${at().toFixed(2)}`);
    const land = (p: number) => [...neighbours(p)].filter((q) => W().get(q) && !W().get(q)!.isSea && !inView(q, 'PAK')), step = [...W().values()].filter((p) => p.nationId === 'IND' && !p.isSea && !inView(p.id, 'PAK')).flatMap((p) => land(p.id).flatMap((m) => land(m).filter((q) => q !== p.id && !neighbours(q).includes(p.id)).map((q) => [p.id, q] as const)))[0], far = { id: step[0] }, from = step[1];
    set(foot.id, { location: from }); ok(!inView(far.id, 'PAK'), 'two provinces on, soldiers see nothing'); set(foot.id, { ...like('ARM-04') }); ok(inView(far.id, 'PAK'), 'a light tank does');
  });

  run('new units: 4. a swarm is too many for the defences, and is spent', () => {
    war(); const jet = U().units.find((u) => u.nation === 'PAK' && u.type === 'STRIKE')!, sam = U().units.find((u) => u.nation === 'IND' && u.type === 'SAM_LONG')!, target = sam.location, h = hours();
    const only = [...U().units.filter((u) => u.nation === 'PAK' && u.id !== jet.id), sam], fly = (code: string) => { const u = { ...jet, ...like(code), strength: 1 }, r = raidOver([...only, u], { side: 'PAK', target, strikers: [u], escorts: [], aim: (x) => aimOf(x, h) }, 'IND', h), o = flyRaid({ ...r.raid, fighters: [] }, 'one'); return { in: o.arrive, left: (r.raid.sites[0]?.shots ?? 0) - (o.shots.get(sam.id) ?? 0) }; };
    const swarm = fly('DRN-03'), plain = fly('DRN-01'); ok(swarm.in > 3 * plain.in && swarm.left <= 0 && plain.left > 0, `of the swarm ${Math.round(swarm.in)} arrive and the battery has ${swarm.left} shots left, of ordinary drones ${Math.round(plain.in)} and ${plain.left}`); ok((JOBS['DRN-03'].swarm?.spent ?? 0) > 0.2, 'and a third of it does not come home');
  });

  run('new units: 5. countries begin with what they know how to make, and raise a mixture', () => {
    freshCampaign('IND'); for (const n of ['USA', 'IND', 'CHE', 'MLI']) U().ensureOrbat(n); const has = (n: string, c: string) => U().units.filter((u) => u.nation === n && u.model === c).length;
    ok(NEW.filter((c) => has('USA', c) > 0).length >= 12, `the United States: ${NEW.filter((c) => has('USA', c) > 0).join(' ')}`); ok(has('IND', 'INF-08') > 0 && has('IND', 'INF-10') > 0, 'India has mountain troops and engineers');
    ok(has('CHE', 'INF-09') === 0, 'Switzerland has no marines'); ok(NEW.every((c) => has('MLI', c) === 0 || knows('MLI', modelByCode.get(c)!.tech!)), 'and nobody has what they could not make');
    for (const n of ['USA', 'IND']) for (const u of U().units.filter((x) => x.nation === n && x.model && NEW.includes(x.model))) if (!fieldedAtStart(n, modelByCode.get(u.model!)!.tech!)) { ok(false, `${n} fields ${u.model}, which nobody would have sold it`); break; }
    const tanks = U().units.filter((u) => u.nation === 'USA'); const got: string[] = []; const mine = [...tanks]; for (let i = 0; i < 12; i++) { const m = pickModel('USA', 'INFANTRY', mine.filter((u) => u.type !== 'INFANTRY' || got.includes(u.id)))!; const id = `n${i}`; got.push(id); mine.push({ ...tanks[0], id, type: 'INFANTRY', model: m.code === PLAIN.INFANTRY ? undefined : m.code }); }
    ok(new Set(mine.filter((u) => got.includes(u.id)).map((u) => u.model)).size >= 3, `twelve brigades from nothing: ${mine.filter((u) => got.includes(u.id)).map((u) => u.model ?? 'rifles').join(' ')}`); ok(Object.values(MIX).every((l) => l!.reduce((n, x) => n + x.share, 0) < 0.75), 'the plain kind stays the most');
  });

  run('new units: 6. without an academy only militia and rifles; a card says what is missing and what we hold', () => {
    freshCampaign('MLI'); const all = recruitOptions('MLI'), o = (c: string) => all.find((x) => x.code === c)!;
    ok(o('INF-01').ok || !/research|academy/i.test(o('INF-01').reason ?? ''), 'rifles need nobody\'s leave'); for (const c of ['INF-08', 'INF-09']) ok(!o(c).ok && /research/i.test(o(c).reason ?? ''), `${o(c).name}: ${o(c).reason}`);
    for (const c of ['motorised', 'engineers', 'mountainTroops', 'marines', 'paratroops', 'specialForces']) ok(!!PROJECTS[c]?.demands?.some((d) => d.built?.includes('MIL-17')), `${c} is worked out at the academy`);
    freshCampaign('USA'); const m = recruitOptions('USA').find((x) => x.code === 'INF-10')!; ok(m.ok || /\d/.test(m.reason ?? ''), `the United States' engineers: ${m.reason ?? 'ready'}`);
  });
}
