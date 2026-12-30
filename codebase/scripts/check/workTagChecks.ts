/** Slice 12 of docs/SPEC_CLEAR_PLAY.md (9c): one sign for each thing, a tag on the map for everything that is being built or made, and marches that can be seen. Registered from run.ts. */
import { playerActor } from '@/store/diplomacyStore';
import { readFileSync } from 'node:fs';
import { DESIGNS, isKit, MISSILES } from '@/config/armsDictionary';
import { BUILDINGS } from '@/config/buildings';
import { DEV_SLOT_ORDER } from '@/config/infrastructure';
import { INSTALLATION_LABEL, type InstallationKind } from '@/config/installations';
import { TAGS_NEAR } from '@/config/mapArt';
import { ORE_OF_CODE } from '@/config/ores';
import { PROJECT_IDS } from '@/config/projects';
import { TECHS } from '@/config/research';
import { LINKS } from '@/config/roads';
import * as Sg from '@/config/signs';
import { UNIT_TYPES } from '@/config/units';
import { warMap, resetWarMap, orderWays, type View, type WorkMark } from '@/store/warMap';
import { tagText } from '@/features/war/OrderWays';
import { build } from '@/store/buildings';
import { startMaking, plantsOf, plantView, setStudy } from '@/store/plants';
import { inView } from '@/store/sight';
import { useSimStore } from '@/store/simStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { FIND_GROUPS } from '@/store/mapFind';
import { STOCK_IDS } from '@/config/stockpiles';
import { useStockpiles } from '@/store/stockpiles';
import { useWorks } from '@/store/works';
import { TAGGED, workTags } from '@/store/workTags';
import { useWorldStore } from '@/store/worldStore';
import { ART } from '@/ui/icons/art';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };

export function workTagChecks({ run, ok, freshCampaign }: Kit) {
  const W = () => useWorldStore.getState().provinces, U = () => useUnitStore.getState(), X = () => useWorks.getState(), hours = () => useSimStore.getState().gameHours;
  const eye = (at: readonly number[], alt: number, more: Partial<View> = {}): View => { const w = 1920, h = 1080, k = h / (alt * 0.6886); return { alt, w, h, project: (a, b, o) => { o.x = w / 2 + (a - at[0]) * k; o.y = h / 2 - (b - at[1]) * k; return true; }, panels: [{ l: 0, r: 170, t: 0, b: 1080 }], standing: new Set(), units: true, works: true, picked: [], ...more }; };
  const rich = (n: string) => { useSimStore.setState({ treasury: 5e12 }); useStockpiles.setState((s) => ({ stocks: { ...s.stocks, [n]: Object.fromEntries(STOCK_IDS.map((g) => [g, 1e6])) } }) as never); };
  const mine = (n: string) => [...W().values()].filter((p) => !p.isSea && p.nationId === n && controllerOf(p.id) === n);
  const clash = (v: View, marks: ReturnType<typeof warMap>['marks']) => { const p = { x: 0, y: 0 }, b = marks.map((m) => { v.project(m.at[0], m.at[1], p); return { m, l: p.x + m.dx - m.w / 2, r: p.x + m.dx + m.w / 2, t: p.y + m.dy - m.h / 2, b: p.y + m.dy + m.h / 2 }; }); let n = 0; for (let i = 0; i < b.length; i++) for (let j = 0; j < i; j++) if ((b[i].m.kind === 'work' || b[j].m.kind === 'work') && b[i].l < b[j].r && b[i].r > b[j].l && b[i].t < b[j].b && b[i].b > b[j].t) n++; return n; };

  run('map work: 1. every building, works, base, factory, great project, road, weapon and unit has a sign, and no two share one', () => {
    const things = new Map<string, string | undefined>();
    for (const b of BUILDINGS) things.set(b.name, Sg.signOfBuilding(b.code));
    for (const k of Object.keys(INSTALLATION_LABEL) as InstallationKind[]) things.set(`${INSTALLATION_LABEL[k]} (base)`, Sg.signOfBase(k));
    for (const t of Object.keys(UNIT_TYPES)) things.set(`${t} (unit)`, Sg.signOfUnit(t));
    for (const t of Object.keys(LINKS)) things.set(`link ${t}`, Sg.signOfRoad(Number(t)));
    things.set('bridge', Sg.BRIDGE_SIGN);
    for (const s of DEV_SLOT_ORDER) things.set(`province's ${s}`, Sg.signOfSlot(s));
    for (const p of PROJECT_IDS) things.set(`project ${p}`, Sg.signOfProject(p));
    for (const d of Object.keys(DESIGNS)) if (isKit(d) || d in MISSILES || d === 'INTERCEPTOR') things.set(DESIGNS[d].name, Sg.signOfDesign(d));
    const none = [...things].filter(([, s]) => !s || !(s in ART)).map(([k]) => k), by = new Map<string, string[]>();
    for (const [k, s] of things) if (s) { const pic = ART[s as keyof typeof ART].replace(/cut-\w+/g, 'cut'); by.set(pic, [...(by.get(pic) ?? []), k]); }
    const twins = [...by.values()].filter((l) => l.length > 1);
    ok(!none.length, `${things.size} things, each with a sign${none.length ? `; without: ${none.join(', ')}` : ''}`);
    ok(!twins.length, `and no two alike${twins.length ? `: ${twins.map((l) => l.join(' = ')).join('; ')}` : ''}`);
    ok(Object.keys(DESIGNS).every((d) => !!Sg.signOfDesign(d)), 'everything a factory can make has one');
    ok(TECHS.every((t) => Sg.signOfStudy(t.id, t.unlocks) !== 'research'), `and every study shows what it opens${TECHS.filter((t) => Sg.signOfStudy(t.id, t.unlocks) === 'research').map((t) => ` ${t.id}`).join('')}`);
  });

  run('map work: 2b. a notice about one thing carries its sign; a card of several carries that of its kind', () => {
    ok(Sg.signOfNotice({ sign: Sg.signOfBuilding('SOC-01') }, 'notice') === Sg.signOfBuilding('SOC-01'), 'a building');
    ok(Sg.signOfNotice({ sign: Sg.signOfBuilding('SOC-01'), items: [1, 2] }, 'notice') === 'notice', 'two reports on one card');
    ok(Sg.signOfNotice({}, 'notice') === 'notice' && Sg.signOfNotice({ sign: 'no such sign' }, 'notice') === 'notice', 'nothing named, or a sign an old save knows');
    const src = (f: string) => readFileSync(`src/store/${f}`, 'utf8');
    ok((src('buildings.ts').match(/signOfBuilding\(/g) ?? []).length >= 3 && /signOfUnit\(u\.type\)/.test(src('unitStore.ts')) && /signOfBase\(madeNow/.test(src('unitStore.ts')) && /signOfDesign\(design\)/.test(src('plants.ts')) && /signOfSlot\(c\.slotId\)/.test(src('economyStore.ts')), 'buildings, bases, units, makes and works all name theirs');
  });

  run('map work: 2. the same sign in the list, on the card, on the tag and in the search', () => {
    const read = (f: string) => readFileSync(`src/features/${f}`, 'utf8');
    ok(/sign=\{signOfBuilding\(o\.code\)\}/.test(read('hud/BuildRow.tsx')) && /sign=\{signOfBase\(k\)\}/.test(read('hud/BuildRow.tsx')), 'the build list');
    ok(/signOfKind\(d\.kind, d\.code\)/.test(read('hud/WorksCard.tsx')) && /signOfBase\(kind\)/.test(read('map/BaseMarkers.tsx')) && /signFor\(n\.id\)/.test(read('factory/FactoryBoard.tsx')), 'the cards of a building, a base and a factory');
    ok(/signOfBase\(k\.kind\)/.test(read('war/WarMap.tsx')) && /signOfStudy\(t\.id/.test(read('pages/ResearchPage.tsx')) && /signOfDesign\(i\.design\)/.test(read('meeting/Chips.tsx')), 'the tags of bases, the research tree, the trade table');
    const items = FIND_GROUPS.flatMap((g) => g.items), wrong = items.filter((i) => i.codes?.length === 1 && i.icon !== Sg.signOfBuilding(i.codes[0]) || (i.base && i.icon !== Sg.signOfBase(i.base)));
    ok(!wrong.length, `the search on the map${wrong.map((i) => ` ${i.id}`).join('')}`);
    ok([...ORE_OF_CODE].every(([code, res]) => Sg.signOfBuilding(code) === Sg.signOfRaw(res)), 'the works on a raw resource carry its own sign');
  });

  run('map work: 3. every job has its tag and every tag its job, with the turns that are left', () => {
    freshCampaign('PAK'); rich('PAK'); resetWarMap();
    const land = mine('PAK'); let begun = 0;
    for (const c of ['LIF-01', 'CIV-01', 'PWR-03', 'TRN-06', 'MIL-09', 'SOC-04']) for (const p of land) { if (begun >= 40) break; if (build(c, p.id).ok) begun++; }
    const base = land.find((p) => U().buildBase(p.id, 'ACADEMY').ok); // a base of our own
    const jobs = Object.values(X().jobs).filter((j) => j.nation === 'PAK' && TAGGED.includes(j.kind)), tags = workTags().filter((t) => t.own), keys = new Set(tags.map((t) => t.key));
    ok(begun > 12 && !!base && jobs.length > begun, `${begun} works begun and a base: ${jobs.length} jobs`);
    const bare = jobs.filter((j) => !keys.has(`w${j.id}`)); ok(!bare.length, `each has its tag${bare.map((j) => ` ${j.id}`).join('')}`);
    const orphans = tags.filter((t) => t.key.startsWith('w') && !X().jobs[t.key.slice(1)]); ok(!orphans.length, 'and no tag stands for nothing');
    ok(tags.every((t) => t.turns >= 1 && t.part >= 0 && t.part <= 1 && t.name && t.sign in ART), 'each says what it is, how far it is and how many turns are left');
    const other = Object.keys(X().jobs).map((id) => X().jobs[id].kind).filter((k) => !TAGGED.includes(k) && k !== 'project' && k !== 'tool'); ok(!other.length, `no kind of job is without one${other.join(', ')}`);
    const one = jobs[0], was = tags.find((t) => t.key === `w${one.id}`)!; useSimStore.setState({ gameHours: hours() + 168 }); const later = workTags().find((t) => t.key === was.key); ok(later === undefined || (later.turns === was.turns - 1 && later.part > was.part), `a turn later it is a turn nearer: ${was.turns}, then ${later?.turns ?? 'done'}`);
    useSimStore.setState({ gameHours: hours() - 168 });
  });

  run('map work: 4. a factory shows what it makes, or what it studies with a flask; paused, it says for want of what', () => {
    if (playerActor() !== 'PAK') { freshCampaign('PAK'); rich('PAK'); }
    const f = plantsOf('PAK').map((s) => s.id).find((id) => { const v = plantView(id); return v && v.level > 0; });
    ok(!!f, 'Pakistan has a factory'); if (!f) return;
    const began = startMaking(f, plantView(f)!.design, 2); const t = () => workTags().find((x) => x.key === `f${f}`);
    ok(t()?.kind === 'unit' && t()!.sign === Sg.signOfDesign(plantView(f)!.design) && t()!.turns === plantView(f)!.bar!.left, `${t()?.name}, ${t()?.turns} turns${t() ? '' : ` (${plantView(f)!.design}, ${plantView(f)!.rest}, ${playerActor()}, ${JSON.stringify(began)})`}`);
    useWorks.setState((s) => ({ waits: { ...s.waits, [`line:${f}`]: { why: 'STEEL', at: hours() } } })); ok(t()?.stop === 'No steel', `short of steel: "${t()?.stop}"`);
    useWorks.setState((s) => ({ waits: { ...s.waits, [`line:${f}`]: { why: 'money', at: hours() } } })); ok(t()?.stop === 'No money', `short of money: "${t()?.stop}"`);
    useWorks.setState({ waits: {} }); const study = plantView(f)!.studies.find((x) => !x.why);
    if (study) { ok(setStudy(f, study.id).ok && t()?.kind === 'study' && t()!.name === study.name, `research: ${t()?.name}`); setStudy(f, null); }
  });

  run('map work: 5. close in one tag each, farther off one for a province with the count, from far only what waits or is done next', () => {
    resetWarMap(); const all = workTags().filter((t) => t.own), p = W().get(all[0].pid)!, at = p.centroid;
    const see = (alt: number, more: Partial<View> = {}) => { const v = eye(at, alt, more), m = warMap(v).marks; return { v, m, w: m.filter((x): x is WorkMark => x.kind === 'work') }; };
    useWorks.setState((s) => ({ waits: { ...s.waits, [all[0].key.slice(1)]: { why: 'STEEL', at: hours() } } }));
    const near = see(TAGS_NEAR * 0.6), mid = see(0.25), far = see(0.9), off = see(0.25, { works: false });
    ok(near.w.length > 0 && near.w.every((m) => m.near), `close in: ${near.w.length} tags with a name`);
    ok(mid.w.length > 0 && mid.w.every((m) => !m.near) && new Set(mid.w.map((m) => m.key)).size === mid.w.length, `farther off: ${mid.w.length} for provinces`);
    const sum = mid.w.reduce((n, m) => n + m.count, 0), seen = workTags().filter((t) => { const o = { x: 0, y: 0 }; const c = W().get(t.pid)!.centroid; mid.v.project(c[0], c[1], o); return o.x > -90 && o.y > -90 && o.x < 2010 && o.y < 1170; }).length;
    ok(sum === seen, `and none is lost: ${sum} counted of ${seen} in sight`);
    ok(mid.w.every((m) => m.first.stop || m.first.turns <= Math.min(...workTags().filter((t) => t.pid === m.pid && t.nation === m.first.nation && !t.stop).map((t) => t.turns))), 'the bar is that of what is done next');
    const due = workTags().filter((t) => t.own).filter((t) => t.stop || t.turns <= 1).length; ok(due > 0 && far.w.length > 0 && far.w.reduce((n, m) => n + m.count, 0) <= due, `from far ${far.w.length}, of ${due} that wait or are done next turn; ours ${all.length}, ${all[0].key}, ${JSON.stringify(workTags().find((t) => t.key === all[0].key))}`);
    ok(!off.w.length, 'the switch hides them');
    const bad = [near, mid, far].map((x) => clash(x.v, x.m)); ok(bad.every((n) => n === 0), `none lies on another or on a unit (${bad.join(', ')})`);
  });

  run('map work: 6. the works of others only where we look upon their ground', () => {
    if (playerActor() !== 'PAK') { freshCampaign('PAK'); rich('PAK'); } const all = [...W().values()].filter((q) => !q.isSea && q.nationId === 'IND'), near = all.filter((q) => inView(q.id, 'PAK')); for (const p of [...near.slice(0, 60), ...all.filter((q) => !near.includes(q)).slice(0, 340)]) build('LIF-01', p.id, 'IND');
    const them = workTags().filter((t) => !t.own); ok(them.every((t) => inView(t.pid, 'PAK')), `${them.length} of theirs in sight`);
    if (process.env.DBG) console.log('near', near.length, 'jobs', Object.values(X().jobs).filter((j) => j.nation === 'IND').length); const hidden = Object.values(X().jobs).filter((j) => j.nation !== 'PAK'); ok(them.length > 0 && hidden.length > them.length * 2, `${them.length} of ${hidden.length} that go on`);
  });

  run('map work: 7. two hundred jobs do not slow the map', () => {
    const land = mine('PAK'), job = Object.values(X().jobs).find((j) => j.nation === 'PAK' && j.kind === 'site')!;
    for (const c of ['LIF-01', 'CIV-01', 'PWR-03', 'TRN-06', 'MIL-09', 'SOC-04', 'LIF-02', 'SOC-01', 'CIV-02', 'PWR-04']) for (const p of land) if (Object.values(X().jobs).filter((j) => j.nation === 'PAK').length < 230) build(c, p.id);
    const n = workTags().filter((t) => t.own).length, at = W().get(Number(job.id.split(':')[0]))!.centroid;
    const time = (works: boolean, alt = 0.2) => { const v = eye(at, alt, { works }), l: number[] = []; for (let i = 0; i < 25; i++) { const t = performance.now(); warMap(v); l.push(performance.now() - t); } return l.sort((a, b) => a - b)[12]; };
    time(true); const without = time(false), withThem = time(true), once = (() => { useWorks.setState((s) => ({ jobs: { ...s.jobs } })); const t = performance.now(); workTags(); return performance.now() - t; })();
    ok(n >= 120, `${n} works of ours at once`); ok(withThem - without < 6, `laying the map out: ${without.toFixed(1)} ms without tags, ${withThem.toFixed(1)} ms with them`); const close0 = time(false, 0.05), close1 = time(true, 0.05); ok(close1 - close0 < 8, `close in ${close0.toFixed(1)} and ${close1.toFixed(1)} ms`); ok(once < 40, `and the list anew in ${once.toFixed(1)} ms`);
  });

  run('map work: 8. marches: amber, red for an attack, dark for an enemy; an arrowhead and the turns; many on one way are one line', () => {
    freshCampaign('IND'); const goal = [...W().values()].find((p) => p.nationId === 'IND' && p.name === 'Bhopal')!.id;
    const go = U().units.filter((u) => u.nation === 'IND' && ['ARMOURED', 'MECHANISED', 'INFANTRY'].includes(u.type) && u.strength > 0 && !u.order && u.location !== goal).filter((u) => U().move(u.id, goal).ok && U().units.find((x) => x.id === u.id)!.order).slice(0, 8);
    const line = orderWays().filter((o) => o.own && o.pid === goal); ok(go.length > 1 && line.length === 1 && line[0].ids.length >= go.length, `${go.length} brigades to one place: one line`);
    ok(tagText(line[0]) === `${line[0].ids.length} units, ${line[0].turns} turn${line[0].turns === 1 ? '' : 's'}`, `its tag: "${tagText(line[0])}"`); ok(tagText({ ids: ['a'], turns: 1 }) === '1 turn', 'one alone: "1 turn"');
    const src = readFileSync('src/features/war/OrderWays.tsx', 'utf8'), look = readFileSync('src/config/mapLook.ts', 'utf8'), c = (k: string) => new RegExp(`\\b${k}: '(#[0-9a-f]{6})'`).exec(look.slice(look.indexOf('way: {')))![1];
    ok(c('march') === c('sail') && c('march') === c('fly') && c('attack') === c('fire') && c('march') !== c('attack') && c('foe') !== c('attack'), 'by land, sea and air alike');
    ok(/<Head d=\{d\}/.test(src) && !/if \(far\) return/.test(src) && !/\? null : far/.test(src), 'the arrowhead is there at every zoom');
  });
}
