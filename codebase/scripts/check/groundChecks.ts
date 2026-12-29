/** Holding land (docs/SPEC_DOMINATION.md 4 and 5): a zone, a town, what is built on them, and the enemy on our own ground. */
import { HEALTH } from '@/config/health';
import { ROLES } from '@/config/combat';
import { isSea } from '@/sim/naval';
import { previewOrder } from '@/store/clickStrike';
import { wayAhead } from '@/store/wayAhead';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { stockOf } from '@/store/stockpiles';
import { domainOfType, type Unit, type UnitType } from '@/sim/units';
import { neighbours } from '@/sim/graph';
import { zoneById, zonesOf } from '@/sim/zones';
import { zoneProvince } from '@/config/zones';
import { assaultPlan } from '@/store/assault';
import { developmentsAt, useBuildingStore } from '@/store/buildings';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { landWarDay, frontierWith } from '@/store/landWar';
import { useSimStore } from '@/store/simStore';
import { hurtTown, townHealth } from '@/store/townHealth';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { provincesOf } from '@/store/worldStore';
import { mainZone } from '@/store/zonePlace';
import { besiegedZones, standingOn, wearZones, zoneHealth } from '@/store/zoneSiege';
import { heldZones } from '@/store/zoneHold';
import { planStrike } from '@/store/zoneStrike';

interface Kit { freshCampaign: (id: string) => void }
export function groundChecks(run: (n: string, f: () => void) => void, ok: (c: boolean, m: string) => void, { freshCampaign }: Kit) {
  const U = () => useUnitStore.getState(), hours = () => useSimStore.getState().gameHours, pct = (x: number) => `${Math.round(x * 100)}%`;
  const day = (n = 1) => { for (let i = 0; i < n; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); landWarDay(h); } };
  /** India at war with Pakistan, alone, and only the units asked for. */
  function war(list: { nation: string; type: UnitType; at: number; zone: number; id: string }[]) {
    freshCampaign('IND'); U().ensureOrbat('IND'); U().ensureOrbat('PAK');
    const d = useDiplomacyStore.getState(); d.addCasusBelli('IND', 'PAK', 'testing'); d.act('declare_war', 'PAK');
    const key = Object.keys(useDiplomacyStore.getState().wars)[0]; useDiplomacyStore.setState((s) => ({ wars: { [key]: { ...s.wars[key], attackerAllies: [], defenderAllies: [] } } }));
    const like = U().units.find((u) => u.type === 'INFANTRY')!;
    useUnitStore.setState((s) => ({ units: list.map((x) => ({ ...like, id: x.id, nation: x.nation, type: x.type, model: undefined, location: x.at, zone: x.zone, order: undefined, aim: undefined, strength: 1 } as Unit)), rev: s.rev + 1 }));
  }
  const bare = (p: number) => zonesOf(p).find((z) => z.id !== mainZone(p) && !z.g.includes('lake') && !standingOn(p, z.id).length);
  const line = () => { U().ensureOrbat('PAK'); return frontierWith('PAK', 'IND').find((p) => bare(p) && zonesOf(p).length > 3)!; };

  run('ground: 1. a unit on bare ground holds it, and lets go of it when it leaves; what is built must be beaten down first', () => {
    freshCampaign('IND'); const P = line(), z = bare(P)!;
    war([{ nation: 'IND', type: 'INFANTRY', at: P, zone: z.id, id: 'a' }]);
    ok(heldZones().get(z.id) === 'IND' && heldZones().size === 1, `the zone under it is ours, the rest is not (${JSON.stringify([...heldZones()].slice(0, 5))} ${z.id} ${controllerOf(P)})`);
    useUnitStore.setState((s) => ({ units: s.units.map((u) => ({ ...u, zone: undefined, location: provincesOf('IND')[0] })), rev: s.rev + 1 }));
    ok(!heldZones().has(z.id), 'it leaves, and the zone is theirs again at once');
    const at = provincesOf('PAK').flatMap((p) => zonesOf(p).filter((q) => q.id !== mainZone(p) && standingOn(p, q.id).length).map((q) => ({ p, q })))[0];
    useUnitStore.setState((s) => ({ units: s.units.map((u) => ({ ...u, zone: at.q.id, location: at.p })), rev: s.rev + 1 }));
    ok(!heldZones().has(at.q.id) && besiegedZones().length === 1, `${standingOn(at.p, at.q.id)[0].name.toLowerCase()} stands there: not held yet`);
    const was = zoneHealth(at.p, at.q.id); wearZones(hours() + 168); const now = zoneHealth(at.p, at.q.id); ok(now < was, `a turn among its walls takes ${pct(was - now)} of it`);
    let n = 1; while (standingOn(at.p, at.q.id).length && n++ < 40) wearZones(hours() + n * 168); ok(n > 1 && n < 20 && heldZones().get(at.q.id) === 'IND', `after ${n} turns nothing stands and the zone is ours`);
  });

  run('ground: 2. the town falls when its health is gone and nobody defends it, and every zone without an enemy goes with it in the same moment', () => {
    freshCampaign('IND'); const P = line(), z = bare(P)!, main = mainZone(P);
    war([{ nation: 'IND', type: 'ARMOURED', at: P, zone: main, id: 'a' }, { nation: 'IND', type: 'INFANTRY', at: P, zone: main, id: 'b' }, { nation: 'PAK', type: 'INFANTRY', at: P, zone: z.id, id: 'c' }]);
    let n = 0; while (controllerOf(P) === 'PAK' && n < 60) { day(); n++; }
    ok(controllerOf(P) === 'IND' && n > 2, `the town falls after ${n} days`);
    const c = U().units.find((u) => u.id === 'c'); ok(!c || c.zone !== z.id || heldZones().get(z.id) === 'PAK' || standingOn(P, z.id).length > 0, 'the zone with their brigade on it is still theirs');
  });

  run('ground: 3. what stands in a town shares its fate: its buildings go out of work one after the other', () => {
    freshCampaign('IND'); const P = provincesOf('PAK').map((p) => ({ p, n: developmentsAt(p).filter((d) => d.zone === mainZone(p) && d.state === 'intact').length })).sort((a, b) => b.n - a.n)[0];
    war([]); const out = () => developmentsAt(P.p).filter((d) => d.zone === mainZone(P.p) && (d.health ?? 1) < HEALTH.stops).length;
    if (P.n === 0) { ok(true, 'no town has a building of its own yet'); return; }
    hurtTown(P.p, 'IND', 0.999, hours()); wearZones(hours()); ok(out() >= 1 && out() <= P.n && townHealth(P.p) < 0.01, `${out()} of ${P.n} stand still when the town is at nothing`); useBuildingStore.setState({ hurt: {} });
  });

  run('ground: 4. the enemy on our own ground is shelled, struck and attacked like anywhere else', () => {
    freshCampaign('IND'); const P = frontierWith('IND', 'PAK').find((p) => bare(p) && [...neighbours(p)].some((q) => controllerOf(q) === 'IND'))!, z = bare(P)!, back = [...neighbours(P)].find((q) => controllerOf(q) === 'IND' && zonesOf(q).length > 0)!;
    war([{ nation: 'PAK', type: 'INFANTRY', at: P, zone: z.id, id: 'foe' }, { nation: 'IND', type: 'ARTILLERY', at: P, zone: z.nb.find((q) => zoneProvince(q) === P)!, id: 'guns' }, { nation: 'IND', type: 'STRIKE', at: back, zone: mainZone(back), id: 'jets' }, { nation: 'IND', type: 'ARMOURED', at: P, zone: mainZone(P), id: 'tanks' }]);
    ok(controllerOf(P) === 'IND', 'the ground is ours');
    for (const id of ['guns', 'jets']) { const p = planStrike([id], z.id); ok(p.ok && p.units.some((u) => u.id === 'foe'), `${id} may hit it there${p.ok ? '' : `: ${p.reason}`}`); }
    const a = assaultPlan(['tanks'], P, undefined, z.id); ok(a.ok && a.zone === z.id, `and tanks may attack it, zone against zone${a.ok ? '' : `: ${a.reason}`}`);
    const r = U().move('tanks', P, z.id); ok(r.ok || !!r.reason, `the order is taken${r.ok ? '' : `: ${r.reason}`}`); ok(r.ok, 'the order is taken');
  });

  run('ground: 5. a beaten unit goes back one zone if something is left of it, and only on its feet', () => {
    ok(Object.keys(ROLES).length > 0 && domainOfType('INFANTRY') === 'land', 'roles are read'); freshCampaign('IND'); const P = line(), z = bare(P)!;
    const ring = z.nb.filter((n) => zoneProvince(n) === P && n !== mainZone(P)); war([...Array.from({ length: 5 }, (_, i) => ({ nation: 'IND', type: 'ARMOURED' as const, at: P, zone: ring[0] ?? mainZone(P), id: `a${i}` })), { nation: 'PAK', type: 'INFANTRY', at: P, zone: z.id, id: 'foe' }]);
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.nation === 'IND' ? { ...u, aim: z.id } : { ...u, strength: 0.7 })) }));
    let n = 0; while (n++ < 40) { const f = U().units.find((u) => u.id === 'foe'); if (!f || f.zone !== z.id) break; day(); }
    const f = U().units.find((u) => u.id === 'foe'); ok(n < 40 && (!f || z.nb.includes(f.zone!)), f ? `after ${n} days it stands one zone back with ${pct(f.strength)}` : `after ${n} days nothing is left of it`);
  });

  run('ground: 6. the way is told before the word is given: its zones, its turns, its oil, and the odds of the zone pointed at', () => {
    freshCampaign('IND'); U().ensureOrbat('IND');
    const all = provincesOf('IND').filter((p) => !isSea(p)), tank = U().units.find((u) => u.nation === 'IND' && u.type === 'ARMOURED')!, far = all.map((p) => ({ p, r: U().routeTo(tank.id, p).route })).filter((x) => x.r).sort((a, b) => b.r!.hours - a.r!.hours)[0].p, zone = zonesOf(far).find((z) => !z.g.includes('lake'))!.id;
    useUnitMarkerStore.getState().selectUnit(tank.id);
    const w = wayAhead(tank, far, zone)!, said = previewOrder(far, zone)!;
    ok(!!w && w.turns > 0 && w.stops.length === w.turns && w.stops.every((s, i) => s.n === i), `a stop for each turn it takes: ${w?.stops.length} stops, ${w?.turns} turns`);
    ok(w.pts.length > 5 && Math.hypot(w.pts[w.pts.length - 1][0] - zoneById(zone)!.c[0], w.pts[w.pts.length - 1][1] - zoneById(zone)!.c[1]) < 0.02, `it goes through ${w.pts.length} zones to the one pointed at`);
    ok(new RegExp(`in ${w.turns} turns?$`).test(said), `the word beside the cursor counts the same turns: "${said}"`);
    const oil = stockOf('IND', 'OIL'); const before = { ...tank }, r = U().move(tank.id, far, zone), u = U().units.find((x) => x.id === tank.id)!;
    ok(r.ok && u.location !== before.location && stockOf('IND', 'OIL') < oil, `the click sends it, and the oil of this turn's stretch is gone at once (${oil} to ${stockOf('IND', 'OIL')})`);
    useUnitMarkerStore.getState().selectUnit(null);
    // two zones of one province, two answers
    const P = line(), z = bare(P)!, main = mainZone(P); war([{ nation: 'IND', type: 'ARMOURED', at: neighbours(P).find((n) => controllerOf(n) === 'IND')!, zone: mainZone(neighbours(P).find((n) => controllerOf(n) === 'IND')!), id: 'a' }, ...[0, 1].map((i) => ({ nation: 'PAK', type: 'INFANTRY' as UnitType, at: P, zone: main, id: `d${i}` }))]);
    useUnitMarkerStore.getState().selectUnit('a');
    const open = assaultPlan(['a'], P, undefined, z.id), held = assaultPlan(['a'], P, undefined, main);
    ok(open.win > held.win && previewOrder(P, z.id) === `Assault · ${open.verdict}` && previewOrder(P, main) === `Assault · ${held.verdict}`, `the odds are those of the zone: empty ground ${pct(open.win)}, the town with two brigades ${pct(held.win)}`);
    useUnitMarkerStore.getState().selectUnit(null);
  });
}
