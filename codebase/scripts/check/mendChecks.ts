/** Repair and second hits (docs/SPEC_CLEAR_PLAY.md 7): what is hit while it is built is lost, what is hit again gets worse, a repair that is hit is undone; and everything damaged has its button wherever it is seen. */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { strongOf } from '@/config/health';
import { WORKS_AS } from '@/config/installations';
import { STOCK_IDS, type StockId } from '@/config/stockpiles';
import { BrokenCard, DamagedList } from '@/features/district/Broken';
import { BuildingsSection } from '@/features/district/BuildingsSection';
import { ZoneCard } from '@/features/district/ZoneCard';
import { WorksCard } from '@/features/hud/WorksCard';
import { BaseHealth } from '@/features/units/Stationed';
import { zonesOf } from '@/sim/zones';
import { strikeSays } from '@/store/askOrder';
import { baseState, hitBase, mendBases, repairBase } from '@/store/baseHealth';
import { build, buildOptions, developmentsAt, hitBuilding, nextHit, repair, stateWord, tickBuildings, upgrade, useBuildingStore } from '@/store/buildings';
import { brokenAll, brokenAt, brokenIn, mendMany, mendSum } from '@/store/damage';
import { depositsOf } from '@/store/deposits';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { strikeGround } from '@/store/groundHurt';
import { useSimStore } from '@/store/simStore';
import { stockOf, useStockpiles } from '@/store/stockpiles';
import { controllerOf, usableBases, useUnitStore } from '@/store/unitStore';
import { warMap } from '@/store/warMap';
import { jobOf } from '@/store/works';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { planStrike, strikeZone } from '@/store/zoneStrike';
import { neighbours } from '@/sim/graph';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|pillaged/;

export function mendChecks({ run, ok, freshCampaign }: Kit) {
  const cash = () => useSimStore.getState().treasury, hours = () => useSimStore.getState().gameHours, set = (h: number) => useSimStore.setState({ gameHours: h });
  const fill = (n: string, but: Partial<Record<StockId, number>> = {}) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, but[id] ?? 1e6])) as never }, rev: s.rev + 1 }));
  const html = (c: unknown, props: Record<string, unknown> = {}): string => renderToStaticMarkup(createElement(c as ComponentType<Record<string, unknown>>, props)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const rich = (n = 'PAK') => { freshCampaign(n); useSimStore.setState({ treasury: 1e12 }); fill(n); };
  const place = (code: string, n = 'PAK') => provincesOf(n).find((p) => buildOptions(p).some((o) => o.ok && o.code === code))!;
  const view = (id: string) => developmentsAt(Number(id.split(':')[0])).find((d) => d.id === id);
  /** One of ours that stands finished. */
  const standing = (code = 'IND-01') => { const pid = place(code), id = build(code, pid).id!; useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: s.sites[pid].map((x) => (x.id === id ? { ...x, since: -1e5, doneAt: -1 } : x)) } })); return { pid, id }; };

  run('mend: 1. a strong hit makes a building stand still, a second leaves nothing; a light one only takes health; hit while it is built it is lost, hit while it is repaired the repair is lost', () => {
    rich(); const { pid, id } = standing(), h = hours();
    ok(nextHit(view(id)!, 0.3) === 'worse' && hitBuilding(id, 'strike', h, 0.3) === 'worse' && view(id)!.output === 1, 'a light hit: it goes on working'); const one = view(id)!;
    ok(/still working/.test(stateWord(one)) && nextHit(one, 0.5) === 'damaged' && hitBuilding(id, 'strike', h, 0.5) === 'damaged' && view(id)!.output === 0, 'under half it stands still'); const two = view(id)!;
    ok(/stands still/.test(stateWord(two)) && two.health! < one.health! && two.repairCost! > one.repairCost! * 1.5 && two.repairDays! > one.repairDays! && two.repairBag!.METAL! > one.repairBag!.METAL!, `the repair is dearer and longer: ${Math.round(one.repairCost! / 1e6)} to ${Math.round(two.repairCost! / 1e6)} million`);
    const m0 = cash(); ok(repair(id).ok && cash() < m0 && view(id)!.state === 'repairing', 'the repair begins'); const m1 = cash();
    ok(nextHit(view(id)!, 0.1) === 'undone' && hitBuilding(id, 'strike', h, 0.1) === 'undone' && view(id)!.state === 'pillaged' && view(id)!.health! < two.health! && cash() === m1 && !jobOf(`fix:${id}`), 'a hit undoes it, and what was paid is gone');
    ok(nextHit(view(id)!) === 'destroyed' && hitBuilding(id, 'strike', h) === 'destroyed' && !view(id), 'and one more leaves nothing of it');
    const farm = strongOf('RES-04'), works = strongOf('IND-01'), bunker = strongOf('MIL-10'); ok(farm < works && works < bunker && strongOf('IND-01', 3) > works, `a farm ${farm}, a steelworks ${works}, a bunker ${bunker}`);
    // while it is being built
    const p2 = place('IND-01'), b = build('IND-01', p2).id!, m2 = cash(); ok(nextHit(view(b)!) === 'lost' && hitBuilding(b, 'strike', h) === 'lost' && !view(b) && !jobOf(b) && cash() === m2, 'a site that is hit is gone, and nothing comes back');
    // while it is being raised
    const u = standing('MIL-09'); if (upgrade(u.id).ok) { const m3 = cash(); ok(hitBuilding(u.id, 'strike', h, 1) === 'damaged' && !view(u.id)!.raising && !jobOf(`up:${u.id}`) && cash() === m3, 'hit while it is raised: damaged, and the new level is lost'); }
    // what came with the country
    const old = provincesOf('PAK').flatMap((p) => developmentsAt(p)).find((d) => d.code === null && d.state === 'intact' && d.kind !== 'Fortification')!;
    for (let i = 0; i < 9 && !view(old.id)!.gone && nextHit(view(old.id)!) !== 'destroyed'; i++) hitBuilding(old.id, 'strike', h); ok(hitBuilding(old.id, 'strike', h) === 'destroyed' && view(old.id)!.gone === true && stateWord(view(old.id)!) === 'destroyed' && hitBuilding(old.id, 'strike', h) === null, `${old.kind}: destroyed, to be built again, and there is nothing left to hit`); void pid;
  });

  run('mend: 2. a base goes the same way, and a base being built that is hit is lost', () => {
    rich(); const base = usableBases('PAK', 'AIR_BASE')[0].province, S = () => baseState(base, 'AIR_BASE'), job = `mend:${base}:${WORKS_AS.AIR_BASE}`;
    ok(hitBase(base, 'AIR_BASE', 0.3).did === 'worse' && !S().out, 'a light hit: it goes on working'); while (!S().out) hitBase(base, 'AIR_BASE', 0.5); ok(S().out, 'under half it is out of work'); const c1 = S().cost;
    ok(hitBase(base, 'AIR_BASE', 0.1).did === 'worse' && S().cost > c1, `hit again it takes more to put right: ${Math.round(c1 / 1e6)} to ${Math.round(S().cost / 1e6)} million`);
    ok(repairBase(base, 'AIR_BASE').ok && !!jobOf(job), 'the repair begins'); const m = cash(); ok(hitBase(base, 'AIR_BASE', 0.1).did === 'undone' && S().turns === null && !jobOf(job) && cash() === m, 'a hit undoes it, and what was paid is gone');
    ok(hitBase(base, 'AIR_BASE', 2).did === 'destroyed' && !useUnitStore.getState().installations.some((i) => i.province === base && i.kind === 'AIR_BASE') && S().health === 1, 'one more, and there is no base there any more');
    const b2 = usableBases('PAK', 'AIR_BASE')[0].province; hitBase(b2, 'AIR_BASE', 0.7); repairBase(b2, 'AIR_BASE'); for (let i = 0; i < 80; i++) { set(hours() + 24); mendBases(hours()); }
    ok(baseState(b2, 'AIR_BASE').health === 1, 'repaired, it is whole');
  });

  run('mend: 3. a strike says before it what the hit would do to the state it finds, and does that', () => {
    rich(); useDiplomacyStore.getState().act('declare_war', 'IND'); useUnitStore.getState().ensureOrbat('PAK'); useUnitStore.getState().ensureOrbat('IND'); set(200);
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.nation === 'PAK'), rev: s.rev + 1 }));
    const ours = (p: number) => controllerOf(p) === 'PAK', at = [...useWorldStore.getState().provinces.values()].find((p) => !p.isSea && controllerOf(p.id) === 'IND' && [...neighbours(p.id)].some(ours) && zonesOf(p.id).some((z) => !z.g.includes('urban') && !z.g.includes('lake') && !developmentsAt(p.id).some((d) => d.zone === z.id)))!.id, home = [...neighbours(at)].find(ours)!;
    const close = (z: { c: readonly number[] }, pid: number) => Math.min(...zonesOf(pid).map((q) => Math.hypot(q.c[0] - z.c[0], q.c[1] - z.c[1])));
    const field = zonesOf(at).filter((z) => !z.g.includes('urban') && !z.g.includes('lake') && !developmentsAt(at).some((d) => d.zone === z.id)).sort((a, b) => close(a, home) - close(b, home))[0], gun = useUnitStore.getState().units.find((u) => u.type === 'ARTILLERY')!;
    const near = zonesOf(home).filter((z) => !z.g.includes('lake')).sort((a, b) => Math.hypot(a.c[0] - field.c[0], a.c[1] - field.c[1]) - Math.hypot(b.c[0] - field.c[0], b.c[1] - field.c[1]))[0];
    const ready = () => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === gun.id ? { ...u, location: home, zone: near.id, order: undefined, strength: 1, struckAt: undefined } : u)), rev: s.rev + 1 }));
    const id = `${at}:IND-01#9999`, site = (doneAt: number) => useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [id]: undefined as never }, sites: { ...s.sites, [at]: [...(s.sites[at] ?? []).filter((x) => x.id !== id), { id, code: 'IND-01', pid: at, nation: 'IND', since: -1e4, doneAt, zone: field.id, cost: 1e9, days: 100 }] } }));
    const says = () => { ready(); const p = planStrike([gun.id], field.id); return p.ok ? strikeSays(p) : `REFUSED ${p.reason}`; }, hit = () => { for (let i = 0; i < 30; i++) { ready(); const r = strikeZone([gun.id], field.id); if (!r.ok) return `REFUSED ${r.reason}`; if (r.hit) return r.says!; set(hours() + 168); } return 'never hit'; };
    const clean = () => useBuildingStore.setState((s) => { const hurt = { ...s.hurt }; delete hurt[id]; return { hurt }; });
    site(1e9); clean(); let w = says(); ok(/still being built, a hit ends it: steelworks/.test(w) && !WORDS.test(w), w); w = hit(); ok(/Steelworks lost while it was being built/.test(w) && !view(id), w);
    site(-1); clean(); w = says(); ok(/steelworks/.test(w), w); w = hit(); ok(/Steelworks damaged/.test(w) && view(id)!.state === 'pillaged' && view(id)!.output === 1, w);
    w = says(); ok(/knocks out: steelworks/.test(w), w); w = hit(); ok(/Steelworks knocked out/.test(w) && view(id)!.output === 0, w);
    useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [id]: { ...s.hurt[id], state: 'repairing', repairFrom: hours(), until: 1e9 } } })); w = says(); ok(/under repair, a hit undoes it: steelworks/.test(w), w); w = hit(); ok(/Steelworks its repair undone/.test(w) && view(id)!.state === 'pillaged', w);
    w = says(); ok(/a hit leaves nothing of it: steelworks/.test(w), w); w = hit(); ok(/Steelworks destroyed/.test(w) && !view(id), w);
  });

  run('mend: 4. every damaged thing has the same button on the card of its zone, of its province, of itself, on the map and in the list, and the reason where it cannot', () => {
    rich(); const { pid, id } = standing(), base = usableBases('PAK', 'AIR_BASE')[0].province, raw = provincesOf('PAK').find((p) => p !== pid && p !== base && depositsOf(p).length > 0)!, zone = depositsOf(raw)[0].zone;
    hitBuilding(id, 'strike', hours()); hitBase(base, 'AIR_BASE', 0.7); strikeGround(zone, 'strike', hours());
    const list = brokenAll(); ok(list.length === 3 && list.every((b) => b.price.cost > 0 && b.zone !== null), `all three are in the list, the worst first: ${list.map((b) => `${b.name} in ${b.place}, ${b.state}`).join('; ')}`);
    const button = (b: (typeof list)[number]) => `Repair, $${(b.price.turns === 1 ? b.price.cost : b.price.money) >= 1e9 ? '' : ''}`, all = html(DamagedList), three: string[] = [];
    for (const b of list) {
      const z = html(ZoneCard, { pid: b.pid, zone: b.zone, onBuild: () => {} }), p = html(BuildingsSection, { pid: b.pid }), own = b.key.startsWith('base:') ? html(BaseHealth, { pid: b.pid, kind: 'AIR_BASE' }) : b.key.startsWith('ground:') ? z : html(WorksCard, { pid: b.pid, id: b.key }), mark = html(BrokenCard, { pid: b.pid });
      const price = /Repair, (\$[^,]*(?: a turn, [a-z0-9]+ turns?|, one turn))/.exec(mark)?.[1] ?? 'none'; three.push(`${b.name}: ${price}`);
      ok([z, p, own, all].every((x) => x.includes(`Repair, ${price}`)), `${b.name}: ${button(b).slice(0, 6)}, ${price}, in all the places: ${[z, p, own, all].map((x) => x.includes(`Repair, ${price}`)).join()}`);
      for (const x of [z, p, own, mark, all]) ok(!WORDS.test(x), `plain words: ${WORDS.exec(x)?.[0]}`);
    }
    const map = warMap({ alt: 0.05, w: 1920, h: 1080, project: (x: number, y: number, o: { x: number; y: number }) => { o.x = ((x * 40) % 1900 + 1900) % 1900; o.y = ((y * 40) % 1000 + 1000) % 1000; return true; }, panels: [], picked: [], standing: new Set(), units: true, living: true } as never).marks.filter((m) => m.kind === 'broken');
    ok(new Set(list.map((b) => b.pid)).size === map.length, `a mark for each on the map: ${map.map((m) => (m as { says: string }).says).join(' | ')}`);
    // why it cannot
    const need = brokenAt(pid, id)!; fill('PAK', { METAL: 0 }); const short = brokenAt(pid, id)!; ok(!!short.reason && /material/i.test(short.reason) && html(DamagedList).includes('Get materials'), `short of a good: ${short.reason}`); fill('PAK');
    useUnitStore.setState((s) => ({ control: { ...s.control, [pid]: 'IND' }, rev: s.rev + 1 })); ok(brokenAt(pid, id)!.reason === 'The enemy holds it', brokenAt(pid, id)!.reason!); useUnitStore.setState((s) => { const control = { ...s.control }; delete control[pid]; return { control, rev: s.rev + 1 }; });
    // several at one word
    const m0 = cash(), s0 = stockOf('PAK', 'METAL'), now = brokenAll(), sum = mendSum(now), r = mendMany(now.map((b) => b.key)); ok(r.done === 3 && Math.abs(m0 - cash() - sum.money) < 1 && s0 - stockOf('PAK', 'METAL') > 0, `three at once for the sum of their first turns: ${Math.round((m0 - cash()) / 1e6)} million`);
    ok(brokenAll().every((b) => !!b.mending && b.reason === null) && brokenIn(pid)[0].mending!.turns === need.price.turns && !/Repair, \$/.test(html(DamagedList)), 'all under way, each with its turns, and no button any more'); void three;
  });

  run('mend: 5. the others pay for their repairs by the turn, and take their time over them', () => {
    freshCampaign('PAK'); const n = 'FRA', d = provincesOf(n).flatMap((p) => developmentsAt(p)).find((x) => x.code === null && x.state === 'intact' && x.kind !== 'Fortification')!;
    fill(n); hitBuilding(d.id, 'strike', hours()); let began = 0, whole = 0;
    for (let i = 1; i < 400 && !whole; i++) { set(hours() + 24); tickBuildings(hours()); const v = view(d.id)!; if (!began && v.state === 'repairing') { began = i; ok(jobOf(`fix:${d.id}`)?.nation === n, 'its own till holds the job'); } if (began && v.state === 'intact') whole = i; }
    ok(began >= 28 && whole - began >= 14, `begun after ${began} days, whole after ${whole}`);
  });
}
