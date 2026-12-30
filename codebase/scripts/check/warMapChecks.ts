/** SPEC_SHIP slice 4: the war on the map. Nothing overlaps at any zoom, hidden units stay hidden, the odds say what we do not know, orders are ways through the zones, an attack on the ground next door begins within a turn. */
import { mainZone, standsOn } from '@/store/zonePlace';
import { spread, type Thing } from '@/lib/spread';
import { orderWays, whereIs, contacts, stretches, warMap, resetWarMap, SIZE, type Mark, type View } from '@/store/warMap';
import { assaultPlan, launchAssault, tickAssaults } from '@/store/assault';
import { inView, knownAt, strengthSays, weSee } from '@/store/sight';
import { battleAt, frontierWith, seenBy } from '@/store/landWar';
import { comingFights, fightAt } from '@/store/battles';
import { useUnitStore, marchLeft, controllerOf, mapEnemies } from '@/store/unitStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { orderSays } from '@/store/askOrder';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { domainOfType } from '@/sim/units';
import { neighbours } from '@/sim/graph';
import { landZones, zoneById } from '@/sim/zones';
import { wayOf } from '@/store/marchWays';
import { spotOf } from '@/features/units3d/zoneSpot';
import { seenSet } from '@/sim/detection';
import { DETECTION, ROLES } from '@/config/combat';
import { distanceKm } from '@/sim/movement';
import { PROJECT_IDS, PROJECTS } from '@/config/projects';
import { siteFor, useProjects } from '@/store/projects';

type Run = (name: string, f: () => void) => void; type Ok = (v: boolean, says: string) => void;
export function warMapChecks(run: Run, ok: Ok, freshCampaign: (id: string) => void, aiTick: (h: number) => void) {
  const U = () => useUnitStore.getState(), W = () => useWorldStore.getState().provinces, name = (p: number) => W().get(p)?.name ?? '?';
  const days = (n: number) => { for (let i = 0; i < n; i++) { const h = useSimStore.getState().gameHours + 24; useSimStore.setState({ gameHours: h }); aiTick(h); tickAssaults(h); } };
  const land = (n: string) => U().units.filter((u) => u.nation === n && domainOfType(u.type) === 'land' && u.strength > 0);
  /** A flat window on the map: enough to place markers with. */
  const view = (x: number, y: number, alt: number, more: Partial<View> = {}): View => { const w = 1920, h = 1080, k = h / (alt * 0.6886); return { alt, w, h, project: (a, b, o) => { o.x = w / 2 + (a - x) * k; o.y = h / 2 - (b - y) * k; return true; }, panels: [{ l: 0, r: 170, t: 0, b: 1080 }], standing: new Set(), units: true, picked: [], ...more }; };
  const boxes = (v: View, marks: readonly Mark[]) => marks.map((m) => { const p = { x: 0, y: 0 }; v.project(m.at[0], m.at[1], p); return { m, l: p.x + m.dx - m.w / 2, r: p.x + m.dx + m.w / 2, t: p.y + m.dy - m.h / 2, b: p.y + m.dy + m.h / 2 }; });
  const clash = (v: View, marks: readonly Mark[]) => { const b = boxes(v, marks); let n = 0; for (let i = 0; i < b.length; i++) { for (let j = 0; j < i; j++) if (b[i].l < b[j].r && b[i].r > b[j].l && b[i].t < b[j].b && b[i].b > b[j].t) n++; if (v.panels.some((p) => b[i].l < p.r && b[i].r > p.l && b[i].t < p.b && b[i].b > p.t)) n++; } return n; };

  run('war map: things give way to each other', () => {
    const crowd: Thing[] = Array.from({ length: 60 }, (_, i) => ({ key: `u${i}`, x: 500 + (i % 8) * 9, y: 400 + Math.floor(i / 8) * 7, w: 54, h: 36, rank: i, kin: i % 2 ? 'a' : 'b' }));
    const a = spread(crowd), b = spread([...crowd].reverse()), at = (k: string) => { const q = crowd.find((c) => c.key === k)!, s = a.spots.get(k)!; return { x: q.x + s.dx, y: q.y + s.dy }; };
    const put = [...a.spots.keys()]; let hit = 0; for (const i of put) for (const j of put) if (i < j && Math.abs(at(i).x - at(j).x) < 54 && Math.abs(at(i).y - at(j).y) < 36) hit++;
    ok(put.length > 4 && hit === 0, `${put.length} of 60 stand apart, none on another`);
    ok(put.length + a.joined.size === 60, `the other ${a.joined.size} joined one of their own side: none is lost`);
    ok([...a.spots].every(([k, s]) => b.spots.get(k)?.dx === s.dx && b.spots.get(k)?.dy === s.dy), 'the same crowd is always laid out the same way');
  });

  run('war map: a march is drawn through the zones it crosses, and the marker walks on that line', () => {
    freshCampaign('IND'); resetWarMap();
    const goal = [...W().values()].find((p) => p.nationId === 'IND' && p.name === 'Bhopal')!.id, sent = land('IND').filter((u) => !u.order && ['ARMOURED', 'MECHANISED'].includes(u.type) && u.location !== goal).filter((u) => U().move(u.id, goal).ok).filter((u) => U().units.find((x) => x.id === u.id)!.order).slice(0, 6).map((u) => U().units.find((x) => x.id === u.id)!).filter((u) => u.order);
    ok(sent.length > 3, `${sent.length} brigades set out for Bhopal`);
    const spots = new Map<string, number>(); for (const p of W().values()) if (p.nationId === 'IND') for (const z of landZones(p.id)) { const [x, y] = spotOf(z).at; spots.set(`${x}|${y}`, z.id); }
    let steps = 0, off = 0, back = 0;
    for (const u of sent) {
      const w = wayOf(u)!, ids = w.pts.slice(1).map((q) => spots.get(`${q[0]}|${q[1]}`)), o = u.order as { arrive: number };
      if (w.at.some((t, i) => i > 0 && t < w.at[i - 1] - 1e-6) || Math.abs(w.at[w.at.length - 1] - o.arrive) > 1) back++;
      for (let i = 1; i < ids.length; i++) { if (ids[i] === undefined || ids[i - 1] === undefined) continue; steps++; if (!zoneById(ids[i]!)!.nb.includes(ids[i - 1]!)) off++; } // (points without a zone lie on a river: there it goes by barge)
      const on = ids.filter((x) => x !== undefined); if (new Set(on).size !== on.length) back++;
    }
    // a barge on a river, or a way that passes a town by, may leave out a zone here and there
    ok(steps > 25 && off / steps < 0.15, `${steps} steps, ${off} of them not into the zone next door`); ok(back === 0, 'no way turns back on itself, and each ends on the day of arrival');
    const all = orderWays().filter((q) => q.own && q.pid === goal && q.how === 'march'); ok(all.length === 1 && sent.every((u) => all[0].ids.includes(u.id)) && all[0].now.length > 0 && all[0].later.length > 0 && all[0].turns > 1, `one order for all who go there, this turn's part and the rest told apart: ${all[0]?.says}`);
    const seenAt = () => { const u = U().units.find((x) => x.id === sent[0].id)!; return { u, at: whereIs(u)! }; }, was = seenAt().at, moved = (at: readonly number[]) => Math.hypot(at[0] - was[0], at[1] - was[1]) > 1e-9;
    days(4); ok(!moved(seenAt().at), 'ours have marched on our own turn: while the week is played they stand'); days(3); ok(!seenAt().u.order || moved(seenAt().at), 'when the next turn begins it has gone on along its way');
    // a squadron on its way to another base has a line too
    const wing = U().units.filter((u) => u.nation === 'IND' && domainOfType(u.type) === 'air' && !u.order), fields = U().installations.filter((i) => i.nation === 'IND' && i.kind === 'AIR_BASE').map((i) => i.province);
    let to = -1; const flown = wing.find((u) => fields.some((b) => U().rebase(u.id, b).ok && ((to = b), true))), line = orderWays().find((q) => q.how === 'fly' && q.pid === to);
    ok(!!flown && !!line && line.ids.includes(flown.id) && line.now.length + line.later.length === 1, `a squadron flies in one line: ${line?.says}`);
  });

  run('war map: an attack comes up on our own side of the border', () => {
    freshCampaign('IND'); resetWarMap();
    useDiplomacyStore.getState().addCasusBelli('IND', 'BGD', 'testing'); useDiplomacyStore.getState().act('declare_war', 'BGD');
    const edge = [...W().values()].filter((p) => p.nationId === 'BGD' && !p.isSea && neighbours(p.id).some((n) => W().get(n)?.nationId === 'IND' && !W().get(n)?.isSea)); let routes = 0, through = 0;
    for (const u of land('IND').filter((x) => !x.order).slice(0, 12)) for (const p of edge.slice(0, 6)) { const r = U().routeTo(u.id, p.id).route; if (!r) continue; routes++; if (r.path.slice(1, -1).some((q) => mapEnemies(controllerOf(q), 'IND'))) through++; }
    ok(routes > 20 && through / routes < 0.1, `${routes} ways to the border provinces of Bangladesh, ${through} of them through its land`);
  });

  run('war map: India against Pakistan at every zoom', () => {
    freshCampaign('IND'); resetWarMap();
    useDiplomacyStore.getState().addCasusBelli('IND', 'PAK', 'testing'); useDiplomacyStore.getState().act('declare_war', 'PAK'); days(3);
    const near = contacts('IND'), x = near.reduce((t, c) => t + c.at[0], 0) / near.length, y = near.reduce((t, c) => t + c.at[1], 0) / near.length;
    ok(near.length > 20 && near.every((c) => controllerOf(c.ours) === 'IND' && mapEnemies(controllerOf(c.theirs), 'IND')), `the front is where our land touches theirs (${near.length} places)`);
    // a few of our provinces in revolt too, as in a long war
    const ours = [...W().values()].filter((p) => p.nationId === 'IND').slice(0, 40).map((p) => p.id);
    usePoliticsStore.setState((s) => ({ breakaways: { ...s.breakaways, ...Object.fromEntries(ours.map((p) => [p, { ...(Object.values(s.breakaways)[0] ?? {}), strength: 60, since: 0 }])) } as typeof s.breakaways }));
    let worst = 0; const seen: string[] = [];
    for (const alt of [0.8, 0.6, 0.45, 0.33, 0.3, 0.22, 0.16, 0.12, 0.09]) for (const [dx, dy] of [[0, 0], [0.12, -0.08], [-0.05, 0.06]]) { const v = view(x + dx, y + dy, alt), got = warMap(v); worst = Math.max(worst, clash(v, got.marks)); if (!dx) seen.push(`${alt}: ${got.marks.length}`); }
    ok(worst === 0, `no marker lies on another or under a panel at nine heights and three places (markers at ${seen.join(', ')})`);
    const far = warMap(view(x, y, 0.6)).marks, mid = warMap(view(x, y, 0.2));
    ok(far.some((m) => m.kind === 'stretch') && !far.some((m) => m.kind === 'units'), `far out the front is ${far.filter((m) => m.kind === 'stretch').length} stretches, with no single brigades`);
    ok(mid.marks.some((m) => m.kind === 'units' && m.side === 'own') && mid.marks.some((m) => m.kind === 'units' && m.side === 'enemy') && !mid.marks.some((m) => m.kind === 'stretch'), 'closer in, the brigades of both sides');
    const s = stretches('IND', 0.05), n = s.reduce((t, q) => t + q.contacts.length, 0);
    ok(n === near.length && stretches('IND', 0.4).length < s.length, `every place on the front is in one stretch, and there are fewer from farther out (${stretches('IND', 0.4).length} against ${s.length})`);
    // on the living map a sign stands on the zone its brigade holds, not in the middle of the province
    { const v = view(x, y, 0.09), got = warMap({ ...v, living: true }); let on = 0, off = 0, nobody = 0;
      for (const m of got.marks) if (m.kind === 'units') { const zs = m.ids.map((id) => U().units.find((u) => u.id === id)!).filter((u) => u.zone !== undefined && domainOfType(u.type) === 'land' && !u.order).map((u) => zoneById(u.zone!)!); if (!zs.length) nobody++; else if (zs.some((z) => z.c[0] === m.at[0] && z.c[1] === m.at[1])) on++; else off++; }
      ok(on > 0 && off === 0 && clash(v, got.marks) === 0, `close in, ${on} signs stand on the zone of a brigade of theirs, ${off} elsewhere (${nobody} hold no zone)`); }
    // what is shown of theirs is what we see
    const shown = new Set(mid.markers.filter((m) => m.side === 'enemy').flatMap((m) => m.unitIds)), all = land('PAK');
    ok(shown.size > 0 && all.every((u) => shown.has(u.id) === weSee(u, 'IND')), `${shown.size} of Pakistan's ${all.length} brigades are on the map: those we see, and no other`);
    ok(all.filter((u) => neighbours(u.location).some((q) => controllerOf(q) === 'IND') || controllerOf(u.location) === 'IND').every((u) => shown.has(u.id)), 'every one beside our land is among them');
    ok(U().units.filter((u) => u.nation === 'PAK' && u.type === 'SUBMARINE').every((u) => !weSee(u, 'IND')), 'a submarine never is');
  });

  run('war map: the great works are seen as they grow, the fourteen and the three greatest', () => {
    freshCampaign('IND'); resetWarMap(); const says: string[] = []; let worst = 0;
    for (const what of PROJECT_IDS) {
      const at = siteFor('IND', PROJECTS[what].ground), n = PROJECTS[what].stages.length, sizes: number[] = [];
      if (!at) { says.push(`${PROJECTS[what].label}: no ground`); continue; }
      const eye = view(at.centroid[0], at.centroid[1], 0.2), mark = () => { const got = warMap(eye); worst = Math.max(worst, clash(eye, got.marks)); return got.marks.find((m) => m.kind === 'project' && m.pid === at.id); };
      for (let stage = 0; stage < n; stage++) { useProjects.setState({ at: {}, runs: [{ id: 'x', what, nation: 'IND', pid: at.id, stage, way: 'safe', from: 0, until: 1e9, paid: 1, spent: 1 }] }); const m = mark(); if (m?.kind === 'project' && m.stage === stage && m.stages === n) sizes.push(m.art); }
      useProjects.setState({ runs: [], at: { [`IND|${what}`]: at.id } }); const done = mark(); if (done?.kind === 'project') sizes.push(done.art);
      if (sizes.length !== n + 1 || sizes[0] >= sizes[n] && sizes[n] < 32 || sizes.some((s, i) => i > 0 && s < sizes[i - 1])) says.push(`${PROJECTS[what].label}: ${sizes.join(' ')} of ${n} stages`);
    }
    ok(PROJECT_IDS.length === 17 && !says.length, `all ${PROJECT_IDS.length} on the map at every stage, growing${says.length ? `; not ${says.join('; ')}` : ''}`);
    // all at once, as a rich country late in a campaign has them
    useProjects.setState({ runs: [], at: Object.fromEntries(PROJECT_IDS.map((w) => [`IND|${w}`, siteFor('IND', PROJECTS[w].ground)!.id])) }); const c = siteFor('IND', 'empty')!.centroid;
    for (const alt of [0.8, 0.45, 0.3, 0.16, 0.09]) { const v = view(c[0], c[1], alt); worst = Math.max(worst, clash(v, warMap(v).marks)); }
    ok(worst === 0, 'and none lies on another marker or under a panel, all of them standing');
  });

  run('war map: what we do not know, the odds say', () => {
    // a war of its own: the sections of this file may run apart, each on another worker
    { freshCampaign('IND'); resetWarMap(); useDiplomacyStore.getState().addCasusBelli('IND', 'PAK', 'testing'); useDiplomacyStore.getState().act('declare_war', 'PAK'); days(3); }
    const me = 'IND', deep = [...W().values()].filter((p) => controllerOf(p.id) === 'PAK' && !p.isSea && !inView(p.id, me)), edge = frontierWith('PAK', me).filter((p) => controllerOf(p) === 'PAK');
    const force = land(me).filter((u) => ROLES[u.type]?.holds).slice(0, 5).map((u) => u.id);
    ok(deep.length > 5 && edge.length > 5, `${deep.length} places of theirs are out of our sight, ${edge.length} lie beside us`);
    const sure = knownAt(edge[0], me); ok(sure.sure && !/at least/.test(strengthSays(edge[0], me)), `${name(edge[0])}, next to us: ${strengthSays(edge[0], me)}, for certain`);
    const plans = deep.slice(0, 60).flatMap((p, i) => [assaultPlan(force.slice(0, 1 + (i % 5)), p.id, 'air')]);
    ok(plans.every((p) => p.ok && p.worst <= p.win + 0.1), 'the odds with more of them there are never better');
    ok(plans.some((p) => !p.sure && /there may be more/.test(p.says)), 'and where some may hide we are told so');
    // two of their brigades put where we cannot look: nothing we are told may change
    const dark = deep.find((p) => neighbours(p.id).every((q) => !inView(q, me))) ?? deep[0], before = assaultPlan(force, dark.id, 'air'), was = U().units, moved = land('PAK').filter((u) => !weSee(u, me)).slice(0, 2).map((u) => u.id);
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (moved.includes(u.id) ? { ...u, location: dark.id } : u)) })); const after = assaultPlan(force, dark.id, 'air'); useUnitStore.setState({ units: was });
    ok(moved.length > 0 && before.win === after.win && before.worst === after.worst && before.facing === after.facing, `hidden brigades at ${name(dark.id)} change nothing we are told (${after.facing})`);
    const found = land('PAK').find((u) => seenBy(me)?.has(u.id) && !inView(u.location, me));
    if (found) ok(/^at least \d+ brigade/.test(strengthSays(found.location, me)), `a brigade found from above at ${name(found.location)}: ${strengthSays(found.location, me)}`); else ok(true, 'none of theirs is known deep inside now');
  });

  run('war map: likely losses, against real battles', () => {
    const said: number[] = [], came: number[] = [], theySaid: number[] = [], theyCame: number[] = [], lines: string[] = [];
    for (const [me, foe] of [['IND', 'PAK'], ['RUS', 'UKR'], ['CHN', 'IND']] as const) {
      freshCampaign(me); resetWarMap(); useDiplomacyStore.getState().addCasusBelli(me, foe, 'testing'); useDiplomacyStore.getState().act('declare_war', foe); days(1);
      const sent = new Set<string>(); let n = 0;
      const watch: { target: number; plan: ReturnType<typeof assaultPlan>; ids: string[]; a: Map<string, number>; d: Map<string, number>; was: Map<string, number>; on: boolean; over: boolean }[] = [];
      for (const target of frontierWith(foe, me).filter((p) => controllerOf(p) === foe && land(foe).some((u) => u.location === p))) {
        const ids = land(me).filter((u) => !sent.has(u.id) && !u.order && neighbours(u.location).includes(target) && ROLES[u.type]?.holds && marchLeft(u) === 168).slice(0, 1 + (n % 4)).map((u) => u.id); if (!ids.length) continue;
        const plan = assaultPlan(ids, target); if (!plan.ok || !launchAssault(ids, target).ok) continue;
        ids.forEach((i) => sent.add(i)); n++; watch.push({ target, plan, ids, a: new Map(), d: new Map(), was: new Map(land(me).filter((u) => ids.includes(u.id)).map((u) => [u.id, u.strength])), on: false, over: false }); if (n >= 10) break;
      }
      for (let i = 0; i < 45 && watch.some((w) => !w.over); i++) {
        days(1);
        for (const w of watch) {
          const t = battleAt(w.target) as { tale?: { units: Record<string, { side: 'a' | 'd'; lost: number }> } } | undefined;
          if (t?.tale) { w.on = true; for (const [id, u] of Object.entries(t.tale.units)) (u.side === 'a' ? w.a : w.d).set(id, u.lost); } else if (w.on || i > 12) { if (w.on && !w.over) for (const [id, s] of w.was) w.a.set(id, Math.max(w.a.get(id) ?? 0, 1 - (land(me).find((u) => u.id === id)?.strength ?? 0) / s)); w.over = true; } // (its last day is in no tale: read off the units)
        }
      }
      for (const w of watch) if (w.on && w.a.size && w.d.size) {
        const mean = (m: Map<string, number>) => [...m.values()].reduce((x, y) => x + y, 0) / m.size, us = w.plan.us.mean, them = w.plan.them.mean;
        said.push(us); came.push(mean(w.a)); theySaid.push(them); theyCame.push(mean(w.d)); lines.push(`${w.plan.verdict} ${w.plan.win.toFixed(2)}: said ${Math.round(us * 100)}/${Math.round(them * 100)}, was ${Math.round(mean(w.a) * 100)}/${Math.round(mean(w.d) * 100)}`);
      }
    }
    const avg = (x: number[]) => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);
    ok(said.length >= 8, `${said.length} battles fought to the end (${lines.slice(0, 4).join('; ')})`);
    ok(Math.abs(avg(said) - avg(came)) < 0.12, `ours: said ${Math.round(avg(said) * 100)}% on average, came to ${Math.round(avg(came) * 100)}%`);
    ok(Math.abs(avg(theySaid) - avg(theyCame)) < 0.15, `theirs: said ${Math.round(avg(theySaid) * 100)}%, came to ${Math.round(avg(theyCame) * 100)}%`);
  });

  run('war map: seen by whom', () => {
    // its own campaign: the section before it moves their army about
    freshCampaign('IND'); resetWarMap(); useDiplomacyStore.getState().addCasusBelli('IND', 'PAK', 'testing'); useDiplomacyStore.getState().act('declare_war', 'PAK'); days(3);
    const e = { id: 'x', location: land('PAK').find((u) => !inView(u.location, 'IND'))!.location }, next = [...neighbours(e.location)][0], away = [...W().values()].find((p) => !p.isSea && distanceKm(p.id, e.location) > 60 && distanceKm(p.id, e.location) < DETECTION.radarRadiusKm)!;
    ok(!seenSet([e], [], () => false, [], 0).size, 'nobody near, no satellite: unseen'); ok(seenSet([e], [], (p) => p === next, [], 0).size === 1, 'beside land we hold: seen'); ok(seenSet([e], [{ location: next }], () => false, [], 0).size === 1, 'beside a brigade of ours: seen');
    ok(!away || (seenSet([e], [], () => false, [], 0, [{ at: away.id, km: DETECTION.radarRadiusKm }]).size === 1 && !seenSet([e], [], () => false, [], 0, [{ at: away.id, km: 30 }]).size), 'in range of a radar or a ship: seen, out of it: not');
    ok(seenSet([e], [], () => false, [], 0, [], 1).size === 1, 'told by our agents: seen');
  });

  run('war map: an attack next door begins within a turn, and shows as a way to its target', () => {
    freshCampaign('IND'); resetWarMap(); useDiplomacyStore.getState().addCasusBelli('IND', 'PAK', 'testing'); useDiplomacyStore.getState().act('declare_war', 'PAK'); days(1);
    const took: string[] = []; let signs = 0, slow = 0, tried = 0, fought = 0;
    for (const target of frontierWith('PAK', 'IND').filter((p) => controllerOf(p) === 'PAK')) {
      const beside = land('IND').filter((u) => !u.order && marchLeft(u) > 100 && neighbours(u.location).includes(target) && ROLES[u.type]?.holds); /* whoever spent its march this turn goes on next turn */ if (!beside.length || fought >= 4) continue;
      tried++; const ids = beside.slice(0, 3).map((u) => u.id), straight = ids.filter((id) => U().routeTo(id, target).route?.path.length === 2).length, r = launchAssault(ids, target); if (!r.ok) { took.push(`${name(target)}: ${r.reason}`); slow++; continue; }
      { const held = land('PAK').some((u) => standsOn(u, mainZone(target))), there = ids.filter((id) => U().units.find((u) => u.id === id)!.location === target), near = straight, way = orderWays().find((q) => q.how === 'attack' && q.pid === target);
        if (held && near) { ok(there.length > 0 && comingFights().includes(target) && !battleAt(target) && !!fightAt(target)?.coming, `${name(target)}: ${there.length} of ${ids.length} stand before the enemy at once, with a battle sign, and nobody has fired yet`); signs++; } else ok(there.length === ids.length || (!!way && !!way.odds), `${name(target)}: nobody stands there, they are in it or on their way: ${way?.says ?? 'there'}`); }
      if (tried === 1) useUnitMarkerStore.getState().selectUnit(ids[0]);
      const enemy = land('PAK').some((u) => standsOn(u, mainZone(target)) && u.location === target); let d = 0; if (enemy) { let fled = false; while (d < 8 && !battleAt(target)) { days(1); d++; if (!land('PAK').some((u) => u.location === target) && !battleAt(target)) { fled = true; break; } } if (!fled) fought++; took.push(`${name(target)} ${fled ? 'left by its defenders' : 'fought over'} on day ${d}`); if (d > 2 && !fled) slow++; }
    }
    ok(signs > 0, `${signs} battle signs`); ok(fought > 1 && slow === 0, `from the order to the first shot: ${took.join(', ')}`);
    void orderSays; void SIZE;
  });
}
