/** One order flow everywhere (S13, SPEC_HUD 5 and 10.3): pick the thing, pick a place, read what will happen, confirm. This writes the line in the bar and gives the order. */
import { bagWords } from '@/features/hud/bagWords';
import { useTrade } from '@/features/trade/common';
import type { TopicId } from '@/config/hud';
import type { StockId } from '@/config/stockpiles';
import { domainOfType, unitName } from '@/sim/units';
import { assaultPlan, lossWords, oddsWords } from '@/store/assault';
import { planSea } from '@/store/seaStrike';
import { aimedZone, clickStrike, mapClick, previewOrder, strikersPicked } from '@/store/clickStrike';
import { escortFor, planStrike, waves, type StrikePlan } from '@/store/zoneStrike';
import { useEconomyStore } from '@/store/economyStore';
import { touchStockpiles } from '@/store/stockpiles';
import { shiftHeld } from '@/store/queue';
import { launcherById } from '@/store/silos';
import { plotCourse } from '@/sim/naval';
import { useBuildAsk } from '@/store/buildAsk';
import { build, developmentsAt, freeZone, priceOfBuild, buildOptions } from '@/store/buildings';
import { BUILDING_BY_NAME } from '@/config/buildings';
import { lineOfKind } from '@/config/levels';
import { onlyOf } from '@/config/ores';
import { resourceById } from '@/config/resources';
import { depositOn, worksFor } from '@/store/deposits';
import { earningsOf } from '@/store/earnings';
import type { Chance } from '@/store/sources';
import { amountGoods, amountOf } from '@/lib/amount';
import { money } from '@/lib/format';
import { playerActor } from '@/store/diplomacyStore';
import { bagShort, marchWay, orderCost } from '@/store/stockpiles';
import { WAY_WORDS } from '@/sim/marchFuel';
import { forgetOrders, order } from '@/store/undo';
import { afterSays, priceSays } from '@/store/works';
import type { HitResult } from '@/store/buildings';
import { setMapClickHook, useUIStore, type Confirm } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { controllerOf, foesIn, goWhyNot, hoursTo, mapEnemies, marchLeft, useUnitStore } from '@/store/unitStore';
import { seaOdds } from '@/store/navalWar';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { mapControl } from '@/map/mapControl';
import { turnWord, whenWord } from '@/lib/turnText';
import type { Advice } from '@/store/advisor';

const placeName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'there';

/** What the order on this place is, how long, at what odds and cost. */
export function orderSays(pid: number): { title: string; detail: string; why?: string; odds?: Confirm['odds'] } | null {
  let odds: Confirm['odds'];
  const what = previewOrder(pid);
  if (!what) return null;
  const { selectedUnit, group } = useUnitMarkerStore.getState();
  const ids = group.length > 1 ? group : selectedUnit ? [selectedUnit] : [];
  const u = launcherById(ids[0] ?? null), units = useUnitStore.getState().units;
  if (!u) return null;
  const [verb, extra] = what.split(' · ');
  const who = ids.length > 1 ? `${ids.length} units` : unitName(u), parts: string[] = [];
  if (/^Assault/.test(verb)) { const p = assaultPlan([...ids], pid); { parts.push(p.ok ? lossWords(p) : oddsWords(p)); if (p.ok) odds = { us: u.nation, them: controllerOf(pid), share: p.ours / Math.max(0.01, p.ours + p.theirs), says: lossWords(p) }; } if (p.facing && !(p.ok && p.theirs <= 0.2)) parts.push(`Facing ${p.facing}`); parts.push(p.says); if (p.etaDays) parts.push(`They arrive together in ${turnWord(p.etaDays)}`); }
  else if (extra) parts.push(`There ${extra}`);
  else if (domainOfType(u.type) === 'land' && verb.startsWith('March')) { const late = ids.map((id) => { const x = units.find((q) => q.id === id), r = x && useUnitStore.getState().routeTo(id, pid)?.route; return r ? Math.max(0, hoursTo(x!, r.path) - marchLeft(x!)) / 24 : 0; }); parts.push(`There ${whenWord(Math.max(...late))}`); }
  else if (verb === 'Sail') { const c = plotCourse(u, pid); if (!c) return null; parts.push(`There ${whenWord(Math.max(0, c.hours - marchLeft(u)) / 24)}`); if (foesIn(u.nation, pid)) {
      const at = units.filter((x) => x.location === pid && x.strength > 0 && domainOfType(x.type) === 'naval'), theirs = at.filter((x) => mapEnemies(x.nation, u.nation)), ours = [...units.filter((x) => ids.includes(x.id)), ...at.filter((x) => x.nation === u.nation && !ids.includes(x.id))], k = seaOdds(ours, theirs);
      odds = { us: u.nation, them: theirs[0]?.nation ?? '', share: k / (1 + k), says: k >= 1.5 ? 'We are much the stronger' : k >= 1.1 ? 'We are the stronger' : k > 0.9 ? 'An even fight' : k > 0.65 ? 'They are the stronger' : 'They are much the stronger' };
      parts.push('Their ships are there: they fight when the turn ends');
    } }
  const sum: Record<string, number> = {}, mine = ids.filter((id) => units.some((x) => x.id === id));
  for (const id of mine) for (const [k, v] of Object.entries(orderCost(id, pid))) sum[k] = (sum[k] ?? 0) + v!;
  // what the stores cannot pay for is said before the word, not after it
  const poor = /^(Assault|March|Sail)/.test(verb) ? mine.flatMap((id) => { const lack = goWhyNot(id, pid); return lack ? [lack] : []; }) : [], all = poor.length > 0 && poor.length === mine.length, short = !all && (poor.length > 0 || (mine.length > 1 && !!bagShort(u.nation, sum)));
  const why = all ? poor[0] : undefined;
  if (short) parts.push(poor.length ? `${poor.length} of them cannot go: ${poor[0].replace(/^./, (c) => c.toLowerCase())}` : 'Not enough for all of them: some will stay behind');
  const bag = bagWords(sum), way = bag && domainOfType(u.type) === 'land' ? marchWay(u, pid) : null;
  if (bag) parts.push(`Uses ${bag}${way && way.oil > 0 ? `, mostly ${WAY_WORDS[way.way]}` : ''}`);
  const word = verb.startsWith('Assault') ? 'attacks' : verb.startsWith('March') ? 'marches to' : verb === 'Sail' ? 'sails to' : verb === 'Shell' ? 'shells' : verb === 'Strike' ? 'strikes' : verb === 'Land on carrier' ? 'lands on the carrier at' : 'moves to';
  return { title: `${who} ${ids.length > 1 ? word.replace(/^attacks/, 'attack').replace(/^marches/, 'march') : word} ${placeName(pid)}`, detail: parts.map((x) => x.replace(/\.$/, '')).join(' · '), why, odds };
}

const pct = (v: number) => Math.round(v * 100);
/** The least and most aircraft a raid is likely to cost, whole ones. */
export const lostSpan = (fair: number, of: number): [number, number] => [Math.floor(fair * 0.4), Math.min(of, fair < 0.05 ? 0 : Math.ceil(fair * 1.6))];
/** What a strike would do, in plain words: what it hits, what may be lost, what is in the way, what it takes. */
export function strikeSays(p: Omit<StrikePlan, 'zone'>, sea = false): string {
  const parts: string[] = [`${pct(p.chance)}% chance to hit`];
  {
    for (const u of p.units.slice(0, 3)) parts.push(`${u.name}: ${pct(u.lo)} to ${pct(u.hi)}% of its strength${u.dug ? ', it is under cover' : ''}`);
    if (p.units.length > 3) parts.push(`and ${p.units.length - 3} more units`);
    const flat = [p.base, p.building, ...(p.shares ?? []), ...(p.rising ? [{ name: p.rising, next: 'lost' as const }] : [])].filter((x) => !!x), of = (n: HitResult) => flat.filter((x) => x.next === n).map((x) => x.name.toLowerCase()).join(', ');
    if (of('damaged')) parts.push(`knocks out: ${of('damaged')}`);
    if (of('lost')) parts.push(`still being built, a hit ends it: ${of('lost')}`);
    if (of('undone')) parts.push(`under repair, a hit undoes it: ${of('undone')}`);
    if (of('worse')) parts.push(`damaged already, a hit makes it worse: ${of('worse')}`);
    if (of('destroyed')) parts.push(`badly damaged, a hit leaves nothing of it: ${of('destroyed')}`);
    if (p.ground) parts.push(`the ground there stops giving (${p.ground})`);
    if (!p.units.length && !flat.length && !p.ground) parts.push(p.road ? 'Only a road stands there that we know of' : 'Nothing we know of stands there');
    if (p.aircraft) { const [lo, hi] = lostSpan(p.aircraft.lost, p.aircraft.of); parts.push(hi < 1 ? 'no aircraft lost' : `we lose ${lo === hi ? lo : `${lo} to ${hi}`} of ${p.aircraft.of} aircraft`); }
    if (p.missiles) parts.push(p.missiles.stopped ? `about ${p.missiles.stopped} of ${p.missiles.fired} missiles stopped` : `${p.missiles.fired} missiles, none stopped`);
    if (p.answer) parts.push('their guns will answer');
  }
  const guns = p.sites, way = [guns ? sea ? `the missiles of ${guns} ${guns === 1 ? 'ship' : 'ships'}` : `${guns} air defence ${guns === 1 ? 'site' : 'sites'}` : '', p.fighters ? `${p.fighters} fighter ${p.fighters === 1 ? 'squadron' : 'squadrons'}` : ''].filter(Boolean);
  if (way.length) parts.push(`In the way: ${way.join(', ')}`);
  const bag = bagWords(p.bag);
  if (bag) parts.push(`Uses ${bag}`);
  return parts.join(' · ');
}
/** Ask before striking the ships in a sea cell. A warship may sail in and fight instead. */
export function askSeaStrike(ids: readonly string[], cell: number): void {
  const all = waves(ids).map((w) => planSea(w, cell)), go = all.filter((x) => x.ok), p = go.find((x) => x.aircraft) ?? go[0] ?? all[0];
  if (!p.ok) { clickStrike(ids, cell); return; }
  const going = go.flatMap((x) => [...x.strikers, ...x.escorts]), first = launcherById(going[0]), ships = ids.filter((id) => { const u = launcherById(id); return !!u && domainOfType(u.type) === 'naval'; });
  const says = go.map((x, i) => `${go.length > 1 ? `${i ? 'Then the' : 'First the'} ${x.missiles ? 'missiles' : 'aircraft'}. ` : ''}${strikeSays(x, true)}`).join(' · ');
  useUIStore.getState().setConfirm({ title: `${going.length > 1 ? `${going.length} units strike` : `${first ? unitName(first) : 'It'} strikes`} ${p.where}`, detail: `${says} · Cannot be taken back`, final: true, go: () => { clickStrike(ids, cell); },
    also: ships.length ? { label: 'Sail in and fight', go: () => order('Sail in and fight', () => { for (const id of ships) useUnitStore.getState().sail(id, cell); return true; }) } : undefined });
}
/** Ask before striking a zone: the zone turns red, the bar says what it would do; on the word it strikes, and that is final. */
export function askStrike(ids: readonly string[], zone: number): void {
  const all = waves(ids).map((w) => planStrike(w, zone)), go = all.filter((x) => x.ok), p = go.find((x) => x.aircraft) ?? go[0] ?? all[0];
  const going = go.flatMap((x) => [...x.strikers, ...x.escorts]), first = launcherById(going[0] ?? ids[0]);
  const who = going.length > 1 ? `${going.length} units strike` : `${first ? unitName(first) : 'It'} strikes`;
  const says = go.length > 1 ? go.map((x, i) => `${i ? 'Then the' : 'First the'} ${x.missiles ? 'missiles' : x.aircraft ? 'aircraft' : 'guns'}. ${strikeSays(x)}`).join(' · ') : strikeSays(p);
  if (!p.ok) { clickStrike(ids, p.zone.p, zone); return; } // the refusal, in its own words
  // fighters to go with it, when some of theirs are in the way and we have some to spare
  const guard = p.fighters > 0 && p.aircraft && !p.escorts.length ? escortFor(ids, p.zone) : [];
  useUIStore.getState().setConfirm({ title: `${who} ${p.where}`, also: guard.length ? { label: `Take ${guard.length === 1 ? 'a fighter squadron' : `${guard.length} fighter squadrons`} along`, go: () => askStrike([...ids, ...guard], zone) } : undefined, detail: `${says} · Cannot be taken back`, zone, final: true, go: () => { clickStrike(ids, p.zone.p, zone); } });
}

/** The way over the water for the brigades that are picked, on hired ships, where it is shorter than the march (or there is no march at all). Null: none, or not shorter. */
function seaWay(pid: number, march: number): { ids: string[]; days: number; cost: number } | null {
  const st = useUnitStore.getState(), { selectedUnit, group } = useUnitMarkerStore.getState(), ids = group.length > 1 ? group : selectedUnit ? [selectedUnit] : [];
  if (!ids.length || ids.some((id) => { const u = st.units.find((x) => x.id === id); return !u || domainOfType(u.type) !== 'land'; })) return null;
  let days = 0, cost = 0;
  for (const id of ids) { const r = st.land(id, pid, true); if (!r.ok) return null; days = Math.max(days, r.days ?? 0); cost += r.cost ?? 0; }
  return cost > 0 && days < march * 0.8 ? { ids, days, cost } : null; // (hired ships only: a landing on a hostile beach has an order of its own)
}

/** A click on the map with something picked: say what it would do and wait for the word; where nothing can be done, the refusal comes at once. */
export function askOrder(pid: number): boolean {
  const strikers = strikersPicked(), sea = useWorldStore.getState().provinces.get(pid)?.isSea;
  if (strikers.length && !sea && previewOrder(pid) === 'Strike') { const z = aimedZone(strikers, pid); if (z) { askStrike(strikers, z.id); return true; } }
  if (strikers.length && sea && previewOrder(pid) === 'Strike') { askSeaStrike(strikers, pid); return true; }
  const says = orderSays(pid), first = useUnitStore.getState().units.find((x) => x.id === (useUnitMarkerStore.getState().group[0] ?? useUnitMarkerStore.getState().selectedUnit));
  if (first && !sea && !shiftHeld && domainOfType(first.type) === 'land' && controllerOf(pid) === playerActor() && (!says || /march/.test(says.title))) {
    const march = (useUnitStore.getState().routeTo(first.id, pid)?.route?.hours ?? Infinity) / 24, by = seaWay(pid, march);
    if (by) {
      const go = () => by.ids.forEach((id) => useUnitStore.getState().land(id, pid)), words = `by sea: ${turnWord(by.days)}, ${money(by.cost)} for the ships`;
      if (!says) { useUIStore.getState().setConfirm({ title: `${by.ids.length > 1 ? `${by.ids.length} units go` : `${unitName(first)} goes`} to ${placeName(pid)} by sea`, detail: `Arrives in ${turnWord(by.days)} · ${money(by.cost)} for hired ships · No way there by land`, go }); return true; }
      useUIStore.getState().setConfirm({ ...says, also: { label: `Go ${words}`, go }, go: () => { mapClick(pid); } }); return true;
    }
  }
  if (!says || shiftHeld) return order(says?.title ?? 'Order', () => mapClick(pid));
  useUIStore.getState().setConfirm({ ...says, go: () => { mapClick(pid); } });
  return true;
}
setMapClickHook(askOrder);

/** Give the order in the bar. */
export function confirmNow(): void {
  const c = useUIStore.getState().confirm;
  if (!c) return;
  useUIStore.getState().setConfirm(null);
  if (!c.final) { order(c.title, c.go); return; }
  // it has happened: neither it nor what was ordered before it can be taken back
  c.go(); forgetOrders(); touchStockpiles(); useEconomyStore.getState().recompute();
}

/** Send these to a place, from its own card: the same words and the same bar as a click on the map. */
export function askSend(ids: readonly string[], pid: number): void {
  const m = useUnitMarkerStore.getState();
  if (ids.length > 1) m.setGroup([...ids]); else m.selectUnit(ids[0]);
  askOrder(pid);
}

/* ---- going to a thing: the map, the search, a notice and the advisor all open the same card this way ---- */
export function showPlace(pid: number): void {
  const c = useWorldStore.getState().provinces.get(pid)?.centroid;
  useUIStore.setState({ pick: null, confirm: null });
  useUnitMarkerStore.getState().selectUnit(null);
  useUIStore.setState({ selectedProvinceId: pid, topic: null, thing: null, subject: null });
  if (c) mapControl.focus(c[0], c[1]);
}
/** The card of one building, with its province picked on the map. */
export function showWorks(pid: number, id: string, choose?: true): void {
  if (useUIStore.getState().selectedProvinceId !== pid) showPlace(pid);
  useUIStore.setState({ thing: { kind: 'works', pid, id, ...(choose ? { choose } : {}) }, topic: null, subject: null, confirm: null, pick: null });
}
export function showUnit(id: string): void {
  const u = useUnitStore.getState().units.find((x) => x.id === id), c = u && useWorldStore.getState().provinces.get(u.location)?.centroid;
  if (!u) return;
  useUIStore.setState({ selectedProvinceId: null, pick: null, topic: null, thing: null, subject: null });
  useUnitMarkerStore.getState().selectUnit(id);
  if (c) mapControl.focus(c[0], c[1]);
}
export function showBattle(pid: number): void {
  const c = useWorldStore.getState().provinces.get(pid)?.centroid;
  useUIStore.getState().openThing({ kind: 'battle', pid });
  if (c) mapControl.focus(c[0], c[1]);
}
/** The way to a weapon, step by step. */
export const showPath = (id: string): void => useUIStore.getState().openThing({ kind: 'path', id });
export const showNation = (id: string): void => useUIStore.getState().openThing({ kind: 'nation', id });
/** The page of one good, open at buying, selling or making it. */
export function openGood(id: StockId, side: 'buy' | 'sell' | 'make' = 'buy'): void { useTrade.setState({ want: id, side }); useUIStore.getState().openSubject({ kind: 'stock', id }); }
export function openTrade(want: StockId, tab: 'market' | 'deals' | 'arms' | 'offers' = 'market'): void { if (tab === 'market') return openGood(want); useTrade.setState({ want, tab }); useUIStore.getState().openTopic('trade'); }
export const openTopic = (id: TopicId): void => { if (id === 'trade' && !useTrade.getState().want) useTrade.setState({ want: 'OIL' }); useUIStore.getState().openTopic(id); };
/** Where to put one: ask the map for a province of ours, then its own list of zones. */
export function askWhere(code = '', name = 'a new building'): void {
  const me = playerActor() ?? '', ours = new Set(provincesOf(me));
  useUIStore.getState().setLens('economy');
  useUIStore.getState().setPick({ label: `Pick one of our provinces for: ${name}`, valid: ours, go: (pid) => {
    if (!ours.has(pid)) return;
    const o = code ? buildOptions(pid).find((x) => x.code === code) : undefined;
    useBuildAsk.setState({ pid, code: o?.ok ? code : '', why: !code || o?.ok ? '' : o?.reason ?? 'It does not fit there' });
    useUIStore.getState().setPick(null);
    showPlace(pid);
  } });
}

/** An ochre ring on the map: the bar says what it costs and gives, and builds it on the word. */
/** What lies unworked under the zone a building would take, if it is not the works for it; null when nothing is lost. `zone` left out: the one it would be given. */
export function lostUnder(kind: string, pid: number, zone?: number): { res: string; zone: number } | null {
  const at = zone ?? freeZone(kind, pid).zone?.id, d = at === undefined ? undefined : depositOn(pid, at), works = d && worksFor(d.res);
  if (!d || !works || works === kind || !!lineOfKind(kind)) return null; // (air defence and bunkers share their zone with a mine)
  return developmentsAt(pid).some((x) => x.zone === d.zone && x.kind === works) ? null : { res: d.res, zone: d.zone };
}
/** Building over something raw is asked about first, with what would be lost by it. `back`: the picking of a zone goes on. */
export function sureOver(kind: string, pid: number, zone: number | undefined, go: () => void, back: () => void): void {
  const lost = lostUnder(kind, pid, zone); if (!lost) return go();
  const works = BUILDING_BY_NAME.get(worksFor(lost.res)!)!, name = resourceById.get(lost.res)!.name.toLowerCase(), e = earningsOf(works.code, pid, lost.zone), a = (s: string) => `${/^[aeiou]/i.test(s) ? 'An' : 'A'} ${s.toLowerCase()}`, year = Math.max(0, e.net * 52), goods = e.stock.filter((x) => x.from !== 'saved').map((x) => `${amountGoods(x.id, x.perTurn)} a turn`);
  const gives = [year > 0 ? `${money(year)} a year` : '', ...goods].filter(Boolean).join(' and ');
  useUIStore.getState().setConfirm({ title: `This ground holds ${name}`, code: works.code, zone: lost.zone, detail: `${a(works.name)} here would earn ${gives || 'nothing in money'}. ${onlyOf(lost.res)}. While ${a(kind).toLowerCase()} stands here, the ${name} cannot be worked.`, yes: 'Build here anyway', no: { label: 'Pick another zone', go: back }, go });
}

export function askBuild(c: Chance): void {
  const at = useWorldStore.getState().provinces.get(c.pid)?.centroid;
  if (at) mapControl.focus(at[0], at[1]);
  useUIStore.getState().setConfirm({ title: `${c.name} in ${placeName(c.pid)}`, detail: (() => { const p = priceOfBuild(c.code, c.pid); return `${p ? `${priceSays(p)} ${afterSays(p)}` : money(c.cost)} Then +${amountOf(c.id, c.gain)} a turn.`; })(), code: c.code, go: () => { build(c.code, c.pid); } });
}

export function follow(a: Advice): void {
  if (a.build) askWhere();
  else if (a.unit) showUnit(a.unit);
  else if (a.stock) openTrade(a.stock);
  else if (a.pid !== undefined) showPlace(a.pid);
  else if (a.go) openTopic(a.go);
}
