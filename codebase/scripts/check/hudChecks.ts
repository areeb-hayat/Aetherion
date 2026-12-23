/** The interface (S13, SPEC_HUD): the real cards are drawn without a browser and read. Numbered as in docs/trace/S13.md. */
import { createElement, type ComponentType } from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { HUD, LENS_ORDER, TOPICS, VERBS, topicsOf, type TopicId } from '@/config/hud';
import { shape, theme, THEMES } from '@/config/tokens';
import { ACTIONS } from '@/config/diplomacy';
import { neighbours } from '@/sim/graph';
import { plotCourse, portCell } from '@/sim/naval';
import { distanceKm } from '@/sim/movement';
import { AIRLIFT_KM } from '@/config/models';
import { ROLES } from '@/config/combat';
import { ringOrders } from '@/store/ring';
import { capitalProvinceOf } from '@/sim/territory';
import { domainOfType, unitName } from '@/sim/units';
import { advice } from '@/store/advisor';
import { askOrder, askSend, confirmNow, follow, openTopic, orderSays, showNation, showPlace, showUnit } from '@/store/askOrder';
import { useBuildAsk } from '@/store/buildAsk';
import { build, buildOptions, useBuildingStore } from '@/store/buildings';
import { CAMPAIGN } from '@/store/campaignStores';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { keyNumbers, turnWill, vitalStocks } from '@/store/hudFacts';
import { needs } from '@/store/needs';
import { useNotificationStore } from '@/store/notificationStore';
import { startResearch, techTree } from '@/store/research';
import { find } from '@/store/search';
import { useSimStore } from '@/store/simStore';
import * as SO from '@/store/standing';
import { skyClosed } from '@/store/tradeState';
import { undoLast, useOrders } from '@/store/undo';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { clickUnit } from '@/features/units/orderMove';
import { controllerOf, usableBases, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { Dock } from '@/features/hud/Dock';
import { Welcome } from '@/features/menu/Welcome';
import { AdvisorBar, KeyStrip, LensColumn, OrderBar, OrderNotes, TopStrip } from '@/features/hud/Shell';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
const html = (c: unknown, props: Record<string, unknown> = {}): string => renderToStaticMarkup(createElement(c as ComponentType<Record<string, unknown>>, props));
const clean = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
/** What a player can read: the text piece by piece, and what stands in tips and labels. */
const words = (h: string): string[] => [...h.replace(/<style[\s\S]*?<\/style>/g, '').split(/<[^>]*>/), ...[...h.matchAll(/ (?:title|aria-label|placeholder)="([^"]*)"/g)].map((m) => m[1])].map((x) => clean(x).trim()).filter(Boolean);
const heads = (h: string): string => /data-card-title="([^"]*)"/.exec(h)?.[1] ?? '';
/** No code names, no units of the machine room, no days, no words only the makers use. */
const BAD = /\b[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|casus belli|\bdays?\b|\bkm\b|\/yr\b|\bGDD\b|\bdistricts?\b|\([a-z]\)\b|\bpaused?\b/;
const WEEK = 7 / 365;
/** Relative luminance and contrast, as the web's accessibility rules count them. */
const lum = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : /\.tsx$/.test(f.name) ? [`${dir}/${f.name}`] : []));

export function hudChecks({ run, ok, freshCampaign, play }: Tools) {
  const ui = () => useUIStore.getState(), U = () => useUnitStore.getState(), W = () => useWorldStore.getState(), D = () => useDiplomacyStore.getState();
  const start = (n: string) => { freshCampaign(n); useUnitMarkerStore.getState().selectUnit(null); useUIStore.setState({ topic: null, thing: null, selectedProvinceId: null, pick: null, confirm: null, lens: 'overview' }); useBuildAsk.setState({ pid: null, code: null, why: '' }); };
  const card = () => html(Dock);
  const readable = (h: string, what: string) => { const bad = words(h).find((x) => BAD.test(x.replace(/eSwatini/g, 'Swaziland'))); ok(!bad, `${what} reads as plain words${bad ? `: "${bad.slice(0, 160)}"` : ''}`); };
  const named = (h: string, what: string) => { const bad = [...h.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)].find(([, a, b]) => !/(title|aria-label)="[^"]+"/.test(a) && !b.replace(/<[^>]*>/g, '').trim()); ok(!bad, `${what}: every button has a name${bad ? `: ${bad[0].slice(0, 200)}` : ''}`); };
  const ours = (me: string) => U().units.filter((u) => u.nation === me && u.strength > 0);
  const border = (a: string, b: string) => provincesOf(b).filter((p) => !W().provinces.get(p)?.isSea && [...neighbours(p)].some((n) => W().provinces.get(n)?.nationId === a));

  for (const me of ['IND', 'EST', 'USA'] as const) run(`hud: 1. every card of the four lenses opens for ${me}, in plain words, with every button named`, () => {
    start(me);
    for (const lens of LENS_ORDER) { ui().setLens(lens); const h = card(); ok(topicsOf(lens).every((t) => h.includes(`data-topic="${t}"`)), `${lens}: the lens lists all its cards`); readable(h + html(LensColumn) + html(TopStrip, { onMenu: () => {} }), `${lens} and the strip`); }
    for (const id of Object.keys(TOPICS) as TopicId[]) { openTopic(id); const h = card(); ok(heads(h) !== '' && words(h).length > 2, `${id} says something`); readable(h, id); named(h, id); }
  });

  run('hud: 2. the same with a war on, for our land, theirs, the open sea, a unit of each kind, a group and a country', () => {
    start('IND'); D().aiAct('IND', 'PAK', 'declare_war', 'test'); play(WEEK * 3);
    for (const id of Object.keys(TOPICS) as TopicId[]) { openTopic(id); readable(card(), id); }
    const sea = [...W().provinces.values()].find((p) => p.isSea && /Pakistan|India/.test(p.name))!.id;
    for (const [what, pid] of [['our capital', capitalProvinceOf('IND')!], ['their border', border('IND', 'PAK')[0]], ['another country', capitalProvinceOf('CHN')!], ['the sea', sea]] as const) { showPlace(pid); const h = card(); ok(words(h).length > 8, `${what}: the card has something to say`); readable(h, what); named(h, what); }
    for (const dom of ['land', 'air', 'naval'] as const) { const u = ours('IND').find((x) => domainOfType(x.type) === dom)!; showUnit(u.id); const h = card(); ok(h.includes(unitName(u).split(' ')[0]), `a ${dom} unit opens its own card`); readable(h, `a ${dom} unit`); named(h, `a ${dom} unit`); }
    useUIStore.setState({ topic: null, thing: null, selectedProvinceId: null }); useUnitMarkerStore.getState().setGroup(ours('IND').filter((x) => domainOfType(x.type) === 'land').slice(0, 3).map((x) => x.id));
    readable(card(), 'a group'); useUnitMarkerStore.getState().setGroup([]);
    for (const n of ['PAK', 'USA', 'CHN', 'NPL']) { showNation(n); const h = card(); ok(heads(h).length > 2, `${n} has a card`); readable(h, n); named(h, n); }
  });

  run('hud: 11. whatever a year of war reports is in plain words', () => {
    for (const [me, foe] of [['IND', 'PAK'], ['UKR', 'RUS']] as const) {
      start(me); D().aiAct(foe, me, 'declare_war', 'test'); const seen = new Set<string>();
      play(0.6, (d) => { if (d % 7 === 0) for (const e of useNotificationStore.getState().log) seen.add(`${e.headline} ${e.detail ?? ''}`); });
      const bad = [...seen].filter((x) => BAD.test(x.replace(/eSwatini/g, 'Swaziland')));
      ok(seen.size > 30 && !bad.length, `${me}: ${seen.size} reports${bad.length ? `, ${bad.length} not plain: ${bad.slice(0, 12).map((x) => `"${x.slice(0, 200)}"`).join('; ')}` : ''}`);
    }
  });

  run('hud: 3. every act towards a country has its price or a plain reason', () => {
    start('IND');
    for (const them of ['PAK', 'USA', 'BTN']) for (const def of ACTIONS) { const a = D().availability(def.id, them); ok(a.ok ? Number.isFinite(a.cost) : !!a.reason || a.cooldownHours > 0, `${def.label} to ${them}: ${a.ok ? 'a price' : 'a reason'}`); if (a.reason) ok(!BAD.test(a.reason), `"${a.reason}" is plain`); }
    for (const o of buildOptions(capitalProvinceOf('IND')!)) ok(o.ok ? o.cost > 0 && o.days > 0 : !!o.reason && !BAD.test(o.reason), `${o.name}: ${o.ok ? 'a price and a time' : o.reason}`);
  });

  run('hud: 4. one order flow: the bar says what, when, at what odds; nothing happens before the word', () => {
    start('IND');
    const u = ours('IND').find((x) => domainOfType(x.type) === 'land' && [...neighbours(x.location)].some((n) => controllerOf(n) === 'IND' && !W().provinces.get(n)?.isSea && U().routeTo(x.id, n)?.route))!;
    const to = [...neighbours(u.location)].find((n) => controllerOf(n) === 'IND' && !W().provinces.get(n)?.isSea && U().routeTo(u.id, n)?.route)!;
    askSend([u.id], to);
    const c = ui().confirm;
    ok(!!c && /marches to/.test(c.title) && /turn/.test(c.detail) && !U().units.find((x) => x.id === u.id)!.order, `it asks first: "${c?.title}. ${c?.detail}"`);
    readable(html(OrderBar) + html(OrderNotes), 'the bar');
    confirmNow(); ok(!!U().units.find((x) => x.id === u.id)!.order && ui().confirm === null, 'the word gives the order');
    const ship = ours('IND').find((x) => domainOfType(x.type) === 'naval' && !x.order)!, yard = usableBases('IND', 'NAVAL_YARD').find((i) => i.province !== ship.location && plotCourse(ship, i.province))!;
    useUnitMarkerStore.getState().selectUnit(ship.id); const sail = orderSays(yard.province); ok(!!sail && /sails to/.test(sail.title) && /Arrives in/.test(sail.detail), `a ship to a port of ours: "${sail?.title}. ${sail?.detail}"`);
    D().aiAct('IND', 'PAK', 'declare_war', 'test');
    const foe = border('IND', 'PAK').find((p) => controllerOf(p) === 'PAK')!, near = ours('IND').find((x) => domainOfType(x.type) === 'land' && !x.order)!;
    useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === near.id ? { ...x, location: [...neighbours(foe)].find((n) => controllerOf(n) === 'IND')! } : x)) }));
    useUnitMarkerStore.getState().selectUnit(near.id);
    const says = orderSays(foe); ok(!!says && /attacks/.test(says.title) && /odds|Hopeless/.test(says.detail) && !BAD.test(says.title + says.detail), `an attack names its odds: "${says?.title}. ${says?.detail}"`);
  });

  run('hud: 5. an order taken back leaves no trace: the turn after it is the turn without it', () => {
    const state = () => JSON.stringify(CAMPAIGN.map((s) => { const o = s.persist.getOptions(), v = (o.partialize ? o.partialize(s.getState() as never) : s.getState()) as Record<string, unknown>; return Object.entries(v).filter(([k, x]) => k !== 'rev' && typeof x !== 'function'); })).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}/g, 'one of its own'); // ids are drawn anew each time
    start('IND'); play(WEEK); const without = state(), cash = useSimStore.getState().treasury;
    start('IND'); const before = useSimStore.getState().treasury, cap = capitalProvinceOf('IND')!, what = buildOptions(cap).find((o) => o.ok)!;
    const u = ours('IND').find((x) => domainOfType(x.type) === 'land' && [...neighbours(x.location)].some((n) => controllerOf(n) === 'IND' && U().routeTo(x.id, n)?.route))!;
    askSend([u.id], [...neighbours(u.location)].find((n) => controllerOf(n) === 'IND' && U().routeTo(u.id, n)?.route)!); confirmNow();
    ok(useOrders.getState().list.length === 1, 'the order stands in the list');
    ok(undoLast() !== null && !U().units.find((x) => x.id === u.id)!.order && useOrders.getState().list.length === 0, 'and can be taken back');
    useUIStore.getState().setConfirm({ title: what.name, detail: '', go: () => { build(what.code, cap); } }); confirmNow();
    ok(useSimStore.getState().treasury < before, 'a building costs money'); undoLast();
    ok(Math.abs(useSimStore.getState().treasury - before) < 1, 'and taking it back returns it');
    play(WEEK); const after = state();
    let at = 0; while (at < without.length && without[at] === after[at]) at++;
    ok(after === without, `every store is the same a turn later${after === without ? '' : `; first difference: …${without.slice(Math.max(0, at - 80), at + 60)} against …${after.slice(Math.max(0, at - 20), at + 60)}`}`);
    ok(Math.abs(useSimStore.getState().treasury - cash) < 1, 'and so is the treasury');
  });

  run('hud: 6. a new player gets to the first building and the first move by doing what the advisor says', () => {
    for (const me of ['IND', 'EST', 'BRA']) {
      start(me); let built = 0, moved = 0, steps = 0;
      readable(html(Welcome) + html(AdvisorBar), `${me}: the first words`);
      for (; steps < 8 && !(built && moved); steps++) {
        const list = advice(), a = list.find((x) => (x.build && !built) || (x.unit && !moved)) ?? list[0];
        ok(!BAD.test(`${a.text} ${a.why}`) && a.why.length > 10, `${me}: "${a.text}": ${a.why}`); follow(a);
        if (a.build) { const cap = capitalProvinceOf(me)!; ui().pick!.go(cap); const o = buildOptions(cap).find((x) => x.ok)!; built = build(o.code, cap).ok ? steps + 1 : 0; ok(heads(card()).length > 0 && ui().selectedProvinceId === cap, `${me}: the place opens with its list`); }
        else if (a.unit) { askOrder(a.pid!); ok(!!ui().confirm, `${me}: the bar asks`); confirmNow(); moved = U().units.find((x) => x.id === a.unit)?.order ? steps + 1 : 0; }
        else if (a.id === 'research') ok(techTree(me).some((x) => startResearch(x.id).ok), `${me}: research starts`);
        else break;
      }
      const could = provincesOf(me).length > 6 && ours(me).some((u) => domainOfType(u.type) === 'land');
      ok(built > 0 && (moved > 0 || !could), `${me}: first building at step ${built}, first move at step ${moved || 'none'}`);
    }
  });

  run('hud: 7. every colour of text stands out at least 4.5 to 1, by day and by night, and nothing is under 12 px', () => {
    for (const n of THEMES) {
      const t = theme[n];
      for (const [a, b] of [['ink', 'page'], ['ink', 'panel'], ['ink', 'header'], ['muted', 'panel'], ['muted', 'header'], ['onAction', 'action'], ['good', 'panel'], ['war', 'panel'], ['info', 'panel'], ['good', 'header'], ['war', 'header'], ['info', 'header'], ['actionText', 'panel'], ['chipGoodText', 'chipGoodBg'], ['chipInfoText', 'chipInfoBg'], ['chipWarText', 'chipWarBg'], ['chipNeutralText', 'chipNeutralBg']] as const) ok(contrast(t[a], t[b]) >= 4.5, `${n}: ${a} on ${b} is ${contrast(t[a], t[b]).toFixed(1)}`);
    }
    ok(Object.values(shape.text).every((x) => parseFloat(x) >= 12), 'the type sizes');
    const all = files('src').map((f) => [f, readFileSync(f, 'utf8')] as const);
    const small = all.flatMap(([f, s]) => [...s.matchAll(/text-\[(\d+(?:\.\d+)?)px\]|fontSize:\s*'?(\d+(?:\.\d+)?)(?:px)?\b/g)].filter((m) => parseFloat(m[1] ?? m[2]) < 12).map((m) => `${f}: ${m[0]}`));
    ok(!small.length, `no smaller text in any screen${small.length ? `: ${small.slice(0, 4).join('; ')}` : ''}`);
    const dead = all.flatMap(([f, s]) => [...s.matchAll(/<(div|span|p|li|td|tr|section|img)\b[^>]*?\bonClick=/g)].filter((m) => !/role=|tabIndex|stopPropagation|aria-hidden|data-scrim|UnitGallery/.test(s.slice(Math.max(0, m.index! - 160), m.index! + 400))).map((m) => `${f}: ${m[0].slice(0, 60)}`));
    ok(!dead.length, `everything that can be clicked can be reached by Tab${dead.length ? `: ${dead.slice(0, 4).join('; ')}` : ''}`);
  });

  run('hud: 8. the map, the search and a notice open the same card', () => {
    start('IND');
    const cap = capitalProvinceOf('IND')!, name = W().provinces.get(cap)!.name, u = ours('IND')[0];
    const by = (go: () => void) => { useUnitMarkerStore.getState().selectUnit(null); useUIStore.setState({ topic: null, thing: null, selectedProvinceId: null }); go(); return card(); };
    const place = by(() => showPlace(cap)); ok(place === by(() => find(name).find((h) => h.key === `p${cap}`)!.go()) && place === by(() => ui().select(cap)), `${name}: one card, three ways`);
    ok(by(() => showUnit(u.id)) === by(() => find(unitName(u)).find((h) => h.key === u.id)!.go()), `${unitName(u)}: the same`);
    ok(by(() => showNation('BRA')) === by(() => find('Brazil').find((h) => h.key === 'nBRA')!.go()), 'Brazil: the same');
    for (const id of Object.keys(TOPICS) as TopicId[]) ok(find(TOPICS[id].title).some((h) => h.key === id), `the search finds "${TOPICS[id].title}"`);
    for (const v of VERBS) ok(find(v.words.split(' ')[0]).some((h) => h.label === v.label), `the search finds "${v.label}"`);
    ok(find('').length === 0 && find('zzzz').length === 0 && find('a').length <= HUD.found, 'nothing typed, nothing found');
    const b = find('oil').find((h) => h.what === 'Build it')!; b.go(); ok(!!ui().pick && /Pick one of our provinces/.test(ui().pick!.label), `"${b.label}" asks the map where`);
  });

  run('hud: 9. new units gather where we say, groups are kept, and a closed sky turns their aircraft away', () => {
    start('IND'); const cap = capitalProvinceOf('IND')!, land = ours('IND').filter((x) => domainOfType(x.type) === 'land');
    SO.keepGroup('First corps', land.slice(0, 2).map((x) => x.id)); ok(SO.useStanding.getState().groups[0]?.ids.length === 2, 'a group is kept'); SO.dropGroup('First corps'); ok(!SO.useStanding.getState().groups.length, 'and let go');
    const u = land.find((x) => x.location !== cap && U().routeTo(x.id, cap)?.route)!, h = useSimStore.getState().gameHours;
    SO.rallyAt(cap); useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === u.id ? { ...x, born: h + 1, order: null } : x)) as typeof s.units }));
    play(WEEK * 1.5); const now = U().units.find((x) => x.id === u.id); ok(!!now && (now.location !== u.location || !!now.order), 'a new unit sets out for the place we named');
    ok(!skyClosed('IND', 'PAK'), 'our sky is open to begin with');
    const r = D().act('close_sky', 'PAK'); ok(r.ok && skyClosed('IND', 'PAK') && !skyClosed('PAK', 'IND'), `we close it, they do not: ${r.reason ?? 'done'}`);
    ok(D().availability('open_sky', 'PAK').ok || !!D().availability('open_sky', 'PAK').cooldownHours, 'and may open it again');
  });

  run('hud: 12. a brigade crosses the sea where a warship of ours lies, a parachute brigade drops from its base, and both say the odds first', () => {
    start('USA'); D().aiAct('USA', 'CUB', 'declare_war', 'test');
    const land = ours('USA').filter((x) => domainOfType(x.type) === 'land' && portCell(x.location) !== null && ROLES[x.type]?.holds), ship = ours('USA').find((x) => x.type === 'DESTROYER')!;
    const coast = provincesOf('CUB').find((p) => portCell(p) !== null && plotCourse(ship, portCell(p)!))!, u = land[0];
    const verb = (id: string, x = u) => ringOrders(U().units.find((y) => y.id === x.id)!).find((o) => o.id === id)!;
    useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === ship.id ? { ...x, location: portCell(coast)!, order: undefined } : x)) }));
    const o = verb('landing'); ok(o?.enabled, `Cross the sea: ${o?.why ?? 'yes'}`); o.run!();
    ok(!!ui().pick?.valid?.has(coast), 'their coast lights gold'); ui().select(coast);
    const c = ui().confirm; ok(!!c && /lands at/.test(c.title) && /odds|Hopeless/.test(c.detail ?? '') && /Arrives in/.test(c.detail ?? ''), `"${c?.title}. ${c?.detail}"`); ok(!U().units.find((x) => x.id === u.id)!.order, 'nothing yet');
    confirmNow(); ok(U().units.find((x) => x.id === u.id)!.order?.kind === 'LANDING', 'and it sails');
    const para = ours('USA').find((x) => x.type === 'AIRBORNE'), base = usableBases('USA', 'AIR_BASE').find((b) => provincesOf('CUB').some((p) => distanceKm(b.province, p) <= AIRLIFT_KM));
    if (para && base) {
      useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === para.id ? { ...x, location: base.province, order: undefined } : x)) }));
      const d = verb('drop', para); ok(d?.enabled, 'Parachute'); d.run!(); ok([...ui().pick!.valid!].every((p) => U().drop(para.id, p, true).ok), 'every lit place takes the order'); const to = [...ui().pick!.valid!].find((p) => controllerOf(p) === 'CUB')!; ui().select(to);
      ok(/drops on/.test(ui().confirm?.title ?? ''), `"${ui().confirm?.title}. ${ui().confirm?.detail}"`); confirmNow(); ok(U().units.find((x) => x.id === para.id)!.order?.kind === 'LANDING', 'and it takes off');
    }
    let went = 0; ui().setPick({ label: 'x', valid: new Set([land[1].location]), says: () => ({ title: 'Go there', detail: '' }), go: () => { went++; } }); useUnitMarkerStore.getState().selectUnit(null); clickUnit([land[1].id]);
    ok(went === 0 && ui().confirm?.title === 'Go there', 'a marker clicked while a place is asked for asks too'); ui().setPick(null);
    const inland = ours('USA').find((x) => domainOfType(x.type) === 'land' && portCell(x.location) === null && ROLES[x.type]?.holds); if (inland) ok(!verb('landing', inland).enabled && /inland/.test(verb('landing', inland).why!), 'inland it says so');
  });

  run('hud: 10. the strip and End turn say what is true, and every pulse says why', () => {
    start('IND'); D().aiAct('IND', 'PAK', 'declare_war', 'test'); play(WEEK * 4);
    ok(vitalStocks('IND').length === HUD.stocks && vitalStocks('IND').every((s) => /turn|Steady|Growing|Short/.test(s.text)), vitalStocks('IND').map((s) => `${s.id}: ${s.text}`).join(', '));
    for (const l of LENS_ORDER) { const k = keyNumbers(l, 'IND'); ok(k.length === 4 && k.every((x) => x.value !== '' && !BAD.test(`${x.label} ${x.value} ${x.why}`)), `${l}: ${k.map((x) => `${x.label} ${x.value}`).join(', ')}`); }
    const end = useSimStore.getState().gameHours + 168, due = ours('IND').filter((u) => { const o = u.order as { arrive?: number; until?: number } | null; return !!o && (o.arrive ?? o.until ?? Infinity) <= end; }).length + Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === 'IND' && s.doneAt > end - 168 && s.doneAt <= end).length;
    ok(due === 0 ? /^Nothing/.test(turnWill('IND')) : turnWill('IND').startsWith(`${due} order`), `End turn: "${turnWill('IND')}"`);
    const idle = ours('IND').find((u) => !u.order)!; useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === idle.id ? { ...x, born: end - 170 } : x)) }));
    const n = needs(); ok(n.length > 0 && n.every((x) => x.why.length > 5 && !BAD.test(x.why) && W().provinces.has(x.pid)), `${n.length} places need us: ${n.slice(0, 3).map((x) => x.why).join('; ')}`);
    readable(html(KeyStrip) + html(TopStrip, { onMenu: () => {} }) + html(AdvisorBar), 'the strips');
  });
}
