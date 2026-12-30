/** Slice 13h (docs/SPEC_DOMINATION.md 14D): people without a home. Registered from run.ts. */
import { CAMP, HOMES, RUNS } from '@/config/camps';
import { homeless } from '@/sim/homeless';
import { neighbours } from '@/sim/graph';
import { isTown, zoneById, zonesOf } from '@/sim/zones';
import { changeSite, siteById, useBuildingStore } from '@/store/buildings';
import { admit, billOf, campFor, campsOf, campsTurn, groupsOf, nextCamps, nextOf, placesFor, raiseCamp, refusalOf, refuse, setRun } from '@/store/camps';
import { livesIn, useCamps } from '@/store/campState';
import { deadOf, zonePeople } from '@/store/census';
import { begin } from '@/store/disasters';
import { useDisasters } from '@/store/disasterState';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { mixOf } from '@/store/peoples';
import { publishControl } from '@/sim/controlChannel';
import { useUnitStore } from '@/store/unitStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { peopleOf } from '@/store/provinceLife';
import { raze } from '@/store/raze';
import { guestsFrom, useRefugeeStore } from '@/store/refugees';
import { useSimStore } from '@/store/simStore';
import { tearDown, tearOf } from '@/store/tearDown';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { capitalProvinceOf } from '@/sim/territory';

export function campChecks({ run, ok, freshCampaign }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void }) {
  const W = () => useWorldStore.getState().provinces, C = () => useCamps.getState(), at = (w: number) => { useSimStore.setState({ gameHours: w * 168 }); campsTurn(w * 168); }, land = (n: string) => provincesOf(n).map((p) => W().get(p)!).filter((p) => !p.isSea && p.data.population > 0);
  const inner = (n: string) => land(n).find((p) => p.id !== capitalProvinceOf(n) && p.data.population > 3e6 && placesFor({ pid: p.id, nation: n }).size > 2)!.id, whole = (n: string) => land(n).reduce((t, p) => t + peopleOf(p.id), 0), rich = () => useSimStore.setState({ treasury: 5e11 });
  const housed = (n = 200_000, pid = inner('IND')) => { homeless.lost({ pid, n, cause: 'dam' }); const g = groupsOf('IND')[0], z = placesFor(g).get(pid)?.[0] ?? [...placesFor(g).values()][0][0], r = campFor(g.id, z.id); if (!r.ok) throw new Error(r.reason); const id = Object.keys(C().camps).at(-1)!; at(Math.ceil(siteById(id)!.doneAt / 168) + 1); return { pid, z, id }; };
  const camp = (id: string) => C().camps[id];
  run('camps: 1. whoever loses their home becomes a demand with a number, a cause and a deadline, and its places lie near', () => {
    freshCampaign('IND'); rich(); at(1); const pid = inner('IND'); homeless.lost({ pid, n: 3000, cause: 'war' }); ok(!groupsOf('IND').length, 'a few find a bed with relations'); homeless.lost({ pid, n: 90_000, cause: 'war' }); homeless.lost({ pid, n: 10_000, cause: 'war' }); const g = groupsOf('IND'); ok(g.length === 1 && g[0].n === 100_000 && g[0].due === 7 * 168, 'one demand, with six turns');
    const near = new Set([pid, ...neighbours(pid)]), pl = placesFor(g[0]); ok(pl.size > 0 && [...pl].every(([q, l]) => near.has(q) && W().get(q)!.nationId === 'IND' && l.every((z) => !isTown(z))), `${pl.size} provinces at hand, no town among the zones`); ok(!campFor(g[0].id, zonesOf(capitalProvinceOf('IND')!)[0].id).ok || near.has(capitalProvinceOf('IND')!), 'not far away');
    const quake = begin('quake', pid, 168, 1, false)!; const d = groupsOf('IND').filter((x) => x.cause === 'disaster'); ok(quake.homeless < CAMP.least * 2 || (d.length > 0 && d.every((x) => x.due === 5 * 168 && x.why === quake.id)), `a quake leaves ${Math.round(quake.homeless)} outside, with four turns`);
    const other = land('IND').find((p) => p.id !== pid && p.id !== capitalProvinceOf('IND') && p.data.population > 1e6)!.id, before = groupsOf('IND').length, r = raze(other, 'move'); ok(r.ok && groupsOf('IND').length > before && groupsOf('IND').some((x) => x.cause === 'raze' && x.from === other), 'a razed town leaves its people outside where they were sent');
  });
  run('camps: 2. a camp takes them in, they are counted once, and it costs money and food by how it is run', () => {
    freshCampaign('IND'); rich(); at(1); const first = whole('IND'), { z, id } = housed(), later = whole('IND'), zoneNow = zonePeople(z.id), hrs = useSimStore.getState().gameHours; freshCampaign('IND'); rich(); at(1); useSimStore.setState({ gameHours: hrs }); const all = whole('IND'), zoneThen = zonePeople(z.id); ok(zoneNow - zoneThen > 190_000 && Math.abs(later - all) < 3000, `nobody came from nowhere: ${Math.round(zoneNow - zoneThen)} more on the zone, the country ${Math.round(later - all)} (by itself ${Math.round(all - first)})`); freshCampaign('IND'); rich(); at(1); const again = housed(); ok(again.id === id, 'the same again'); ok(camp(id).who[0].n > 199_000 && !groupsOf('IND').length, `${Math.round(livesIn(camp(id)))} have a roof`); const bills = RUNS.map((_, i) => billOf(camp(id), i)); ok(bills.every((b, i) => !i || (b.money > bills[i - 1].money && b.food >= bills[i - 1].food)), bills.map((b) => `$${(b.money / 1e6).toFixed(1)}M`).join(', '));
    const w = useSimStore.getState().gameHours / 168, had = useSimStore.getState().treasury, due = nextCamps('IND'); at(w + 1); ok(due > 0 && Math.abs(had - useSimStore.getState().treasury - due) < 1, 'what was said is what is paid');
  });
  run('camps: 3. left outside they die, more in the cold, and it costs us; run badly a camp sickens, run well it heals and they take root', () => {
    const outside = (n: string, w: number) => { freshCampaign(n); rich(); at(w); const cold = land(n).filter((p) => p.data.population > 2e5).sort((a, b) => Math.abs(b.centroid[1]) - Math.abs(a.centroid[1]))[0].id; homeless.lost({ pid: cold, n: 200_000, cause: 'war' }); for (let i = 1; i < 6; i++) at(w + i); const soon = deadOf(n).homeless ?? 0; at(w + 6); at(w + 7); return { soon, late: deadOf(n).homeless ?? 0 }; };
    const winter = outside('RUS', 45), summer = outside('RUS', 22); ok(!winter.soon && winter.late > summer.late && summer.late > 0, `nobody before the time is up, then ${winter.late} in winter and ${summer.late} in summer`);
    freshCampaign('IND'); rich(); at(1); const pid = inner('IND'); homeless.lost({ pid, n: 300_000, cause: 'war' }); const anger = usePoliticsStore.getState().resentment[pid] ?? 0; for (let i = 2; i < 20; i++) at(i); ok((usePoliticsStore.getState().resentment[pid] ?? 0) > anger && useDisasters.getState().list.some((d) => d.kind === 'fever' && d.nation === 'IND'), 'anger there, and an epidemic that spreads to our own');
    const after = (run_: number) => { freshCampaign('IND'); rich(); at(1); const { id } = housed(); setRun(id, run_); const w = useSimStore.getState().gameHours / 168; for (let i = 1; i <= 12; i++) at(w + i); return { ...camp(id) }; }, bare = after(0), best = after(3); ok(bare.dead > best.dead * 4 && bare.sick > 0.3 && best.sick < 0.05, `bare: ${bare.dead} dead, sick ${bare.sick.toFixed(2)}; very good: ${best.dead}, ${best.sick.toFixed(2)}`); ok(best.settled > bare.settled * 8, 'and there they take root');
  });
  run('camps: 4. kept up very well it grows: a settlement, a village or a suburb, and a town of its own; or by hand, for money', () => {
    freshCampaign('IND'); rich(); at(1); const { z, id, pid } = housed(); setRun(id, 3); let w = useSimStore.getState().gameHours / 168; const words: string[] = []; for (let i = 0; i < 110; i++) { rich(); const c = Object.values(C().camps).find((x) => x.zone === z.id); if (!c) break; if (words.at(-1) !== c.code) { words.push(c.code); setRun(c.id, 3); } at(++w); }
    ok(words.join() === 'CIV-03,SOC-03,SOC-01,SOC-02' && isTown(zoneById(z.id)!) && zonesOf(pid).filter(isTown).length === 2, `${words.join(' > ')} > town after ${w} turns, ${Math.round(zonePeople(z.id))} people`); ok(!(useBuildingStore.getState().sites[pid] ?? []).some((s) => s.zone === z.id && s.code in HOMES), 'nothing is left of the works under it');
    freshCampaign('IND'); ok(!isTown(zoneById(z.id)!), 'a new campaign begins without that town'); rich(); at(1); const b = housed(), had = useSimStore.getState().treasury, n = nextOf(camp(b.id)), r = raiseCamp(b.id); ok(r.ok && Math.abs(had - useSimStore.getState().treasury - n.cost) < 1, `by hand for $${(n.cost / 1e6).toFixed(0)}M`); at(useSimStore.getState().gameHours / 168 + 1); ok(Object.values(C().camps).some((x) => x.zone === b.z.id && x.code === 'SOC-03' && livesIn(x) > 190_000), 'it is a settlement with the same people'); ok(changeSite('1:NO#1', 'SOC-01') === null, 'nothing comes of nothing');
  });
  run('camps: 5. at the border we are asked: let in they come with their people and faith, turned away it has a price, and they go on', () => {
    freshCampaign('IND'); rich(); at(1); const src = provincesOf('PAK').find((p) => !W().get(p)!.isSea && peopleOf(p) > 2e6)!, there = peopleOf(src); ok(homeless.come('PAK', 'IND', 150_000, src), 'they come'); let g = groupsOf('IND')[0]; ok(!!g.border && neighbours(g.pid).some((q) => W().get(q)!.nationId === 'PAK') && peopleOf(src) === there, `they stand at ${W().get(g.pid)!.name}, nobody has moved`);
    const was = peopleOf(g.pid), top = mixOf(src)[0], part = () => mixOf(g.pid).find((x) => x.c === top.c && x.f === top.f)?.share ?? 0, less = part(); ok(admit(g.id).ok && peopleOf(src) < there - 140_000 && peopleOf(g.pid) > was + 140_000 && guestsFrom('IND', 'PAK') > 140_000, 'let in, they are people of ours'); ok(part() > less, `more ${top.c} ${top.f} there than before`); ok(groupsOf('IND')[0].due > 0 && !groupsOf('IND')[0].border, 'and they need a roof');
    freshCampaign('IND'); at(1); homeless.come('PAK', 'IND', 150_000, src); g = groupsOf('IND')[0]; const r = refusalOf(g), op = useDiplomacyStore.getState().opinionOf('PAK', 'IND'); ok(r.dead > 0 && r.onward.length > 0 && !r.onward.includes('IND') && refuse(g.id).ok, `turned away: ${r.dead} die, the rest go to ${r.onward[0]}`); ok(useDiplomacyStore.getState().opinionOf('PAK', 'IND') < op && (Object.values(C().groups).some((x) => x.home === 'PAK') || guestsFrom(r.onward[0], 'PAK') > 0), `they remember, and knock elsewhere: ${Object.values(C().groups).map((x) => `${x.nation} ${Math.round(x.n)}`).join() || 'nobody'}, at home ${Math.round(guestsFrom('PAK', 'PAK'))}, went on from ${r.onward.join()}`);
    freshCampaign('IND'); at(1); homeless.come('PAK', 'IND', 150_000, src); for (let i = 2; i < 9; i++) at(i); ok(!groupsOf('IND').some((x) => x.border), 'nobody waits at the border for ever');
  });
  run('camps: 6. when their home is safe most go back, the longer they stayed the fewer; a camp torn down drives them out again', () => {
    freshCampaign('IND'); rich(); at(1); const pid = inner('IND'), d = begin('quake', pid, 168, 1, false)!; const go = (stay: number) => { freshCampaign('IND'); rich(); at(1); homeless.lost({ pid, n: 200_000, cause: 'disaster', why: d.id }); const g = groupsOf('IND')[0], z = [...placesFor(g).values()][0][0]; campFor(g.id, z.id); useDisasters.setState({ list: [{ ...d, over: undefined }] }); const id = Object.keys(C().camps)[0]; let w = Math.ceil(siteById(id)!.doneAt / 168); at(++w); setRun(id, 2); for (let i = 0; i < stay; i++) at(++w); useDisasters.setState({ list: [{ ...d, done: { rebuild: w * 168 } }] }); for (let i = 0; i < 60; i++) at(++w); return Object.values(C().camps).find((c) => c.zone === z.id)?.settled ?? 0; };
    const soon = go(2), late = go(50); ok(soon > 5000 && soon < 60_000 && late > soon * 1.5, `${Math.round(soon)} stay after a short time, ${Math.round(late)} after a year`);
    freshCampaign('IND'); rich(); at(1); const { id } = housed(), t = tearOf(id, 'IND')!; ok((t.driven ?? 0) > 190_000 && t.anger > 5, `${t.driven} would stand outside, anger ${t.anger.toFixed(0)}`); tearDown(id, 'IND'); ok(!C().camps[id] && groupsOf('IND').some((g) => g.cause === 'camp' && g.n > 190_000), 'and they do');
  });
  run('camps: 7. the others face the same: the rich house theirs, the poor and harsh often fail, and some of those move on; and a war drives people over the border', () => {
    const cared = (n: string) => { freshCampaign('IND'); at(1); const pid = land(n).filter((p) => placesFor({ pid: p.id, nation: n }).size).sort((a, b) => b.data.population - a.data.population)[0].id; homeless.lost({ pid, n: 150_000, cause: 'war' }); for (let i = 2; i < 12; i++) at(i); return { left: groupsOf(n).reduce((t, g) => t + g.n, 0), dead: deadOf(n).homeless ?? 0 }; }, de = cared('DEU'), af = cared('AFG'); ok(de.left < 1000 && de.dead <= af.dead, `Germany leaves ${Math.round(de.left)} outside, Afghanistan ${Math.round(af.left)}`);
    freshCampaign('IND'); at(1); const dip = useDiplomacyStore.getState(); dip.addCasusBelli('RUS', 'UKR', 'test', 'refusedUltimatum'); dip.aiAct('RUS', 'UKR', 'declare_war', 'test'); const lostLand = land('UKR').slice(0, 6).map((p) => p.id); useUnitStore.setState((s) => { const control = { ...s.control }; for (const p of land('UKR').slice(0, 6)) control[p.id] = 'RUS'; return { control }; }); publishControl(new Map(), new Map([['RUS>UKR', lostLand]])); useRefugeeStore.setState({ lastMonth: 0 }); useRefugeeStore.getState().tick(720 * 2); const c = useRefugeeStore.getState().camps; ok(Object.keys(c).every((k) => c[k] >= 0), `${Object.keys(c).length} flows, none below nought`); ok(Object.values(C().groups).some((g) => g.home === 'UKR') || Object.keys(c).some((k) => k.startsWith('UKR>')), 'the war drives people out of Ukraine'); publishControl(new Map(), new Map());
    ok(campsOf('DEU').every((x) => x.run >= 1), 'who can pay runs them properly');
  });

  run('camps: 8. the others send a clinic to a sick camp, and sickness gets out of one camp in a country at a time', () => {
    freshCampaign('IND'); at(1); const pids = land('KEN').filter((p) => placesFor({ pid: p.id, nation: 'KEN' }).size).slice(0, 3).map((p) => p.id); for (const pid of pids) homeless.lost({ pid, n: 60_000, cause: 'war' }); for (let i = 2; i < 40 && campsOf('KEN').length < 2; i++) at(i);
    const mine = campsOf('KEN'); ok(mine.length > 0, `${mine.length} camps in Kenya`); useCamps.setState((s) => ({ camps: Object.fromEntries(Object.entries(s.camps).map(([k, c]) => [k, c.nation === 'KEN' ? { ...c, run: 0, sick: 0.8 } : c])) }));
    const w = Math.round(useSimStore.getState().gameHours / 168); for (let i = 1; i < 15; i++) at(w + i); const ill = useDisasters.getState().list.filter((d) => d.kind === 'fever' && d.nation === 'KEN').length;
    ok(ill <= 1, `${ill} epidemic out of them in fourteen turns`); ok(campsOf('KEN').filter((c) => livesIn(c) > 0).every((c) => c.sick < 0.8), 'and they get better');
  });
}
