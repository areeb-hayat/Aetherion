/** Strikes on a zone and the health of bases (docs/SPEC_LIVING_MAP.md 4): one zone, one word, once a turn; what it says is what it does; bases stop working and are repaired; the others play by the same rules. */
import { BASE, INSTALLATION_LABEL } from '@/config/installations';
import { RAID, STRIKE, STRIKES } from '@/config/strikes';
import { domainOfType, type Unit } from '@/sim/units';
import { neighbours } from '@/sim/graph';
import { zoneById, zonesOf } from '@/sim/zones';
import { captureCampaign } from '@/lib/saveSlots';
import { askOrder, confirmNow, strikeSays } from '@/store/askOrder';
import { airWarDay } from '@/store/airWar';
import { baseState, hitBase, mendBases, repairBase } from '@/store/baseHealth';
import { baseZones } from '@/store/baseZones';
import { aimedZone, clickStrike, litZones, strikersPicked } from '@/store/clickStrike';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useOrders } from '@/store/undo';
import { useSimStore } from '@/store/simStore';
import { useStrikeStore } from '@/store/strikeStore';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { controllerOf, usableBases, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { bestZone, planStrike, waves, strikerWhyNot, strikeZone, zonesFor } from '@/store/zoneStrike';
import { flushDeferred } from '@/lib/deferredStorage';
import { siloUnits } from '@/store/silos';
import { useNuclearStore } from '@/store/nuclearStore';
import { blastZones, nukeReaches } from '@/store/nukeBlast';
import { nukeSays } from '@/store/askNuke';
import { NUKE_BLAST } from '@/config/nuclear';
import { spentWarheads } from '@/sim/nuclearChannel';
import { developmentsAt } from '@/store/buildings';
import { placeWhyNot } from '@/store/deposits';
import { seenBy } from '@/store/landWar';
import { weSee } from '@/store/sight';
import { useZoneSelect } from '@/features/units3d/zoneSelect';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object/;

export function strikeChecks({ run, ok, freshCampaign }: Tools) {
  const U = () => useUnitStore.getState().units, unit = (id: string) => U().find((u) => u.id === id)!, hours = () => useSimStore.getState().gameHours, set = (h: number) => useSimStore.setState({ gameHours: h });
  const put = (id: string, p: Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...p } : u)), rev: s.rev + 1 }));
  /** The same strike, turn after turn, until it hits (one in several misses). How many it took; null: never in twenty turns. */
  const untilHit = (ids: string[], zone: number, again: () => void = () => {}): number | null => { for (let i = 1; i <= 20; i++) { again(); for (const id of ids) if (unit(id)) put(id, { struckAt: undefined, salvos: 3, readiness: 1, strength: 1, order: undefined }); const r = strikeZone(ids, zone); if (!r.ok) return null; if (r.hit) return i; set(hours() + 168); } return null; };
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  /** A war, with their aircraft and batteries gone, so that a strike can be weighed; a brigade of theirs in the open next to us. */
  const war = (me = 'PAK', foe = 'IND', clear = true) => {
    freshCampaign(me); useSimStore.setState({ treasury: 90e9 }); set(24); useDiplomacyStore.getState().act('declare_war', foe); useUnitStore.getState().ensureOrbat(me); useUnitStore.getState().ensureOrbat(foe); set(200);
    if (clear) useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.nation !== foe || (domainOfType(u.type) === 'land' && !/^SAM/.test(u.type))), rev: s.rev + 1 }));
    const P = useWorldStore.getState().provinces, ours = (p: number) => controllerOf(p) === me;
    const at = [...P.values()].find((p) => !p.isSea && controllerOf(p.id) === foe && !baseZones(p.id).length && [...neighbours(p.id)].some(ours) && zonesOf(p.id).filter((z) => !z.g.includes('urban')).length > 2)!.id, home = [...neighbours(at)].find(ours)!;
    const close = (z: { c: readonly number[] }, pid: number) => Math.min(...zonesOf(pid).map((q) => Math.hypot(q.c[0] - z.c[0], q.c[1] - z.c[1])));
    const field = zonesOf(at).filter((z) => !z.g.includes('urban') && !z.g.includes('lake')).sort((a, b) => close(a, home) - close(b, home))[0], t = U().find((u) => u.nation === foe && u.type === 'INFANTRY')!;
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.location !== at || u.id === t.id), rev: s.rev + 1 }));
    put(t.id, { location: at, zone: field.id, strength: 1, order: undefined, posture: undefined, stoodSince: hours() });
    (seenBy(me) as Set<string> | undefined)?.add(t.id);
    return { me, foe, at, home, field, t: t.id };
  };
  const guns = (w: ReturnType<typeof war>) => { const g = U().find((u) => u.nation === w.me && u.type === 'ARTILLERY')!; const near = zonesOf(w.home).filter((z) => !z.g.includes('lake')).sort((a, b) => Math.hypot(a.c[0] - w.field.c[0], a.c[1] - w.field.c[1]) - Math.hypot(b.c[0] - w.field.c[0], b.c[1] - w.field.c[1]))[0]; put(g.id, { location: w.home, zone: near.id, order: undefined, strength: 1 }); return g.id; };

  run('strikes: 1. click a zone, read it, confirm: it hits that zone and what stands on it, at once, once a turn, and it is final', () => {
    const w = war(), g = guns(w); useUnitMarkerStore.getState().selectUnit(g); useZoneSelect.setState({ pid: w.at, zone: w.field.id });
    ok(strikersPicked().length === 1 && litZones([g], w.at).some((x) => x.zone.id === w.field.id && x.something), 'the zone with their brigade is lit, and stands out');
    ok(litZones([g], w.home).length === 0, 'our own ground is not');
    const before = unit(w.t).strength, plan = planStrike([g], w.field.id);
    ok(askOrder(w.at), 'a click on it asks'); const c = useUIStore.getState().confirm!;
    ok(c?.zone === w.field.id && c.final === true && /^Attack a zone of/.test(c.title) && /% lost/.test(c.detail ?? '') && !WORDS.test(`${c.title} ${c.detail}`), `"${c?.title}: ${c?.detail}"`);
    ok(unit(w.t).strength === before, 'nothing has happened yet');
    ok(plan.chance > 0.5 && /% chance to hit/.test(c.detail ?? ''), `it says how likely it is to hit: ${pct(plan.chance)}`);
    confirmNow(); const lost = 1 - unit(w.t).strength / before, p = plan.units[0], went = useStrikeStore.getState().events.at(-1)!;
    ok(went.outcome === 'hit' ? lost >= p.lo - 1e-6 && lost <= p.hi + 1e-6 : lost === 0, `it ${went.outcome === 'hit' ? `hit and takes ${pct(lost)}, inside the ${pct(p.lo)} to ${pct(p.hi)} it named` : 'missed, and nobody is hurt'}`);
    ok(useOrders.getState().list.length === 0, 'and no order is left to take back');
    const e = useStrikeStore.getState().events.at(-1)!; ok(e.targetZone === w.field.id && e.targetPid === w.at && e.side === w.me, 'the record names the zone');
    ok(/struck this turn/.test(strikerWhyNot(unit(g)) ?? '') && !clickStrike(g, w.at, w.field.id).ok, 'a second strike in the same turn is refused');
    const m = useUnitStore.getState().move(g, [...neighbours(w.home)].find((n) => controllerOf(n) === w.me && !useWorldStore.getState().provinces.get(n)!.isSea)!); ok(!m.ok && /fired this turn/.test(m.reason ?? ''), `guns that fired do not march in the same turn ("${m.reason}")`);
    set(hours() + 168); ok(strikerWhyNot(unit(g)) === null, 'next turn they fire again');
    useZoneSelect.setState({ pid: null, zone: null }); useUnitMarkerStore.getState().selectUnit(null);
  });

  run('strikes: 2. only the zone that is hit is hurt; cover halves it; nobody runs from shells; out of reach is refused', () => {
    const w = war(), g = guns(w), other = U().filter((u) => u.nation === w.foe && u.type === 'INFANTRY' && u.id !== w.t)[0], z2 = zonesOf(w.at).find((z) => z.id !== w.field.id && !z.g.includes('lake'))!;
    put(other.id, { location: w.at, zone: z2.id, strength: 1, order: undefined }); ok(untilHit([g], w.field.id) !== null, 'the guns hit');
    ok(unit(other.id).strength === 1 && unit(w.t).strength < 1, 'the brigade on the next zone is untouched');
    set(hours() + 168); put(w.t, { strength: 1, location: w.at, zone: w.field.id, posture: undefined, stoodSince: hours() }); const open = planStrike([g], w.field.id).units.find((u) => u.id === w.t)!.hi;
    put(w.t, { posture: 'ENTRENCH', stoodSince: hours() - 90 * 24 }); const dug = planStrike([g], w.field.id).units.find((u) => u.id === w.t)!.hi;
    ok(dug < open * 0.8, `in the open up to ${pct(open)}, dug in up to ${pct(dug)}`);
    for (let i = 0; i < 40; i++) { put(g, { struckAt: undefined, strength: 1 }); set(hours() + 168); const z = unit(w.t)?.zone; if (z === undefined || !strikeZone([g], z).ok) break; }
    ok(!unit(w.t) || unit(w.t).strength < 0.3, `forty weeks of shelling leave ${unit(w.t) ? pct(unit(w.t).strength) : 'nothing'} of it: it does not run from shells, and destroyed is destroyed`);
    const far = [...useWorldStore.getState().provinces.values()].filter((p) => !p.isSea && controllerOf(p.id) === w.foe).sort((a, b) => a.centroid[1] - b.centroid[1])[0], z = zonesOf(far.id)[0];
    put(g, { struckAt: undefined }); const p = planStrike([g], z.id); ok(!p.ok && /range/i.test(p.reason ?? '') && zonesFor(unit(g), far.id).length === 0, `too far: "${p.reason}"`);
    ok(!planStrike([g], zonesOf(w.home)[0].id).ok, 'our own zone cannot be struck');
  });

  run('strikes: 3. one hit puts an air base out of work, and nobody flies from it; it stays so until it is repaired, and the repair costs money and time', () => {
    const w = war('IND', 'PAK', false), shooters = U().filter((u) => u.nation === 'IND' && (u.type === 'CRUISE' || u.type === 'BALLISTIC')), base = usableBases('PAK', 'AIR_BASE').map((b) => b.province).find((b) => shooters.some((u) => zonesFor(u, b).length))!, z = baseZones(base).find((b) => b.kind === 'AIR_BASE')!;
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.nation !== 'PAK' || domainOfType(u.type) === 'land' && !/^SAM/.test(u.type) || u.location === base), rev: s.rev + 1 }));
    const sq = U().find((u) => u.nation === 'PAK' && u.type === 'FIGHTER' && u.location === base) ?? U().find((u) => u.nation === 'IND' && u.type === 'FIGHTER')!; put(sq.id, { nation: 'PAK', location: base, order: undefined, strength: 1 });
    const cm = U().find((u) => u.nation === 'IND' && (u.type === 'CRUISE' || u.type === 'BALLISTIC') && zonesFor(u, base).some((x) => x.id === z.zone)) ?? U().find((u) => u.nation === 'IND' && u.type === 'CRUISE')!, p = planStrike([cm.id], z.zone);
    ok(zoneById(z.zone)!.p === base && !!p.base && p.base.name === INSTALLATION_LABEL.AIR_BASE && p.base.health === 1, `the plan names the base: ${strikeSays(p)}`);
    const n = untilHit([cm.id], z.zone);
    const s = baseState(base, 'AIR_BASE'); ok(n !== null && s.out && s.health <= BASE.outAt, `the first salvo that hits (number ${n}) puts it out of work (${pct(s.health)}): a strike that hits is decisive`);
    ok(/base is out of work/.test(strikerWhyNot({ ...unit(sq.id), struckAt: undefined, order: undefined }) ?? ''), 'its squadrons stay on the ground');
    // ours: it waits for us
    const own = usableBases('IND', 'AIR_BASE')[0].province; hitBase(own, 'AIR_BASE', 1); for (let i = 0; i < 60; i++) { set(hours() + 24); mendBases(hours()); } ok(baseState(own, 'AIR_BASE').out, 'two months later our own still lies there: it does not mend by itself');
    const cash = useSimStore.getState().treasury, r = repairBase(own, 'AIR_BASE'), st = baseState(own, 'AIR_BASE'); ok(r.ok && useSimStore.getState().treasury < cash && st.turns !== null && st.turns >= 1 && st.out, `the repair costs ${Math.round((cash - useSimStore.getState().treasury) / 1e6)} million dollars and ${st.turns} turns, and until then it stays shut`);
    for (let i = 0; i < 30; i++) { set(hours() + 24); mendBases(hours()); } ok(baseState(own, 'AIR_BASE').health === 1, 'then it works again');
    ok(!repairBase(own, 'AIR_BASE').ok, 'a whole base needs no repair'); void w;
    hitBase(own, 'AIR_BASE', 0.3); flushDeferred(); ok(JSON.stringify(captureCampaign(localStorage)).includes(`${own}:RUNWAY`), 'and the damage is in the save');
  });

  run('strikes: 4. fighters in the way stop most of a raid and shoot some of it down, never all of it; fighters along get more of it there; every weapon does what its row says', () => {
    const w = war('PAK', 'IND', false), sq = U().find((u) => u.nation === 'PAK' && u.type === 'STRIKE' && !strikerWhyNot(u))!;
    const t = [...useWorldStore.getState().provinces.values()].filter((p) => !p.isSea && controllerOf(p.id) === 'IND').map((p) => ({ p, z: bestZone(sq, p.id) })).filter((x) => x.z).map((x) => planStrike([sq.id], x.z!.id)).filter((x) => x.ok && x.fighters >= 3 && x.through > 0.02).sort((a, b) => b.fighters - a.fighters)[0];
    ok(!!t && t.through < 0.7 && t.aircraft!.lost > 0 && t.aircraft!.lost <= t.aircraft!.of * RAID.downedByFighters * 1.5, `alone against ${t?.fighters} fighter squadrons ${pct(1 - (t?.through ?? 0))} of it is stopped, and it loses ${t?.aircraft?.lost.toFixed(1)} of ${t?.aircraft?.of}: aircraft are not always lost`);
    const f = U().filter((u) => u.nation === 'PAK' && u.type === 'FIGHTER' && !strikerWhyNot(u)).slice(0, 6).map((u) => u.id), with_ = planStrike([sq.id, ...f], t.zone.id);
    ok(with_.escorts.length > 0 && with_.through > t.through * 1.1 && with_.chance > t.chance, `with ${with_.escorts.length} fighter squadrons ${pct(with_.through)} of it gets there instead of ${pct(t.through)}`);
    const mid = (k: keyof typeof STRIKES) => STRIKES[k].wears; ok(mid('bomber') > mid('missile') && mid('missile') > mid('strike') && mid('strike') > mid('guns'), 'bombers wear down what is built the most, guns the least');
    ok(STRIKES.missile.others < STRIKES.strike.others && STRIKES.bomber.others === 1, 'a missile hits one unit hard, a bomber everything on the zone'); void w;
  });

  run('strikes: 8. what the map draws, the question names: a brigade beside our land counts, scouted or not', () => {
    const w = war(), g = guns(w); (seenBy(w.me) as Set<string> | undefined)?.delete(w.t);
    ok(weSee(unit(w.t), w.me), 'the map draws the brigade next to us');
    ok(planStrike([g], w.field.id).units.some((u) => u.id === w.t), `the question names it: ${strikeSays(planStrike([g], w.field.id))}`);
    ok(litZones([g], w.at).some((x) => x.zone.id === w.field.id && x.something), 'and its zone stands out');
  });
  run('strikes: 7. a mixed group strikes together, as its button says: the missiles, then the aircraft, on one word', () => {
    const w = war(), jet = U().find((u) => u.nation === w.me && u.type === 'FIGHTER' && !strikerWhyNot(u))!, shot = U().find((u) => u.nation === w.me && u.type === 'CRUISE')!;
    put(jet.id, { location: w.home }); put(shot.id, { location: w.home }); const ids = [jet.id, shot.id];
    ok(waves(ids).length === 2 && waves(ids)[0][0] === shot.id, 'missiles go first'); ok(waves([jet.id]).length === 1, 'one alone is one wave');
    useUnitMarkerStore.getState().setGroup(ids); useZoneSelect.setState({ pid: w.at, zone: w.field.id });
    const each = waves(ids).map((x) => planStrike(x, w.field.id)); ok(each.every((x) => x.ok), `both can: ${each.map((x) => x.reason ?? 'yes').join(', ')}`);
    askOrder(w.at); const c = useUIStore.getState().confirm!;
    ok(/^Attack a zone of/.test(c?.title ?? '') && /First the missiles/.test(c.detail ?? '') && /Then the aircraft/.test(c.detail ?? '') && !WORDS.test(`${c.title} ${c.detail}`), `"${c?.title}: ${c?.detail}"`);
    const n = useStrikeStore.getState().events.length; confirmNow();
    ok(useStrikeStore.getState().events.length === n + 2 && ids.every((id) => /struck this turn|fired this turn/.test(strikerWhyNot(unit(id)) ?? '')), `both have struck: ${ids.map((id) => strikerWhyNot(unit(id))).join(', ')}`);
    useZoneSelect.setState({ pid: null, zone: null }); useUnitMarkerStore.getState().setGroup([]);
  });
  run('strikes: 6. a nuclear weapon takes the zone and those round it, across borders, whoever stands there; what stood is gone and is built again only when the ground has cooled', () => {
    const w = war('PAK', 'IND', false), nuc = useNuclearStore.getState();
    // a zone of theirs whose neighbours lie in more than one province
    const aim = [...useWorldStore.getState().provinces.values()].filter((p) => !p.isSea && controllerOf(p.id) === 'IND').flatMap((p) => zonesOf(p.id)).filter((z) => !z.g.includes('lake') && nukeReaches('PAK', z) && developmentsAt(z.p).some((d) => d.zone === z.id && d.state === 'intact') && new Set(blastZones('STRATEGIC', z).map((q) => q.p)).size > 1)[0];
    ok(!!aim, 'there is such a zone in reach'); const hit = blastZones('STRATEGIC', aim), far = zonesOf(aim.p).find((z) => !hit.includes(z));
    const bystander = far && U().find((u) => u.nation === 'IND' && u.type === 'INFANTRY' && u.id !== w.t)!; if (bystander) put(bystander.id, { location: aim.p, zone: far!.id, strength: 1, order: undefined });
    put(w.t, { location: aim.p, zone: aim.id, strength: 1, order: undefined }); const ours = U().find((u) => u.nation === 'PAK' && u.type === 'INFANTRY')!; put(ours.id, { location: hit[1].p, zone: hit[1].id, strength: 1, order: undefined });
    const says = nukeSays('STRATEGIC', 'IND', aim); ok(/of OURS stands? there/.test(says.detail) && /provinces/.test(says.detail) && says.zones.length === hit.length && says.final && !WORDS.test(`${says.title} ${says.detail}`), `"${says.title}: ${says.detail}"`);
    const stood = developmentsAt(aim.p).filter((d) => d.zone === aim.id), warheads = spentWarheads('PAK'), r = nuc.strike('STRATEGIC', 'IND', aim.id); ok(r.ok, `it is fired (${r.reason ?? 'yes'})`);
    ok(hit.length > 4 && new Set(hit.map((z) => z.p)).size > 1, `${hit.length} zones in ${new Set(hit.map((z) => z.p)).size} provinces at once`);
    ok(!unit(w.t) && (unit(ours.id)?.strength ?? 0) < 0.35, 'nothing is left of the brigade under it, and ours beside it is caught too'); if (bystander) ok((unit(bystander.id)?.strength ?? 0) > 0.9, 'a brigade on a zone further off is not');
    ok(stood.length > 0 && stood.every((d) => { const n = developmentsAt(aim.p).find((x) => x.id === d.id); return !!n && n.gone === true && n.output <= 0.1 && n.zone === aim.id; }), 'what stood there is destroyed, not damaged, and its ruin lies on the zone that was hit'); ok(hit.every((z) => !baseZones(z.p).some((b) => b.zone === z.id && useUnitStore.getState().infra[`${z.p}:RUNWAY`])), 'no base is left there');
    const why = placeWhyNot('Hospital', aim.p, aim); ok(/nuclear weapon fell here/.test(why ?? ''), `"${why}"`); const f = useNuclearStore.getState().fallout[aim.p]; ok(!!f?.zones?.includes(aim.id) && f.killed > 0 && spentWarheads('PAK') === warheads + 1, 'the province remembers which zones, and one warhead is spent');
    ok(useStrikeStore.getState().events.some((e) => e.kind === 'nuke' && e.targetZone === aim.id && e.zones?.length === hit.length), 'the map is told of every zone');
    set(hours() + 168 * (NUKE_BLAST.STRATEGIC.turns + 1)); ok(!/nuclear/.test(placeWhyNot('Hospital', aim.p, aim) ?? ''), 'after two years the ground can be built on again');
    const lost = [...useWorldStore.getState().provinces.values()].filter((p) => !p.isSea && controllerOf(p.id) === 'IND').flatMap((p) => zonesOf(p.id)).find((z) => !nukeReaches('PAK', z)); if (lost) ok(!nuc.strike('STRATEGIC', 'IND', lost.id).ok, 'a zone nothing of ours reaches is refused');
  });

  run('strikes: 5. the others strike by the same rules: a zone, once a turn each, over the days of the week, with fighters along', () => {
    const w = war('IND', 'PAK', false), from = useStrikeStore.getState().events.at(-1)?.id ?? -1; put(w.t, { strength: 1 });
    const silos = siloUnits('PAK').length, mine = U().filter((u) => u.nation === 'IND' && u.type === 'MECHANISED').slice(0, 3), first = Math.floor(hours() / 168) * 168 + 168, edge = [...useWorldStore.getState().provinces.values()].filter((p) => !p.isSea && controllerOf(p.id) === 'PAK' && [...neighbours(p.id)].some((n) => controllerOf(n) === 'IND')).slice(0, 3);
    mine.forEach((u, i) => put(u.id, { location: edge[i].id, zone: zonesOf(edge[i].id)[0].id, order: undefined, strength: 1 }));
    for (let d = 0; d < 7; d++) { set(first + d * 24); airWarDay(hours()); }
    const theirs = useStrikeStore.getState().events.filter((e) => e.id > from && e.side === 'PAK'), days = new Set(theirs.map((e) => Math.floor(e.at / 24)));
    ok(theirs.length >= 3 && theirs.every((e) => e.targetZone !== undefined || !!useWorldStore.getState().provinces.get(e.targetPid)?.isSea), `Pakistan struck ${theirs.length} times, each time a zone`);
    ok(days.size >= 2, `on ${days.size} different days of the week`);
    const struck = U().filter((u) => u.nation === 'PAK' && u.struckAt !== undefined && u.struckAt >= first), crews = struck.filter((u) => u.type !== 'FIGHTER').length; ok(theirs.length <= crews + silos, `none struck twice (${crews} units and ${silos} silos, ${theirs.length} strikes)`);
    ok(mine.some((u) => (unit(u.id)?.strength ?? 0) < 1), 'and our brigades on their ground felt it');
    ok(aimedZone([], w.at) === null, 'nobody picked, nothing aimed at');
  });
}
