/** The health of a base: strikes take it off, and under `BASE.outAt` nothing works there (no aircraft fly, no ship is served, nobody is trained) until it has been repaired. It does not mend by
 *  itself: its owner pays for the repair. Kept in the unit store's `infra`, flagged `base`. */
import { BASE, INSTALLATION_LABEL, WORKS_AS, type InstallationKind } from '@/config/installations';
import { jobKinds } from '@/sim/worksChannel';
import { forget, startWork, stopWork } from '@/store/works';
import { BASE_CODE } from '@/config/developments';
import { DAMAGE } from '@/config/buildings';
import type { StockId } from '@/config/stockpiles';
import { stockToBuild } from '@/sim/developments';
import type { HitResult } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { publishInfra, useUnitStore, controllerOf } from '@/store/unitStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { gameDate } from '@/lib/format';

const keyOf = (pid: number, kind: InstallationKind) => `${pid}:${WORKS_AS[kind]}`;
const DAY = 24, now = () => useSimStore.getState().gameHours;
type Entry = { health: number; until?: number; base?: true; mend?: number; /** Hits since it went out of work (absent: one). */ hits?: number };
const put = (k: string, v: Entry | null) => { const infra = { ...useUnitStore.getState().infra }; if (v) infra[k] = v; else delete infra[k]; useUnitStore.setState((s) => ({ infra, rev: s.rev + 1 })); publishInfra(infra); };

export interface BaseState { health: number; out: boolean; /** Turns until the repair is done. */ turns: number | null; cost: number; days: number; /** The goods the repair takes. */ bag: Partial<Record<StockId, number>>; hits: number }
/** What a base is worth today, and what putting it right costs. */
export function baseState(pid: number, kind: InstallationKind): BaseState {
  const e = useUnitStore.getState().infra[keyOf(pid, kind)] as Entry | undefined, health = e?.health ?? 1, hurt = 1 - health;
  const whole = useUnitStore.getState().baseCost(pid, kind);
  const bag: Partial<Record<StockId, number>> = {}; for (const [k, v] of Object.entries(hurt > 0 ? stockToBuild(BASE_CODE[kind], 1) : {})) bag[k as StockId] = Math.round(v! * BASE.repairShare * hurt * 100) / 100;
  return { bag, hits: e?.hits ?? 1, health, out: e !== undefined && (e.until !== undefined || health <= BASE.outAt), turns: e?.mend === undefined ? (e?.until === undefined ? null : Math.max(1, Math.ceil((e.until - now()) / (7 * DAY)))) : Math.max(1, Math.ceil((e.mend - now()) / (7 * DAY))),
    cost: Math.round(whole * BASE.repairShare * hurt), days: Math.max(7, Math.ceil((BASE.repairDays[kind] * hurt) / 7) * 7) };
}
/** What the next hit would do to it. */
export const nextBaseHit = (pid: number, kind: InstallationKind): HitResult => { const s = baseState(pid, kind); return s.turns !== null ? 'undone' : !s.out ? 'damaged' : s.hits + 1 >= DAMAGE.destroyedAt ? 'destroyed' : 'worse'; };
/** A strike takes `loss` of its whole health off it. A repair under way is undone, with what was paid. A base out of work that is hit again gets worse, and then nothing of it is left. */
export function hitBase(pid: number, kind: InstallationKind, loss: number): { health: number; out: boolean; did: HitResult } {
  const was = baseState(pid, kind), k = keyOf(pid, kind);
  if (was.turns !== null) stopWork(`mend:${k}`, 0);
  const hits = was.out && was.turns === null ? was.hits + 1 : was.hits;
  if (hits >= DAMAGE.destroyedAt) { destroyBase(pid, kind); return { health: 0, out: false, did: 'destroyed' }; }
  const health = was.out ? was.health * (was.turns === null ? BASE.again : 1) : Math.max(0, was.health - loss);
  put(k, { health, base: true, ...(hits > 1 ? { hits } : {}) });
  return { health, out: !was.out && health <= BASE.outAt, did: was.turns !== null ? 'undone' : was.out ? 'worse' : 'damaged' };
}
/** Nothing is left of it: it has to be built again. */
export function destroyBase(pid: number, kind: InstallationKind): void {
  const k = keyOf(pid, kind), base = useUnitStore.getState().installations.find((i) => i.province === pid && i.kind === kind);
  forget([`mend:${k}`]); put(k, null);
  if (!base) return;
  useUnitStore.setState((s) => ({ installations: s.installations.filter((i) => i !== base), rev: s.rev + 1 }));
  if (base.nation === playerActor()) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', severity: 'HIGH', headline: `${INSTALLATION_LABEL[kind]} destroyed in ${useWorldStore.getState().provinces.get(pid)?.name}`, detail: 'Nothing of it can be saved: it has to be built again. What was stationed there needs another base.' });
}
/** A base being built here, on this zone; hit, it is lost with what was paid. (Only ours are built piece by piece.) */
export const baseSite = (pid: number, zone?: number): InstallationKind | null => { const s = useUnitStore.getState(); return s.building[pid] === undefined || (zone !== undefined && s.baseAt[pid] !== undefined && s.baseAt[pid] !== zone) ? null : s.makes[pid] ?? 'ACADEMY'; };
export function loseBaseSite(pid: number): boolean {
  if (useUnitStore.getState().building[pid] === undefined) return false;
  stopWork(`base:${pid}`, 0);
  useUnitStore.setState((s) => { const building = { ...s.building }, makes = { ...s.makes }, baseAt = { ...s.baseAt }; delete building[pid]; delete makes[pid]; delete baseAt[pid]; return { building, makes, baseAt, rev: s.rev + 1 }; });
  return true;
}
export function repairBase(pid: number, kind: InstallationKind, nation = playerActor() ?? ''): { ok: boolean; reason?: string } {
  const s = baseState(pid, kind);
  if (s.health >= 1) return { ok: false, reason: 'Nothing to repair' };
  if (s.turns !== null) return { ok: false, reason: 'Already being repaired' };
  if (controllerOf(pid) !== nation) return { ok: false, reason: 'We do not hold it' };
  const went = startWork({ id: `mend:${keyOf(pid, kind)}`, kind: 'mend', nation, cost: s.cost, bag: s.bag, days: s.days });
  if (!went.ok) return went;
  put(keyOf(pid, kind), { health: s.health, base: true, mend: now() + s.days * DAY, ...(s.hits > 1 ? { hits: s.hits } : {}) });
  return { ok: true };
}
const entryOf = (id: string) => useUnitStore.getState().infra[id.slice(5)] as Entry | undefined;
jobKinds.mend = {
  until: (id) => entryOf(id)?.mend ?? null, pid: (id) => Number(id.split(':')[1]),
  shift: (ids, h) => { const infra = { ...useUnitStore.getState().infra } as Record<string, Entry>; for (const id of ids) { const k = id.slice(5); if (infra[k]?.mend !== undefined) infra[k] = { ...infra[k], mend: infra[k].mend! + h }; } useUnitStore.setState((s) => ({ infra: infra as typeof s.infra, rev: s.rev + 1 })); publishInfra(infra as never); },
  name: (id) => { const [, pid, works] = id.split(':'), kind = (Object.keys(WORKS_AS) as InstallationKind[]).find((k) => WORKS_AS[k] === works); return `Repair: ${kind ? INSTALLATION_LABEL[kind].toLowerCase() : 'base'} in ${useWorldStore.getState().provinces.get(Number(pid))?.name ?? ''}`; },
};

/** Daily: repairs that are done; the others order theirs by themselves. */
export function mendBases(gameHours: number): void {
  const me = playerActor();
  for (const [k, v] of Object.entries(useUnitStore.getState().infra) as [string, Entry][]) {
    if (!v.base) continue;
    const pid = Number(k.split(':')[0]), kind = (Object.keys(WORKS_AS) as InstallationKind[]).find((x) => WORKS_AS[x] === k.split(':')[1])!;
    const base = useUnitStore.getState().installations.find((i) => i.province === pid && i.kind === kind);
    if (!base) { put(k, null); continue; }
    if (v.mend !== undefined) {
      if (gameHours < v.mend) continue;
      put(k, null);
      if (base.nation === me) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(gameHours), category: 'MILITARY', severity: 'INFO', headline: `${INSTALLATION_LABEL[kind]} in ${useWorldStore.getState().provinces.get(pid)?.name} is repaired` });
    } else if (base.nation !== me) repairBase(pid, kind, base.nation);
  }
}

/** What the sheet of our bases in a province is called: the one that was clicked, or all that stand there. */
export function basesTitle(pid: number, kind: InstallationKind | null): string {
  if (kind) return INSTALLATION_LABEL[kind];
  const kinds = [...new Set(useUnitStore.getState().installations.filter((i) => i.province === pid).map((i) => INSTALLATION_LABEL[i.kind]))];
  return kinds.length ? kinds.map((k, i) => (i ? k.toLowerCase() : k)).join(', ').replace(/, ([^,]*)$/, ' and $1') : 'Recruit';
}
