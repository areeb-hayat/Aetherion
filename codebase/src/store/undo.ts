/** Taking back the last order of the turn (S13, SPEC_HUD 10.4). The clock stands still while orders are given, so what a click changes is that order and nothing else:
 *  before every click the state of the whole campaign is remembered (only references: no store changes its state in place), and undoing puts the changed stores back
 *  the way a loaded save is put back, so everything that reads them hears of it. */
import { create } from 'zustand';
import { HUD } from '@/config/hud';
import type { OrderKind } from '@/config/sound';
import { UNIT_DOMAIN_OF } from '@/store/undoKinds';
import { putTreasury } from '@/engine/engineSingleton';
import { publish as publishBuildings } from '@/store/buildings';
import { publishFronts } from '@/store/landWar';
import { republishBlockade } from '@/store/blockades';
import { forgetMeeting, unDone } from '@/store/meeting';
import { useNotificationStore } from '@/store/notificationStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { holdCensus } from '@/store/census';
import { holdBonds } from '@/store/bonds';
import { CAMPAIGN } from '@/store/campaignStores';
import { touchStockpiles } from '@/store/stockpiles';
import { takenByHand } from '@/store/standing';
import type { Unit } from '@/sim/units';
import { useTurns } from '@/store/turns';
import { lookAround } from '@/store/works';
import { useEconomyStore } from '@/store/economyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useWorldStore } from '@/store/worldStore';

type Bag = Record<string, unknown>;
interface Snap { land: Map<number, string>; states: object[]; treasury: number; toasts: unknown; log: unknown }
export interface Given { id: number; label: string; /** What it is about (config/sound): the sound of giving it. */ about: OrderKind }
export const useOrders = create<{ list: (Given & { before: Snap })[]; next: number }>(() => ({ list: [], next: 1 }));

/** Who owns what: provinces change hands in place, so this one is copied, once for each time a border moves. */
let land = new Map<number, string>(), landAt = '';
function owners(): Map<number, string> {
  const w = useWorldStore.getState(), at = `${w.provinceCount}:${w.sovereigntyRev}`;
  if (at !== landAt) { landAt = at; land = new Map(); w.provinces.forEach((p, id) => { if (!p.isSea && p.nationId) land.set(id, p.nationId); }); }
  return land;
}

export const remember = (): Snap => { holdBonds(); holdCensus(); const n = useNotificationStore.getState(); return { land: owners(), states: CAMPAIGN.map((s) => s.getState()), treasury: useSimStore.getState().treasury, toasts: n.toasts, log: n.log }; };

/** What a store works out for itself while somebody only looks: a change in these is not an order. */
const NOT_ORDERS = new Set(['rev', 'ledger', 'financing', 'units', 'installations', 'loyalty', 'sideRev', 'seenAt', 'seen', 'looked', 'lastTick']);
/** Our own units and bases, one word each: other countries get theirs only when somebody looks at them. */
const ours = (s: Bag, me: string): string => (Array.isArray(s.units) ? (s.units as { id: string; nation: string; order?: unknown; location: number; zone?: number; strength: number }[]).filter((u) => u.nation === me).map((u) => `${u.id}${u.location}${u.zone ?? ''}${JSON.stringify(u.order ?? '')}`).join() + (s.installations as { nation: string }[]).filter((i) => i.nation === me).length : '');
/** Did anything of ours change since? */
export function changedSince(b: Snap): boolean {
  if (Math.abs(useSimStore.getState().treasury - b.treasury) > 0.5) return true;
  const me = useSessionStore.getState().playerNation ?? '';
  return CAMPAIGN.some((store, i) => {
    const now = store.getState() as Bag, was = b.states[i] as Bag;
    if (now === was) return false;
    return Object.keys(now).some((k) => !NOT_ORDERS.has(k) && now[k] !== was[k] && typeof now[k] !== 'function') || (now.units !== was.units && ours(now, me) !== ours(was, me));
  });
}

/** What an order was about, read off what it changed. */
export function aboutOf(b: Snap): OrderKind {
  const me = useSessionStore.getState().playerNation ?? '', changed = new Set(CAMPAIGN.filter((s, i) => s.getState() !== b.states[i]).map((s) => s.persist.getOptions().name ?? '')), has = (...n: string[]) => n.some((x) => changed.has(`aetherion${x}`));
  if (has('-assaults')) return 'attack';
  const at = CAMPAIGN.findIndex((s) => s.persist.getOptions().name === 'aetherion-units');
  if (has('-units')) {
    type U = { id: string; nation: string; type: string; order?: { kind?: string } }; const list = (x: object) => (x as { units: U[] }).units.filter((u) => u.nation === me);
    const was = new Map(list(b.states[at]).map((u) => [u.id, u])), now = list(CAMPAIGN[at].getState()), sent = now.find((u) => was.has(u.id) && was.get(u.id)!.order !== u.order);
    if (sent) return UNIT_DOMAIN_OF(sent.type);
    if (now.length !== was.size) return 'recruit';
  }
  if (has('-research')) return 'research';
  if (has('-works', '-buildings', '-plants', '-projects', '-roads', '-ports')) return 'build';
  if (has('-training', '-manpower')) return 'recruit';
  return useSimStore.getState().treasury - b.treasury > 1e6 ? 'coins' : 'deal';
}

/** Keep what was just done as an order that can be taken back, if it was one. */
export function noteOrder(label: string, before: Snap): boolean {
  if (useTurns.getState().running || !changedSince(before)) return false;
  takenByHand((before.states[CAMPAIGN.findIndex((s) => s.persist.getOptions().name === 'aetherion-units')] as { units: Unit[] }).units);
  useOrders.setState((s) => ({ next: s.next + 1, list: [...s.list, { id: s.next, label, about: aboutOf(before), before }].slice(-HUD.undo) }));
  // the figures along the top follow the order at once: the budget and what the stocks will do are reckoned anew
  touchStockpiles();
  useEconomyStore.getState().recompute();
  lookAround(); // (money or goods came in: something that waits may go on)
  return true;
}
let depth = 0;
/** Give an order under a name of its own. */
export function order<T>(label: string, run: () => T): T {
  const before = remember(); depth++;
  try { return run(); } finally { depth--; if (depth === 0) noteOrder(label, before); }
}
/** The number of the order given last. */
export const lastOrder = (): number | undefined => useOrders.getState().list.at(-1)?.id;
export const forgetOrders = (): void => { if (useOrders.getState().list.length) useOrders.setState({ list: [] }); };

/** Put the campaign back to where it was before the last order. */
export function undoLast(): string | null {
  const last = useOrders.getState().list.at(-1);
  if (!last || useTurns.getState().running) return null;
  restore(last.before);
  useOrders.setState((s) => ({ list: s.list.slice(0, -1) }));
  unDone(last.id);
  return last.label;
}
export function restore(b: Snap): void {
  if (b.land !== owners()) {
    const back = new Map<string, number[]>();
    for (const [pid, who] of b.land) if (land.get(pid) !== who) back.set(who, [...(back.get(who) ?? []), pid]);
    for (const [who, pids] of back) useWorldStore.getState().transfer(pids, who);
  }
  const touched = CAMPAIGN.map((s, i) => [s, b.states[i]] as const).filter(([s, was]) => s.getState() !== was);
  for (const [s, was] of touched) {
    const now = s.getState() as Bag, back: Bag = {};
    for (const [k, v] of Object.entries(was)) if (typeof v !== 'function') back[k] = k === 'rev' ? (now.rev as number) + 1 : v; // a new number, so nothing that remembers by it keeps the undone world
    s.setState(back);
  }
  putTreasury(b.treasury);
  for (const [s, was] of touched) {
    const o = s.persist.getOptions(), rev = (s.getState() as Bag).rev;
    if (!o.storage || !o.name) continue;
    o.storage.setItem(o.name, { state: o.partialize ? o.partialize(was as never) : was, version: o.version ?? 0 });
    void s.persist.rehydrate();
    if (typeof rev === 'number') s.setState({ rev: rev + 1 });
  }
  useNotificationStore.setState({ toasts: b.toasts, log: b.log } as never);
  // what the first moment after a load works out again
  useRegimeStore.getState().syncOverrides();
  publishFronts();
  publishBuildings(useSimStore.getState().gameHours);
  republishBlockade();
  useEconomyStore.getState().recompute();
}
// a turn that runs, or another campaign, closes the book
useTurns.subscribe((s, p) => { if (s.running !== p.running) forgetOrders(); });
useSessionStore.subscribe((s, p) => { if (s.startedISO !== p.startedISO || s.screen !== p.screen) { forgetOrders(); forgetMeeting(); } });
