/** Slice 13 (docs/SPEC_DOMINATION.md 5.3, 5.4, 12.3): what a war costs, pillage, and what an occupied people does. Registered from run.ts. */
import { OCCUPY, PILLAGE } from '@/config/govern';
import { domainOfType, type Unit } from '@/sim/units';
import { zonesOf } from '@/sim/zones';
import { neighbours } from '@/sim/graph';
import { developmentsAt, useBuildingStore } from '@/store/buildings';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { bumpAnger, occupationSync, occupationWeek, sabotageChance, useOccupation } from '@/store/occupation';
import { lootOf, pillageZone } from '@/store/pillage';
import { resistanceWeek } from '@/store/resistance';
import { useSimStore } from '@/store/simStore';
import { stockOf } from '@/store/stockpiles';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { civilianDead, civiliansKilled } from '@/store/warfare';
import { costOf, firedAt, guessed, lossesDay, resetWarLosses, warLoss, worksLost } from '@/store/warLosses';
import { useWarLedger } from '@/store/warLedger';
import { useWorldStore } from '@/store/worldStore';
import { mainZone } from '@/store/zonePlace';
import { addStock } from './researchChecks';

export function lossChecks({ run, ok, freshCampaign }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void }) {
  const U = () => useUnitStore.getState(), W = () => useWorldStore.getState().provinces, hours = () => useSimStore.getState().gameHours, later = (h: number) => useSimStore.setState({ gameHours: hours() + h }), D = () => useDiplomacyStore.getState();
  const set = (id: string, x: Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...x } : u)), rev: s.rev + 1 })), drop = (id: string) => useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.id !== id), rev: s.rev + 1 }));
  const war = () => { freshCampaign('IND'); for (const n of ['IND', 'PAK', 'CHN']) U().ensureOrbat(n); D().addCasusBelli('IND', 'PAK', 'testing'); D().act('declare_war', 'PAK'); addStock('IND'); addStock('PAK'); return Object.keys(D().wars).find((k) => k.includes('PAK') && k.includes('IND'))!; };
  const day = () => { later(24); lossesDay(hours()); };
  const hold = (pid: number, by: string) => { useUnitStore.setState((s) => ({ control: { ...s.control, [pid]: by }, units: s.units.filter((u) => u.location !== pid), rev: s.rev + 1 })); occupationSync(U().control); };
  const front = () => [...W().values()].filter((p) => p.nationId === 'PAK' && !p.isSea && [...neighbours(p.id)].some((q) => W().get(q)?.nationId === 'IND')).map((p) => p.id);

  run('losses: 1. men, tanks, aircraft, ships, missiles, civilians, prisoners, towns and works, for both sides, whoever and whatever did it', () => {
    const pk = war(); resetWarLosses(); lossesDay(hours()); const mine = U().units.filter((u) => u.nation === 'IND'), theirs = U().units.filter((u) => u.nation === 'PAK');
    const tank = mine.find((u) => u.type === 'ARMOURED' && !u.model)!, jet = theirs.find((u) => u.type === 'FIGHTER' && !u.model)!, ship = theirs.find((u) => domainOfType(u.type) === 'naval')!, scrap = mine.find((u) => u.type === 'ARTILLERY')!, town = front()[0];
    set(tank.id, { strength: 0.6 }); set(jet.id, { strength: 0.5 }); set(ship.id, { record: { ...ship.record, lastCombat: hours() } }); lossesDay(hours()); drop(ship.id); drop(scrap.id);
    civiliansKilled('IND', 'PAK', 700); firedAt('IND', 'PAK', 'CRUISE', 10); worksLost('PAK', 'IND', 5e8); useWarLedger.getState().addCaptives('IND', 'PAK', 900); useUnitStore.setState((s) => ({ control: { ...s.control, [town]: 'IND' }, rev: s.rev + 1 })); day();
    const w = warLoss(pk)!, us = w.attacker === 'IND' ? w.a : w.d, them = w.attacker === 'IND' ? w.d : w.a;
    ok(Math.abs((us.gear['ARM-02'] ?? us.gear['ARM-01'] ?? 0) - 36) < 0.5, `${JSON.stringify(us.gear)}: two fifths of a brigade are 36 tanks, and the guns we let go are not among them`);
    ok(Object.values(them.gear).some((n) => Math.abs(n - 9) < 0.1) && Object.values(them.gear).includes(1), `theirs: ${JSON.stringify(them.gear)}`);
    ok(us.killed > 300 && us.wounded > us.killed && them.civilians === 700 && us.civilians === 0 && them.prisoners === 900 && us.missiles.CRUISE === 10 && them.towns.includes(town), `${Math.round(us.killed)} of ours killed, ${Math.round(us.wounded)} wounded; their civilians, prisoners and town`);
    ok(costOf(them) > 5e8 && costOf(us) > 0, 'and money'); const n0 = us.gear['ARM-02'] ?? us.gear['ARM-01']; set(tank.id, { strength: 0.9, record: { ...tank.record, replaced: tank.record.replaced + 0.3 } }); day(); const u2 = warLoss(pk)!; ok(((u2.attacker === 'IND' ? u2.a : u2.d).gear['ARM-02'] ?? (u2.attacker === 'IND' ? u2.a : u2.d).gear['ARM-01']) === n0, 'new men and tanks do not hide what was lost');
  });

  run('losses: 2. the enemy\'s are estimates, ours are counted; the line grows by the turn; a war that ends is kept', () => {
    const pk = war(); resetWarLosses(); lossesDay(hours()); for (let t = 0; t < 5; t++) { const u = U().units.find((x) => x.nation === 'PAK' && x.type === 'INFANTRY' && x.strength === 1)!; set(u.id, { strength: 0.7 }); for (let d = 0; d < 7; d++) day(); }
    const w = warLoss(pk)!, side = w.attacker === 'IND' ? 'a' : 'd', other = side === 'a' ? 'd' : 'a'; ok(w.line.length >= 5 && w.line[w.line.length - 1][side === 'a' ? 2 : 1] > 1000, `a line of ${w.line.length} turns`);
    const g = guessed(w, other, 'killed', w[other].killed); ok(g > 0 && Math.abs(g / w[other].killed - 1) < 0.35 && guessed(w, side, 'killed', 1234) === 1234, `really ${Math.round(w[other].killed)}, we say ${g}`);
    useDiplomacyStore.setState((s) => { const wars = { ...s.wars }; delete wars[pk]; return { wars, rev: s.rev + 1 }; }); day(); ok(warLoss(pk)!.end === hours() && warLoss(pk)!.line.length >= 5, 'and it is still there to be read when it is over');
  });

  run('pillage: 1. a zone is pillaged once: money and goods now, its works stand still, people die, and the place hates us', () => {
    war(); let best: { pid: number; zone: number } | null = null; for (const pid of front()) { const d = developmentsAt(pid).find((x) => x.state === 'intact' && x.code !== null && x.zone !== null && x.zone !== mainZone(pid)); if (d) { best = { pid, zone: d.zone! }; break; } }
    ok(!!best, 'works stand near the border'); const { pid, zone } = best!; hold(pid, 'IND'); ok(!lootOf(zone).ok && /Soldiers/.test(lootOf(zone).reason!), 'nobody of ours stands on it yet');
    const foot = U().units.find((u) => u.nation === 'IND' && u.type === 'INFANTRY')!; set(foot.id, { location: pid, zone, order: undefined }); const l = lootOf(zone), cash = useSimStore.getState().treasury, anger = useOccupation.getState().land[pid].anger, dead = civilianDead('IND', 'PAK');
    ok(l.ok && l.money > 0 && l.dead > 0 && l.what.length > 0, `${l.what.join(', ')}: ${Math.round(l.money / 1e6)} million and ${JSON.stringify(l.bag)}, ${l.dead} dead`); const id = Object.keys(l.bag)[0] as 'STEEL', had = id ? stockOf('IND', id) : 0, r = pillageZone(zone);
    ok(r.ok && Math.abs(useSimStore.getState().treasury - cash - l.money) < 1 && (!id || stockOf('IND', id) > had), 'it is ours at once'); ok(developmentsAt(pid).filter((d) => d.zone === zone).every((d) => d.state !== 'intact') && civilianDead('IND', 'PAK') === dead + l.dead, 'the works stand still and the dead are counted');
    ok(Math.abs(useOccupation.getState().land[pid].anger - Math.min(100, anger + PILLAGE.anger)) < 1e-6 && !lootOf(zone).ok, 'and there is nothing left to take');
    set(foot.id, { zone: mainZone(pid) }); const t = lootOf(mainZone(pid)); ok(t.ok && t.town && t.dead > l.dead && t.anger > l.anger, `the town: ${Math.round(t.money / 1e6)} million, ${t.dead} dead`); pillageZone(mainZone(pid)); ok(!lootOf(mainZone(pid)).ok, 'once'); ok(!lootOf(zonesOf([...W().values()].find((p) => p.nationId === 'IND' && !p.isSea)!.id)[0].id).ok, 'nobody pillages his own land');
  });

  run('resistance: 1. from 40 on things are blown up, from 70 on armed people come out, and they go home when it is free', () => {
    ok(sabotageChance(39) === 0 && sabotageChance(100) > sabotageChance(50) && sabotageChance(50) > 0, 'the chance grows with it'); war(); const pid = front().find((p) => zonesOf(p).length >= 3)!; hold(pid, 'IND');
    const foot = U().units.find((u) => u.nation === 'IND' && u.type === 'INFANTRY')!; set(foot.id, { location: pid, zone: mainZone(pid), order: undefined }); let bands = 0, hurt = 0; const stock = stockOf('IND', 'AMMO');
    for (let i = 0; i < 30; i++) { later(168); occupationWeek(hours()); bumpAnger(pid, 'IND', 100); resistanceWeek(hours()); bands = Math.max(bands, U().units.filter((u) => u.rebel && u.location === pid).length); if (Object.keys(useBuildingStore.getState().hurt).some((k) => k.startsWith(`${pid}:`)) || stockOf('IND', 'AMMO') < stock || U().infra[`${pid}:RAIL`]) hurt++; }
    ok(bands === OCCUPY.rebels.most, `${bands} bands at once, no more`); ok(hurt > 0, 'and something was blown up'); const b = U().units.find((u) => u.rebel)!; ok(b.nation === 'PAK' && b.zone !== mainZone(pid) && /Resistance of/.test(b.customName!) && controllerOf(pid) === 'IND', `${b.customName}, at ${Math.round(b.strength * 100)}%`);
    useUnitStore.setState((s) => { const control = { ...s.control }; delete control[pid]; return { control, rev: s.rev + 1 }; }); later(168); occupationWeek(hours()); resistanceWeek(hours()); ok(!U().units.some((u) => u.rebel && u.location === pid), 'free again, they go home');
  });
}
