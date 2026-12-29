/** The road crew (docs/SPEC_DOMINATION.md 9.5): a way is dragged over the map from one zone to another, and the crew lays it stretch by stretch, then takes the next one from its list. It stops at the front and says so. */
import { create } from 'zustand';
import { LINKS, type LandTier } from '@/config/roads';
import { gameDate, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { distanceKm } from '@/sim/movement';
import { neighbours } from '@/sim/graph';
import { linkKey } from '@/sim/roadChannel';
import { linkZones, zoneById, zoneProvince } from '@/sim/zones';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useRoadStore } from '@/store/roadStore';
import { useRoadCrew, type CrewOrder } from '@/store/roadCrewList';
import { useSimStore } from '@/store/simStore';
import { setMapDragHook, useUIStore } from '@/store/uiStore';
import { controllerOf, foesIn } from '@/store/unitStore';
import { afterSays, priceEach, turnsFor } from '@/store/works';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { zoneAtScreen } from '@/store/askNuke';
import type { WayAhead } from '@/store/wayAhead';

const nameOf = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const stands = (a: number, b: number, tier: LandTier) => (useRoadStore.getState().links[linkKey(a, b)]?.tier ?? 0) >= tier;
const comes = (a: number, b: number, tier: LandTier) => useRoadStore.getState().projects.some((p) => p.key === linkKey(a, b) && p.tier >= tier);

export interface RoadPlan { tier: LandTier; path: number[]; /** What is still to be laid of it. */ legs: { a: number; b: number; cost: number; days: number; km: number }[]; km: number; bridges: number; cost: number; turns: number; way: WayAhead }
/** The cheapest way over our own land that this kind can take, what stands already used where it can be. */
export function planRoad(from: number, to: number, tier: LandTier): RoadPlan | string {
  const a = zoneProvince(from), b = zoneProvince(to), me = playerActor() ?? '', w = useWorldStore.getState().provinces, q = useRoadStore.getState().quote;
  if (a === b) return 'Drag on to another province: the roads inside one come with it';
  if (w.get(a)?.nationId !== me || controllerOf(a) !== me) return 'It must begin on our land'; if (w.get(b)?.nationId !== me || controllerOf(b) !== me) return 'It must end on our land';
  const far = new Map([[a, 0]]), prev = new Map<number, number>(), open = new Set([a]), done = new Set<number>(); let why = '';
  while (open.size) {
    let n = -1; for (const o of open) if (n < 0 || far.get(o)! < far.get(n)!) n = o; open.delete(n); done.add(n); if (n === b) break;
    for (const m of neighbours(n)) {
      const p = w.get(m); if (done.has(m) || !p || p.isSea || p.nationId !== me || controllerOf(m) !== me) continue;
      let step: number; if (stands(n, m, tier) || comes(n, m, tier)) step = distanceKm(n, m) * LINKS[tier].costPerKm * 0.05; else { const r = q(n, m, tier, me); if (!r.ok) { if (n === a || m === b) why ||= r.reason ?? ''; continue; } step = r.cost!; }
      const d = far.get(n)! + step; if (d < (far.get(m) ?? Infinity)) { far.set(m, d); prev.set(m, n); open.add(m); }
    }
  }
  if (!prev.has(b)) return why || 'No way over our own land leads there';
  const path = [b]; while (path[0] !== a) path.unshift(prev.get(path[0])!);
  const legs: RoadPlan['legs'] = [], zones: number[] = []; let turns = 0; const stops: WayAhead['stops'] = [];
  for (let i = 1; i < path.length; i++) {
    const [x, y] = [path[i - 1], path[i]], c = linkZones(x, y); for (const z of c) if (zones[zones.length - 1] !== z) zones.push(z);
    if (!stands(x, y, tier) && !comes(x, y, tier)) { const r = q(x, y, tier, me); if (r.ok) { legs.push({ a: x, b: y, cost: r.cost!, days: r.days!, km: r.km! }); turns += turnsFor(r.days!); } }
    const end = zoneById(c[c.length - 1]); if (end && legs.length) stops.push({ at: [end.c[0], end.c[1]], n: turns });
  }
  if (!legs.length) return `${LINKS[tier].label === 'Railway' ? 'A railway' : `A ${LINKS[tier].label.toLowerCase()}`} joins them already`;
  const pts = zones.map((z) => zoneById(z)!).map((z): [number, number] => [z.c[0], z.c[1]]), bridges = zones.slice(1).filter((z, i) => zoneById(zones[i])?.x?.includes(z)).length;
  return { tier, path, legs, km: legs.reduce((n, l) => n + l.km, 0), bridges, cost: legs.reduce((n, l) => n + l.cost, 0), turns, way: { pts, cut: 0, stops, turns, slow: [], attack: false } };
}
/** "412 km in 4 stretches, 3 bridges. $21M a turn, 24 turns, $504M in all." */
export const roadSays = (p: RoadPlan): string => `${Math.round(p.km).toLocaleString('en-US')} km in ${p.legs.length} ${p.legs.length === 1 ? 'stretch' : 'stretches'}, ${p.bridges ? `${p.bridges} ${p.bridges === 1 ? 'bridge' : 'bridges'}` : 'no bridge'}. ${money(p.cost / p.turns)} a turn, ${turnsText(p.turns)}, ${money(p.cost)} in all.`;

/** Puts it on the crew's list; it begins at once if nothing is before it. */
export function orderRoad(p: RoadPlan): void { useRoadCrew.setState((s) => ({ seq: s.seq + 1, orders: [...s.orders, { id: s.seq + 1, tier: p.tier, path: p.path }] })); crewTurn(); }
/** Off the list; the stretch that is being laid is finished. */
export const dropRoad = (id: number): void => useRoadCrew.setState((s) => ({ orders: s.orders.filter((o) => o.id !== id) }));
/** What is left of an order, for the list. */
export function roadLeft(o: CrewOrder): { done: number; of: number; at: string; turns: number | null } {
  const legs = o.path.slice(1).map((b, i) => [o.path[i], b] as const), done = legs.filter(([a, b]) => stands(a, b, o.tier)).length, now = legs.find(([a, b]) => !stands(a, b, o.tier)), job = now && useRoadStore.getState().projects.find((p) => p.key === linkKey(now[0], now[1]));
  return { done, of: legs.length, at: now ? `${nameOf(now[0])} to ${nameOf(now[1])}` : '', turns: job ? turnsFor(Math.max(1, (job.completesAt - useSimStore.getState().gameHours) / 24)) : null };
}
const tell = (headline: string, detail: string, severity: 'INFO' | 'MEDIUM' = 'INFO') => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'ECONOMIC', kind: 'works', severity, headline, detail });
/** The crew's day's work: the first order of its list that can go on lays its next stretch, one stretch at a time. */
export function crewTurn(): void {
  const s = useRoadCrew.getState(), me = playerActor(); if (!s.orders.length || !me) return; let orders = s.orders; const road = useRoadStore.getState();
  if (orders.some((o) => o.path.slice(1).some((b, i) => road.projects.some((p) => p.nation === me && p.tier === o.tier && p.key === linkKey(o.path[i], b))))) return; // at work
  const hold = (o: CrewOrder, held: string, front: boolean) => { if (o.held !== held) { tell(front ? 'The road crew has stopped at the front' : 'The road crew waits', held, 'MEDIUM'); orders = orders.map((x) => (x.id === o.id ? { ...x, held } : x)); } };
  for (const o of s.orders) {
    const next = o.path.slice(1).map((b, i) => [o.path[i], b] as const).find(([a, b]) => !stands(a, b, o.tier));
    if (!next) { orders = orders.filter((x) => x.id !== o.id); tell(`${LINKS[o.tier].label} finished: ${nameOf(o.path[0])} to ${nameOf(o.path[o.path.length - 1])}`, orders.length ? 'The crew takes the next order from its list.' : 'The crew has nothing left to do.'); continue; }
    const shut = next.find((p) => controllerOf(p) !== me || foesIn(me, p)); if (shut !== undefined) { hold(o, `${nameOf(shut)} is not safe. It goes on when the land is ours and quiet.`, true); continue; }
    const r = road.lay(next[0], next[1], o.tier, me); if (!r.ok) { hold(o, `${nameOf(next[0])} to ${nameOf(next[1])}: ${r.reason ?? 'not possible'}.`, false); continue; }
    if (o.held) orders = orders.map((x) => (x.id === o.id ? { id: x.id, tier: x.tier, path: x.path } : x)); break;
  }
  if (orders !== s.orders) useRoadCrew.setState({ orders });
}

/** Drawing one on the map: which kind is held, where it was pressed, and the way to where the cursor is. */
interface Draw { tier: LandTier | null; from: number | null; to: number | null; plan: RoadPlan | null; why: string }
const rest: Draw = { tier: null, from: null, to: null, plan: null, why: '' };
export const useRoadDraw = create<Draw>(() => rest);
export function drawRoad(tier: LandTier | null): void {
  if (tier) useUIStore.setState({ subject: null, topic: null, thing: null }); // (the ways are drawn on the plain map)
  useRoadDraw.setState({ ...rest, tier }); const me = playerActor() ?? '';
  useUIStore.getState().setPick(tier && { label: `${LINKS[tier].label}: press on a zone and drag to where it shall go`, valid: new Set(provincesOf(me).filter((p) => controllerOf(p) === me)), go: () => undefined,
    hint: () => { const d = useRoadDraw.getState(); return d.plan ? `${Math.round(d.plan.km).toLocaleString('en-US')} km, ${turnsText(d.plan.turns)}, ${money(d.plan.cost)}` : d.why || 'Press here and drag'; } });
}
const zoneUnder = (): number | null => { const { hoveredProvinceId: pid, pointer: at } = useUIStore.getState(); return pid === null ? null : zoneAtScreen(pid, at.x, at.y)?.id ?? null; };
function follow(): void {
  const { tier, from, to } = useRoadDraw.getState(); if (!tier || from === null) return; const z = zoneUnder(); if (z === null || z === to) return;
  if (to !== null && zoneProvince(to) === zoneProvince(z)) return useRoadDraw.setState({ to: z });
  const p = planRoad(from, z, tier); useRoadDraw.setState({ to: z, plan: typeof p === 'string' ? null : p, why: typeof p === 'string' ? p : '' });
}
setMapDragHook({
  down: () => { const { tier } = useRoadDraw.getState(); if (!tier) return false; const z = zoneUnder(); if (z === null) return false; useUIStore.getState().setConfirm(null); useRoadDraw.setState({ from: z, to: z, plan: null, why: 'Drag to where it shall go' }); return true; },
  move: follow,
  up: () => {
    follow(); const { plan, tier } = useRoadDraw.getState(); if (!plan || !tier) return useRoadDraw.setState((s) => ({ ...s, from: null, to: null }));
    useRoadDraw.setState({ from: null }); // the way stays drawn until it is answered
    const first = plan.legs[0], price = priceEach(first.cost, {}, first.days);
    useUIStore.getState().setConfirm({ title: `${LINKS[tier].label} from ${nameOf(plan.path[0])} to ${nameOf(plan.path[plan.path.length - 1])}`, detail: `${roadSays(plan)} ${afterSays(price)}`, yes: 'Give it to the crew', go: () => { orderRoad(plan); drawRoad(tier); } });
  },
});
useUIStore.subscribe((s, p) => { if (p.pick && !s.pick && useRoadDraw.getState().tier && !s.confirm) return useRoadDraw.setState(rest); if (p.confirm && !s.confirm && useRoadDraw.getState().plan && useRoadDraw.getState().from === null) useRoadDraw.setState({ plan: null, to: null, why: '' }); });
