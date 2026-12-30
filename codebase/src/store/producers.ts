/** Who makes the most of what (docs/SPEC_DOMINATION.md 8.6): for each resource the countries of the world by what they get out of ground they really hold. It is counted once a turn; the first three sell dearer and are listened to, and the first may squeeze the market. */
import { create } from 'zustand';
import { ORES, RANK } from '@/config/ores';
import { RESOURCES } from '@/config/resources';
import { WORKS_BONUS } from '@/config/buildings';
import { STOCKS, STOCK_IDS, type StockId } from '@/config/stockpiles';
import { persist } from 'zustand/middleware';
import { givers } from '@/sim/stockpiles';
import { oresNow, oreWorks, oresOf } from '@/sim/oreChannel';
import { roll } from '@/sim/luck';
import { addOpinionTerm } from '@/sim/fearChannel';
import { gameDate } from '@/lib/format';
import { deferredStorage } from '@/lib/deferredStorage';
import { GROWS, STEPS, stepOf, stepSays } from '@/config/ores';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { flowsNow } from '@/store/stockpiles';
import { STOCK_AT } from '@/sim/stockpiles';
import { useBuildingStore } from '@/store/buildings';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

export interface Maker { nation: string; /** What it gets, in points of ground. */ amount: number; share: number }
let kept: { key: string; control: unknown; sites: unknown; ores: unknown; of: Map<string, Maker[]> } | null = null;
/** Every province with something in the ground, and what: gone through again only when the ground or an owner changes. */
let rich: { w: unknown; rev: number; ores: unknown; of: [number, string | null, [string, number][]][] } | null = null;
function richLand(): [number, string | null, [string, number][]][] {
  const { provinces: w, sovereigntyRev: rev } = useWorldStore.getState(), ores = oresNow(); if (rich?.w === w && rich.rev === rev && rich.ores === ores) return rich.of;
  const of: [number, string | null, [string, number][]][] = [];
  for (const p of w.values()) { const l = Object.entries((p.data.resources ?? {}) as Record<string, number>).filter(([r, n]) => n > 0 && ORES[r]); if (l.length) of.push([p.id, p.nationId || null, l]); }
  rich = { w, rev, ores, of }; return of;
}
export function ranking(): ReadonlyMap<string, Maker[]> {
  const w = useWorldStore.getState().provinces, control = useUnitStore.getState().control, sites = useBuildingStore.getState().sites, key = `${w.size}:${Math.floor(useSimStore.getState().gameHours / 168)}`;
  if (kept?.key === key && kept.control === control && kept.sites === sites && kept.ores === oresNow()) return kept.of;
  const by = new Map<string, Map<string, number>>(Object.keys(ORES).map((r) => [r, new Map()]));
  for (const [pid, owner, l] of richLand()) { const who = control[pid] ?? owner; if (who) for (const [r, n] of l) { const m = by.get(r)!; m.set(who, (m.get(who) ?? 0) + n); } }
  const of = new Map<string, Maker[]>();
  for (const [r, m] of by) {
    // works dig out more than the ground gives by itself: each counts as so many plain points more
    for (const n of m.keys()) { const x = oreWorks(n, r); if (x) m.set(n, m.get(n)! + x * WORKS_BONUS * 2); }
    const all = [...m.values()].reduce((a, b) => a + b, 0) || 1; of.set(r, [...m].map(([nation, amount]) => ({ nation, amount, share: amount / all })).sort((a, b) => b.amount - a.amount || (a.nation < b.nation ? -1 : 1)));
  }
  kept = { key, control, sites, ores: oresNow(), of }; return of;
}
export const placeOf = (nation: string, res: string): number => (ranking().get(res)?.findIndex((x) => x.nation === nation) ?? -1) + 1;
const NAMED = new Map(RESOURCES.map((r) => [r.id, r.name]));
export const oreName = (res: string): string => NAMED.get(res) ?? res;
/** The top three places a country holds: what they are worth to it. */
export const topPlaces = (nation: string): { res: string; place: number }[] => Object.keys(ORES).map((res) => ({ res, place: placeOf(nation, res) })).filter((x) => x.place >= 1 && x.place <= 3);
export const rankInfluence = (nation: string): number => topPlaces(nation).reduce((n, x) => n + RANK.influence[x.place - 1] * (RANK.double.includes(x.res) ? 2 : 1), 0);
/** What the seller of a good gets beyond the going price, by its best place among those who get it out of the ground. */
export const rankPrice = (nation: string, id: StockId): number => Math.max(0, ...givers(id).map((r) => RANK.price[placeOf(nation, r) - 1] ?? 0));

/* ---- squeezing the market ------------------------------------------------------------------------------------------------ */
/** The goods that somebody holds back, by whom and until when (hours). */
interface Held { on: Partial<Record<StockId, { nation: string; since: number; until: number; hit: string[] }>>; /** Our places and steps when we last looked. */ was: Record<string, number>; steps: Record<string, number> }
const none = (): Held => ({ on: {}, was: {}, steps: {} });
export const useSqueeze = create<Held>()(persist(none, { name: 'aetherion-producers', version: 1, storage: deferredStorage() as never }));
export const resetProducers = (): void => useSqueeze.setState(none());
export const maySqueeze = (nation: string, id: StockId): boolean => givers(id).some((r) => placeOf(nation, r) === 1);
export const squeezed = (id: StockId): string | null => { const s = useSqueeze.getState().on[id]; return s && s.until > useSimStore.getState().gameHours && maySqueeze(s.nation, id) ? s.nation : null; };
export const squeezePrice = (id: StockId): number => (squeezed(id) ? 1 + RANK.squeeze.price : 1);
/** Whoever has to buy that good, and pays for it. */
const hitBy = (nation: string, id: StockId): string[] => { const k = STOCK_AT[id]; return [...flowsNow()].filter(([n, f]) => n !== nation && f.made[k] < f.base[k] * 0.98).map(([n]) => n).sort(); };
/** Buyers grow angrier with every turn of it. */
addOpinionTerm((a, b) => { let sum = 0; for (const s of Object.values(useSqueeze.getState().on)) if (s && s.nation === b && s.hit.includes(a)) sum -= Math.min(24, 4 + (RANK.squeeze.anger * (useSimStore.getState().gameHours - s.since)) / 168); return sum; }, 'They squeeze the market');
export function squeeze(nation: string, id: StockId, on: boolean): boolean {
  if (on && !maySqueeze(nation, id)) return false;
  const next = { ...useSqueeze.getState().on }; if (on) next[id] = { nation, since: useSimStore.getState().gameHours, until: useSimStore.getState().gameHours + RANK.squeeze.turns * 168, hit: hitBy(nation, id) }; else delete next[id];
  useSqueeze.setState({ on: next }); return true;
}

/** Once a turn: places won and lost, steps reached, and whoever squeezes the market. */
export function producersWeek(t: number): void {
  const me = playerActor(); if (!me) return;
  const s = useSqueeze.getState(), first = !Object.keys(s.was).length, was: Record<string, number> = {}, steps: Record<string, number> = {}, on = { ...s.on };
  const say = (headline: string, detail: string, severity: 'LOW' | 'MEDIUM' = 'LOW') => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(t), category: 'ECONOMIC', kind: 'works', severity, headline, detail });
  for (const res of Object.keys(ORES)) {
    const at = placeOf(me, res), had = s.was[res] ?? 0; was[res] = at; if (first || at === had) continue;
    const top = (p: number) => p >= 1 && p <= 3, name = oreName(res).toLowerCase();
    if (top(at) && (!top(had) || at < had)) say(`We make the ${['most', 'second most', 'third most'][at - 1]} ${name} in the world`, `Our goods of it sell ${Math.round(RANK.price[at - 1] * 100)}% dearer, and we are listened to more.`, 'MEDIUM');
    else if (top(had) && at > had) { const by = ranking().get(res)![had - 1]?.nation; say(`${useWorldStore.getState().nations.get(by)?.name ?? 'Another country'} makes more ${name} than we do`, top(at) ? 'We are one place down.' : 'We are out of the first three, and lose what that brought us.', 'MEDIUM'); }
  }
  for (const [res, n] of Object.entries(oresOf(me))) { const now = stepOf(n); steps[res] = now; if (GROWS[res] && now > (s.steps[res] ?? 0)) say(`${oreName(res)}: we are now called ${now === 3 ? `a ${oreName(res).toLowerCase()} power` : `a ${STEPS[now - 1].name.toLowerCase()}`}`, `${stepSays(res, now)}.`, 'MEDIUM'); }
  for (const id of STOCK_IDS) {
    const q = on[id];
    if (q && (q.until <= t || !maySqueeze(q.nation, id))) { delete on[id]; say(`${STOCKS[id].label} flows freely again`, 'Nobody holds it back any more: the price falls.'); }
    // a power that is on bad terms with many of its buyers holds its goods back now and then
    else if (!q && Math.floor(t / 168) % 13 === STOCK_IDS.indexOf(id) && roll(`squeeze|${id}|${Math.floor(t / 168)}|${me}`) < 0.05) {
      const by = givers(id).map((r) => ranking().get(r)?.[0]?.nation).find((n) => n && n !== me); if (!by) continue;
      const hit = hitBy(by, id), d = useDiplomacyStore.getState(); if (hit.filter((n) => d.opinionOf(by, n) < -20).length < 8) continue;
      on[id] = { nation: by, since: t, until: t + RANK.squeeze.turns * 168, hit }; say(`${useWorldStore.getState().nations.get(by)?.name} holds back its ${STOCKS[id].label.toLowerCase()}`, `It makes the most of it in the world. The price is ${Math.round(RANK.squeeze.price * 100)}% higher for everybody${hit.includes(me) ? ', and we have to buy it' : ''}.`, 'MEDIUM');
    }
  }
  useSqueeze.setState({ was, steps, on });
}
