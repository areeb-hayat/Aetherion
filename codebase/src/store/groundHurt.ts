/**
 * RAW GROUND STRUCK FLAT (owner, 2026-12-27: "I can literally strike all the food or oil zones of an enemy and they starve").
 * An oil zone or a wheat zone gives something by itself, works or no works. Struck, it gives nobody anything for DAMAGE.groundTurns, or less if its holder pays to have it put right.
 * Kept with the buildings (their store is what is saved); a save from before has none.
 */
import { DAMAGE, SAVES_FUEL, BUILDING_BY_CODE } from '@/config/buildings';
import { goodOf } from '@/config/ores';
import { resourceById } from '@/config/resources';
import { zoneProvince } from '@/config/zones';
import { jobKinds } from '@/sim/worksChannel';
import { startWork } from '@/store/works';
import { gameDate } from '@/lib/format';
import type { PillageCause } from '@/sim/buildingChannel';
import type { StockId } from '@/config/stockpiles';
import { groundYield, STOCK_AT, stockFed, worksYield } from '@/sim/stockpiles';
import { useBuildingStore, siteOutput } from '@/store/buildings';
import { depositOn, depositsOf } from '@/store/deposits';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { controllerOf } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { earnerOf, takenShare } from '@/store/zoneHold';
import { stoppedBySiege } from '@/sim/siegeChannel';

const TURN = 168;
/** What a raw zone gives a turn: by itself as it lies, and what works on it add. Null where nothing we count lies there (gems and the like only add to output). */
export function zoneGives(pid: number, zone: number): { id: StockId; itself: number; works: number } | null {
  const d = depositOn(pid, zone), id = d && stockFed(d.res); if (!d || !id || !(goodOf(d.res) > 0)) return null;
  const n = depositsOf(pid).filter((x) => x.res === d.res).length;
  return { id, itself: groundYield(pid, d.res) / n, works: worksYield(pid, d.res) / n };
}
/** Shoals swim on: nobody strikes the sea flat (config/ores). */
export const UNSTRUCK = 'fish';
export interface GroundHurt { since: number; until: number; cause: PillageCause; /** Its holder has paid to have it back sooner. */ mending?: true }
const all = (): Record<number, GroundHurt> => useBuildingStore.getState().ground ?? {};
const now = () => useSimStore.getState().gameHours;
const say = (severity: 'HIGH' | 'INFO', headline: string, detail: string) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'ECONOMIC', kind: severity === 'HIGH' ? 'war' : 'works', severity, headline, detail });

/** What was done to this zone's ground, while it gives nothing. */
export const groundHurt = (zone: number): GroundHurt | undefined => { const h = all()[zone]; return h && h.until > now() ? h : undefined; };
/** Turns until it gives again. */
export const groundBack = (h: GroundHurt): number => Math.max(1, Math.ceil((h.until - now()) / TURN));

/** A blow on the ground of a zone: what lies in it is out of reach for a season. False where nothing lies. */
export function strikeGround(zone: number, cause: PillageCause, t = now()): boolean {
  const pid = zoneProvince(zone), d = depositOn(pid, zone); if (!d || d.res === UNSTRUCK) return false;
  useBuildingStore.setState({ ground: { ...all(), [zone]: { since: t, until: t + DAMAGE.groundTurns * TURN, cause } } });
  if (cause !== 'strike' && controllerOf(pid) === playerActor() && earnerOf(pid, zone) === playerActor()) say('HIGH', `${resourceById.get(d.res)?.name ?? 'Raw ground'} zone hit in ${useWorldStore.getState().provinces.get(pid)?.name}`, `It gives nothing for ${DAMAGE.groundTurns} turns. Click the zone and pay to have it back in ${DAMAGE.groundFast}.`);
  return true;
}
/** Pay to have it back sooner. */
export function repairGround(zone: number): { ok: boolean; reason?: string } {
  const h = groundHurt(zone), pid = zoneProvince(zone), t = now(); if (!h) return { ok: false, reason: 'Nothing to repair' };
  if (h.mending) return { ok: false, reason: 'Already being repaired' };
  if (controllerOf(pid) !== playerActor() || earnerOf(pid, zone) !== playerActor()) return { ok: false, reason: 'We do not hold it' };
  const until = Math.min(h.until, t + DAMAGE.groundFast * TURN), went = startWork({ id: `ground:${zone}`, kind: 'ground', nation: playerActor()!, cost: DAMAGE.groundPrice, days: (until - t) / 24 });
  if (!went.ok) return went;
  useBuildingStore.setState({ ground: { ...all(), [zone]: { ...h, mending: true, until } } });
  return { ok: true };
}
/** Daily: what is whole again is struck off, and we are told when it is ours. */
export function mendGround(t: number): void {
  const cur = all(); let next: Record<number, GroundHurt> | null = null;
  for (const [k, h] of Object.entries(cur)) {
    if (h.until > t) continue; const zone = Number(k), pid = zoneProvince(zone);
    next ??= { ...cur }; delete next[zone];
    if (earnerOf(pid, zone) === playerActor()) say('INFO', `The ${resourceById.get(depositOn(pid, zone)?.res ?? '')?.name.toLowerCase() ?? 'raw ground'} of ${useWorldStore.getState().provinces.get(pid)?.name} gives again`, 'What was struck there has been put right.');
  }
  if (next) useBuildingStore.setState({ ground: next });
}
/** Goods of a province that found no zone of their own: they lie all over it. */
export function zoneless(pid: number): string[] {
  const zoned = new Set(depositsOf(pid).map((d) => d.res));
  return Object.entries((useWorldStore.getState().provinces.get(pid)?.data.resources ?? {}) as Record<string, number>).filter(([r, n]) => n > 0 && !zoned.has(r) && stockFed(r)).map(([r]) => r);
}
/** The part of each deposit that lies under ground struck flat, for the depots. */
export function downNow(): { pid: number; res: string; share: number }[] {
  const out: { pid: number; res: string; share: number }[] = [], struck = new Map<number, number>();
  for (const k of Object.keys(all())) { const zone = Number(k), pid = zoneProvince(zone), d = groundHurt(zone) && depositOn(pid, zone); if (!d) continue; out.push({ pid, res: d.res, share: 1 / depositsOf(pid).filter((x) => x.res === d.res).length }); struck.set(pid, (struck.get(pid) ?? 0) + 1); }
  // what the province gives from no zone of its own goes with the zones that are struck, in their share
  for (const [pid, n] of struck) for (const res of zoneless(pid)) out.push({ pid, res, share: n / depositsOf(pid).length });
  return out;
}

/** What one power station or refinery saves its holder a turn at full work, by the good's number: gas and coal, or oil. */
export function savesOf(code: string): { k: number; amount: number }[] {
  const gw = BUILDING_BY_CODE.get(code)?.eff.power ?? 0, oil = SAVES_FUEL.oil[code] ?? 0, cane = SAVES_FUEL.power[code] ?? 0;
  return [...(gw > 0 || cane ? [{ k: STOCK_AT.POWER, amount: Math.max(0, gw) * SAVES_FUEL.perGw + cane }] : []), ...(oil ? [{ k: STOCK_AT.OIL, amount: oil }] : [])];
}
/** ...and what every one of them that stands and works saves today. */
export function savedNow(hours: number): { pid: number; holder: string; k: number; amount: number }[] {
  const out: { pid: number; holder: string; k: number; amount: number }[] = [];
  for (const [p, list] of Object.entries(useBuildingStore.getState().sites)) for (const x of list) {
    if (hours < x.doneAt || x.seed) continue; const s = savesOf(x.code); if (!s.length) continue;
    const pid = Number(p), holder = earnerOf(pid, x.zone), at = siteOutput(x) * (stoppedBySiege(pid, x.zone) ? 0 : 1) * (holder === x.nation ? 1 : takenShare(pid, holder));
    if (at > 0) for (const v of s) out.push({ pid, holder, k: v.k, amount: v.amount * at });
  }
  return out;
}
jobKinds.ground = {
  until: (id) => { const h = groundHurt(Number(id.slice(7))); return h?.mending ? h.until : null; }, pid: (id) => zoneProvince(Number(id.slice(7))),
  shift: (ids, by) => { const ground = { ...all() }; for (const id of ids) { const z = Number(id.slice(7)); if (ground[z]) ground[z] = { ...ground[z], until: ground[z].until + by }; } useBuildingStore.setState({ ground }); },
  name: (id) => { const z = Number(id.slice(7)), pid = zoneProvince(z); return `Repair: ${resourceById.get(depositOn(pid, z)?.res ?? '')?.name.toLowerCase() ?? 'raw ground'} in ${useWorldStore.getState().provinces.get(pid)?.name ?? ''}`; },
};
