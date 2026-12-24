/** One order flow everywhere (S13, SPEC_HUD 5 and 10.3): pick the thing, pick a place, read what will happen, confirm. This writes the line in the bar and gives the order. */
import { bagWords } from '@/features/hud/bagWords';
import { useTrade } from '@/features/trade/common';
import type { TopicId } from '@/config/hud';
import type { StockId } from '@/config/stockpiles';
import { domainOfType, unitName } from '@/sim/units';
import { helpLevel } from '@/config/difficulty';
import { assaultPlan, lossWords, oddsWords } from '@/store/assault';
import { forecastStrike } from '@/store/airWar';
import { mapClick, previewOrder, useAim } from '@/store/clickStrike';
import { shiftHeld } from '@/store/queue';
import { launcherById } from '@/store/silos';
import { plotCourse } from '@/sim/naval';
import { useBuildAsk } from '@/store/buildAsk';
import { build, buildOptions } from '@/store/buildings';
import type { Chance } from '@/store/sources';
import { compact, money } from '@/lib/format';
import { playerActor } from '@/store/diplomacyStore';
import { marchWay, orderCost } from '@/store/stockpiles';
import { WAY_WORDS } from '@/sim/marchFuel';
import { order } from '@/store/undo';
import { setMapClickHook, useUIStore, type Confirm } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { mapControl } from '@/map/mapControl';
import { turnWord } from '@/lib/turnText';
import type { Advice } from '@/store/advisor';

const placeName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'there';

/** What the order on this place is, how long, at what odds and cost. */
export function orderSays(pid: number): { title: string; detail: string; odds?: Confirm['odds'] } | null {
  let odds: Confirm['odds'];
  const what = previewOrder(pid);
  if (!what) return null;
  const { selectedUnit, group } = useUnitMarkerStore.getState();
  const ids = group.length > 1 ? group : selectedUnit ? [selectedUnit] : [];
  const u = launcherById(ids[0] ?? null), units = useUnitStore.getState().units;
  if (!u) return null;
  const [verb, extra] = what.replace(/\s*\(T: aim\)/, '').split(' · ');
  const who = ids.length > 1 ? `${ids.length} units` : unitName(u), parts: string[] = [];
  if (/^Assault/.test(verb)) { const p = assaultPlan([...ids], pid); if (helpLevel() !== 'thin') { parts.push(p.ok ? lossWords(p) : oddsWords(p)); if (p.ok) odds = { us: u.nation, them: controllerOf(pid), share: p.ours / Math.max(0.01, p.ours + p.theirs), says: lossWords(p) }; } if (p.facing && !(p.ok && p.theirs <= 0.2)) parts.push(`Facing ${p.facing}`); parts.push(p.says); if (p.etaDays) parts.push(`They arrive together in ${turnWord(p.etaDays)}`); }
  else if (verb === 'Strike') {
    const f = u.id.startsWith('silo:') ? null : forecastStrike([u.id], [], pid, useWorldStore.getState().provinces.get(pid)?.isSea ? 'SHIPS' : useAim.getState().aim);
    if (f) {
      if (helpLevel() !== 'thin') parts.push(`About ${Math.round(f.targetLoss * 100)}% of what stands there would be hit`, `${f.lostAircraft < 0.5 ? 'hardly an' : `about ${Math.round(f.lostAircraft)}`} aircraft lost`);
      const guns = f.sams + f.onTheWay;
      parts.push(guns || f.interceptors ? `In the way: ${[guns ? `${guns} air defence ${guns === 1 ? 'site' : 'sites'}` : '', f.interceptors ? `${f.interceptors} fighter ${f.interceptors === 1 ? 'squadron' : 'squadrons'}` : ''].filter(Boolean).join(', ')}` : 'Nothing in the way');
    }
  } else if (extra) parts.push(`Arrives in ${extra}`);
  else if (domainOfType(u.type) === 'land' && verb.startsWith('March')) { const d = Math.max(...ids.map((id) => useUnitStore.getState().routeTo(id, pid)?.route?.hours ?? 0)); if (d) parts.push(`Arrives in ${turnWord(d / 24)}`); }
  else if (verb === 'Sail') { const c = plotCourse(u, pid); if (!c) return null; parts.push(`Arrives in ${turnWord(c.hours / 24)}`); }
  const sum: Record<string, number> = {}, mine = ids.filter((id) => units.some((x) => x.id === id));
  for (const id of mine) for (const [k, v] of Object.entries(orderCost(id, pid))) sum[k] = (sum[k] ?? 0) + v!;
  const bag = bagWords(sum), way = bag && domainOfType(u.type) === 'land' ? marchWay(u, pid) : null;
  if (bag) parts.push(`Uses ${bag}${way && way.oil > 0 ? `, mostly ${WAY_WORDS[way.way]}` : ''}`);
  const word = verb.startsWith('Assault') ? 'attacks' : verb.startsWith('March') ? 'marches to' : verb === 'Sail' ? 'sails to' : verb === 'Shell' ? 'shells' : verb === 'Strike' ? 'strikes' : verb === 'Land on carrier' ? 'lands on the carrier at' : 'moves to';
  return { title: `${who} ${ids.length > 1 ? word.replace(/^attacks/, 'attack').replace(/^marches/, 'march') : word} ${placeName(pid)}`, detail: parts.map((x) => x.replace(/\.$/, '')).join(' · '), odds };
}

/** A click on the map with something picked: say what it would do and wait for the word; where nothing can be done, the refusal comes at once. */
export function askOrder(pid: number): boolean {
  const says = orderSays(pid);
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
  order(c.title, c.go);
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
export const showNation = (id: string): void => useUIStore.getState().openThing({ kind: 'nation', id });
export function openTrade(want: StockId, tab: 'market' | 'deals' | 'arms' | 'offers' = 'market'): void { useTrade.setState({ want, tab }); useUIStore.getState().openTopic('trade'); }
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
export function askBuild(c: Chance): void {
  const at = useWorldStore.getState().provinces.get(c.pid)?.centroid;
  if (at) mapControl.focus(at[0], at[1]);
  useUIStore.getState().setConfirm({ title: `${c.name} in ${placeName(c.pid)}`, detail: `${money(c.cost)}, ready in ${turnWord(c.turns * 7)}, then +${compact(c.gain)} a turn`, go: () => { build(c.code, c.pid); } });
}

export function follow(a: Advice): void {
  if (a.build) askWhere();
  else if (a.unit) showUnit(a.unit);
  else if (a.stock) openTrade(a.stock);
  else if (a.pid !== undefined) showPlace(a.pid);
  else if (a.go) openTopic(a.go);
}
