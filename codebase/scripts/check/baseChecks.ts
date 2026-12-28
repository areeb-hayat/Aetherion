/** The bases of the world on the map (docs/SPEC_CLEAR_PLAY.md 6): every one has its tag, and nothing on it is told before somebody has seen it. */
import { SCOUT } from '@/config/scout';
import { baseKey, baseSays, look, scout, scoutPlan, seenOn, seenTurns, useBaseSight } from '@/store/baseSight';
import { holderOf, unitsOn, worldBases, type WorldBase } from '@/store/worldBases';
import { CAMPAIGN } from '@/store/campaignStores';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { mapEnemies, useUnitStore } from '@/store/unitStore';
import { warMap, type PostMark, type View } from '@/store/warMap';
import { useWorldStore } from '@/store/worldStore';
import { inView } from '@/store/sight';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
export function baseChecks({ run, ok, freshCampaign }: Kit) {
  const all = (): WorldBase[] => [...worldBases().values()].flat(), week = () => useSimStore.setState((s) => ({ gameHours: s.gameHours + 168 }));
  /** The whole world on one sheet, so large that nothing crowds. */
  const wide = (scale: number): View => ({ alt: 0.4, w: 6.4 * scale, h: 3.2 * scale, project: (x, y, o) => { o.x = (x + 3.2) * scale; o.y = (1.6 - y) * scale; return true; }, panels: [], standing: new Set<string>(), units: false, picked: [], living: true });
  const posts = (v: View) => warMap(v).marks.filter((m): m is PostMark => m.kind === 'post');

  run('bases: 1. every base in the world has its tag, in the colours of whoever has it', () => {
    freshCampaign('PAK'); const n = all(), t0 = performance.now(), m = posts(wide(9000)), ms = performance.now() - t0, on = m.reduce((q, x) => q + x.count, 0);
    ok(n.length > 1200 && on === n.length, `${n.length} bases, ${on} of them on ${m.length} tags (${ms.toFixed(0)} ms for the whole world)`);
    ok(m.every((x) => useWorldStore.getState().nations.has(x.nation)) && n.every((b) => m.some((x) => x.nation === holderOf(b) && (x.pid === b.province || x.count > x.kinds.length))), 'each under its own country');
    const small = posts(wide(900)).reduce((q, x) => q + x.count, 0); ok(small > n.length * 0.8, `on a crowded sheet they gather, with their number: ${small} of ${n.length}`);
  });

  run('bases: 2. nothing on a base is told before it was seen, and what was seen stays as it was then', () => {
    freshCampaign('PAK'); look(); const theirs = all().filter((b) => holderOf(b) !== 'PAK'), seen = theirs.filter((b) => seenOn(b)), dark = theirs.filter((b) => !seenOn(b));
    ok(seen.length > 5 && dark.length > theirs.length * 0.5, `${seen.length} seen, ${dark.length} not`); ok(dark.every((b) => /^Nobody of ours has seen/.test(baseSays(b))), 'and of those it says so');
    const m = posts(wide(9000)).filter((x) => !x.own); ok(m.every((x) => x.kinds.every((k) => k.n === null || seen.some((b) => b.province === x.pid && b.kind === k.kind))), 'no tag gives a number for a base nobody has seen');
    ok(theirs.filter((b) => inView(b.province, 'PAK')).every((b) => seenOn(b)), 'what lies beside our ground is seen');
    ok(seen.every((b) => seenOn(b)!.n.reduce((q, x) => q + x[1], 0) === unitsOn(b).filter((u) => u.type !== 'SUBMARINE').length), 'and counted right; submarines are never told');
    // they fly away: we still have what we saw, with its age
    useUnitStore.getState().ensureOrbat('IND'); look(); const b = all().find((x) => x.nation === 'IND' && x.kind === 'AIR_BASE' && seenOn(x)?.n.length)!, was = JSON.stringify(seenOn(b)!.n);
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => !(u.nation === 'IND' && u.location === b.province)), rev: s.rev + 1 })); ok(JSON.stringify(seenOn(b)!.n) === was, 'it is a memory, not a window');
    week(); ok(seenTurns(seenOn(b)!) === 1 && /seen last turn/.test(baseSays(b)), baseSays(b)); look(); ok(!seenOn(b)!.n.length || seenTurns(seenOn(b)!) > 0, `${baseSays(b)}`);
  });

  run('bases: 3. when a country calls up its army its bases stand where their tags have been', () => {
    for (const [n, foe] of [['IND', null], ['FRA', 'ESP'], ['EGY', 'LBY']] as const) {
      freshCampaign('PAK'); const list = () => all().filter((b) => b.nation === n && !b.lease).map(baseKey).sort().join(), was = list();
      if (foe) useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [[n, foe].sort().join('|')]: { attacker: n, defender: foe, attackerAllies: [], defenderAllies: [], since: 0 } as never }, rev: s.rev + 1 }));
      useUnitStore.getState().ensureOrbat(n); ok(useUnitStore.getState().units.some((u) => u.nation === n) && list() === was, `${n}${foe ? ` at war with ${foe}` : ''}: ${was.split(',').length} bases, none moved`);
    }
  });

  run('bases: 4. a flight to look: once a turn each, seen at once, shot down as often as it says, and they mind', () => {
    freshCampaign('PAK'); look(); const ways = all().filter((b) => b.nation === 'IND' && !seenOn(b)).map((b) => ({ b, p: scoutPlan(b.province) })).filter((x) => x.p.ok); ok(ways.length > 0, `${ways.length} of their unseen bases can be looked at`);
    const { b, p } = ways[0], regard = () => useDiplomacyStore.getState().opinionOf('IND', 'PAK'), r0 = regard(), r = scout(b.province); ok(r.ok && (r.downed || seenTurns(seenOn(b)!) === 0), r.says ?? r.reason ?? '');
    ok(p.peace && (!p.noticed || regard() < r0), `they think ${(regard() - r0).toFixed(1)} of it`); ok(useBaseSight.getState().flew[p.unit!.id] !== undefined && scoutPlan(b.province).unit?.id !== p.unit!.id, 'that squadron has flown for this turn');
    const start = useUnitStore.getState().units; let downed = 0, told = 0, n = 0;
    for (let t = 0; t < 60; t++) { week(); useBaseSight.setState({ flew: {} }); useUnitStore.setState({ units: start }); for (const { b: x } of ways.slice(0, 12)) { const q = scoutPlan(x.province); if (!q.ok) continue; useBaseSight.setState({ flew: {} }); told += q.risk; n++; if (scout(x.province).downed) downed++; } }
    ok(n > 300 && Math.abs(downed - told) / n < 0.05, `${n} flights: ${downed} shot down, ${told.toFixed(0)} foretold`);
    ok(/our own ground/.test(scoutPlan(all().find((x) => x.nation === 'PAK')!.province).why ?? ''), 'over our own ground there is nothing to look for'); ok(!mapEnemies('IND', 'PAK') && SCOUT.most < 1, 'and no war comes of it by itself');
  });

  run('bases: 5. what was seen is in the saved game, and the look round costs next to nothing', () => {
    freshCampaign('USA'); ok(CAMPAIGN.some((s) => s.persist.getOptions().name === 'aetherion-basesight') && CAMPAIGN.some((s) => s.persist.getOptions().name === 'aetherion-grid'), 'sightings and the choice about Power are kept');
    look(); ok(Object.keys(useBaseSight.getState().seen).length > 0, 'something is seen'); freshCampaign('PAK'); ok(Object.keys(useBaseSight.getState().seen).length === 0, 'a new campaign has seen nothing yet'); freshCampaign('USA');
    const t0 = performance.now(); for (let i = 0; i < 10; i++) look(); const ms = (performance.now() - t0) / 10; ok(ms < 60, `${ms.toFixed(1)} ms a turn for the USA`); const size = JSON.stringify(useBaseSight.getState()).length; ok(size < 150_000, `${(size / 1000).toFixed(0)} KB`);
  });
}
