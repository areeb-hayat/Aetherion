/** SPEC_CLEAR_PLAY 6, the flow: from the target to the word in four clicks, for each arm; who goes can be changed, the odds follow, one plan holds one arm, and it can be thought better of. */
import { controllerOf, onZone, useUnitStore } from '@/store/unitStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { frontierWith } from '@/store/landWar';
import { useAttack, type Arm } from '@/store/attackOpen';
import { chooseArm, openAttack, targetAt, toggleGoer } from '@/store/attackFlow';
import { askOrder, confirmNow } from '@/store/askOrder';
import { clickUnit } from '@/features/units/orderMove';
import { undoLast } from '@/store/undo';
import { aimOf, mainZone } from '@/store/zonePlace';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { isLake, landZones } from '@/sim/zones';
import { ZONE_CAP } from '@/config/combatDictionary';
import { domainOfType, type Unit } from '@/sim/units';
import { launcherById } from '@/store/silos';
import { neighbours } from '@/sim/graph';

type Run = (name: string, f: () => void) => void; type Ok = (v: boolean, says: string) => void;
export function attackChecks(run: Run, ok: Ok, freshCampaign: (id: string) => void) {
  const U = () => useUnitStore.getState(), now = () => useAttack.getState().now, bar = () => useUIStore.getState().confirm;
  const war = () => { freshCampaign('PAK'); useSimStore.setState({ treasury: 5e10 }); U().ensureOrbat('IND'); const d = useDiplomacyStore.getState(); d.addCasusBelli('PAK', 'IND', 'testing'); d.act('declare_war', 'IND'); };
  const front = () => frontierWith('IND', 'PAK').filter((p) => [...neighbours(p)].some((q) => controllerOf(q) === 'PAK'));
  const armOf = (u: Unit): Arm => { const x = domainOfType(u.type); return x === 'land' || x === 'naval' ? x : 'air'; };
  /** Four clicks: the place, Attack, the arm, the word. */
  const click = (pid: number, arm: Arm) => { useUIStore.getState().select(pid); const t = targetAt(pid); if (t === undefined) return false; openAttack(pid, { zone: t }); if (now()?.arm !== arm) chooseArm(arm); return now()?.arm === arm; };

  run('attack: 1. target to word in four clicks, for each arm', () => {
    war(); const at = front();
    for (const arm of ['land', 'air', 'naval'] as const) {
      const pid = at.find((p) => click(p, arm) && !bar()!.why); useUIStore.getState().setConfirm(null);
      ok(pid !== undefined, `${arm}: somewhere on the front it can be done`); if (pid === undefined) continue;
      click(pid, arm); const f = now()!, c = bar()!, before = JSON.stringify(U().units);
      ok(f.picked.length > 0 && f.picked.every((id) => armOf(launcherById(id)!) === arm), `${arm}: ${f.picked.length} of ${f.choices[arm].goers.length} are picked for us, all of that arm`);
      ok(!!c.detail && !/undefined|NaN/.test(c.title + c.detail), `${c.title}: ${c.detail}`);
      confirmNow(); ok(!bar() && !now() && JSON.stringify(U().units) !== before, `${arm}: the word is given and it happens`);
      ok(arm === 'land' ? f.picked.some((id) => { const u = U().units.find((x) => x.id === id); return !!u && (aimOf(u) === f.zone || u.order?.kind === 'MOVE'); }) : f.picked.some((id) => launcherById(id)?.struckAt !== undefined || (launcherById(id)?.salvos ?? 9) < 9 || !launcherById(id)), `${arm}: those who were picked are the ones who went`);
    }
  });

  run('attack: 2. who goes is ours to say, and the odds follow', () => {
    war(); const pid = front().find((p) => click(p, 'land') && !bar()!.why && now()!.choices.land.goers.length > 3 && bar()!.odds && now()!.picked.length > 1)!; ok(pid !== undefined, 'a place with a choice');
    click(pid, 'land'); const full = [...now()!.picked], share = bar()!.odds!.share, place = now()!.choices.land.goers.map((g) => g.id).join();
    for (const id of full.slice(1)) toggleGoer(id); const one = bar()!.odds?.share ?? 0; ok(now()!.picked.length === 1 && one <= share, `with one of ${full.length} the chance is ${Math.round(one * 100)}, with all ${Math.round(share * 100)}`);
    ok(now()!.choices.land.goers.map((g) => g.id).join() === place, 'nobody changes his place in the row');
    toggleGoer(full[0]); ok(!!bar()!.why && !!now(), `with nobody it waits: "${bar()!.why}"`); confirmNow(); ok(!U().units.some((u) => full.includes(u.id) && u.order), 'and nobody goes');
    click(pid, 'land'); const out = now()!.choices.land.goers.map((g) => g.id).find((id) => !now()!.picked.includes(id))!; clickUnit([out]); ok(now()!.picked.includes(out), 'clicked on the map, he goes along'); clickUnit([out]); ok(!now()!.picked.includes(out), 'clicked again, he stays');
    const m = useUnitMarkerStore.getState(); ok(m.group.length === now()!.picked.length || m.selectedUnit === now()!.picked[0], 'those who go are the ones lit on the map');
    chooseArm('air'); ok(now()!.picked.every((id) => armOf(launcherById(id)!) === 'air'), 'another arm, another plan: never both in one'); chooseArm('land');
    useUIStore.getState().setConfirm(null); ok(!now() && !useUnitMarkerStore.getState().group.length && !useUnitMarkerStore.getState().selectedUnit, 'Cancel puts all of it away');
  });

  run('attack: 3. picked first or last, it is the same bar, and it can be taken back until the turn ends', () => {
    war(); const pid = front().find((p) => click(p, 'land') && !bar()!.why && now()!.picked.length > 1)!, two = now()!.picked.slice(0, 2); useUIStore.getState().setConfirm(null);
    useUnitMarkerStore.getState().setGroup([...two]); askOrder(pid); ok(now()?.arm === 'land' && now()!.picked.join() === two.join() && !!bar()?.attack, 'a box drawn first, the place after: the same bar, with them in it');
    const where = JSON.stringify(two.map((id) => { const u = U().units.find((x) => x.id === id)!; return [u.location, u.zone, u.order, u.aim]; })); confirmNow();
    const went = JSON.stringify(two.map((id) => { const u = U().units.find((x) => x.id === id)!; return [u.location, u.zone, u.order, u.aim]; })); ok(went !== where, 'they go');
    undoLast(); ok(JSON.stringify(two.map((id) => { const u = U().units.find((x) => x.id === id)!; return [u.location, u.zone, u.order, u.aim]; })) === where, 'and come back when it is undone');
    const mine = front()[0] !== undefined ? [...neighbours(front()[0])].find((q) => controllerOf(q) === 'PAK')! : 0; useUIStore.getState().select(mine); ok(targetAt(mine) === undefined || controllerOf(mine) !== 'PAK', 'a quiet place of ours is nothing to attack');
    const free = (x: Unit) => landZones(x.location).find((z) => z.id !== (x.zone ?? mainZone(x.location)) && !isLake(z) && onZone(U().units, 'PAK', z.id, x.id) < ZONE_CAP)?.id;
    // one of ours steps over to the next zone of the place it stands in: one click, and the word
    const u = U().units.find((x) => x.nation === 'PAK' && x.type === 'INFANTRY' && !x.order && landZones(x.location).length > 2 && free(x) !== undefined)!, to = free(u)!;
    useUnitMarkerStore.setState({ group: [], selectedUnit: u.id }); useZoneSelect.setState({ pid: u.location, zone: to }); askOrder(u.location); const said = bar()?.title; if (bar()) confirmNow();
    ok(U().units.find((x) => x.id === u.id)!.zone === to, `one of ours steps to another zone of its province by a click: ${said}`);
    freshCampaign('PAK'); ok(frontierWith('IND', 'PAK').every((p) => targetAt(p) === undefined), 'at peace nothing of theirs can be attacked');
  });
}
