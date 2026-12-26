/** The health of a base: strikes take it off, and under `BASE.outAt` nothing works there (no aircraft fly, no ship is served, nobody is trained) until it has been repaired. It does not mend by
 *  itself: its owner pays for the repair. Kept in the unit store's `infra`, flagged `base`. */
import { BASE, INSTALLATION_LABEL, WORKS_AS, type InstallationKind } from '@/config/installations';
import { aiPay } from '@/store/aiTreasury';
import { playerActor } from '@/store/diplomacyStore';
import { publishInfra, useUnitStore, controllerOf } from '@/store/unitStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';

const keyOf = (pid: number, kind: InstallationKind) => `${pid}:${WORKS_AS[kind]}`;
const DAY = 24, now = () => useSimStore.getState().gameHours;
type Entry = { health: number; until?: number; base?: true; mend?: number };
const put = (k: string, v: Entry | null) => { const infra = { ...useUnitStore.getState().infra }; if (v) infra[k] = v; else delete infra[k]; useUnitStore.setState((s) => ({ infra, rev: s.rev + 1 })); publishInfra(infra); };

export interface BaseState { health: number; out: boolean; /** Turns until the repair is done. */ turns: number | null; cost: number; days: number }
/** What a base is worth today, and what putting it right costs. */
export function baseState(pid: number, kind: InstallationKind): BaseState {
  const e = useUnitStore.getState().infra[keyOf(pid, kind)] as Entry | undefined, health = e?.health ?? 1, hurt = 1 - health;
  const whole = useUnitStore.getState().baseCost(pid, kind);
  return { health, out: e !== undefined && (e.until !== undefined || health <= BASE.outAt), turns: e?.mend === undefined ? (e?.until === undefined ? null : Math.max(1, Math.ceil((e.until - now()) / (7 * DAY)))) : Math.max(1, Math.ceil((e.mend - now()) / (7 * DAY))),
    cost: Math.round(whole * BASE.repairShare * hurt), days: Math.max(7, Math.ceil((BASE.repairDays[kind] * hurt) / 7) * 7) };
}
/** A strike takes `loss` of its whole health off it. A repair under way has to start again. Says whether this put it out of work. */
export function hitBase(pid: number, kind: InstallationKind, loss: number): { health: number; out: boolean } {
  const was = baseState(pid, kind), health = Math.max(0, was.health - loss);
  put(keyOf(pid, kind), { health, base: true });
  return { health, out: !was.out && health <= BASE.outAt };
}
export function repairBase(pid: number, kind: InstallationKind, nation = playerActor() ?? ''): { ok: boolean; reason?: string } {
  const s = baseState(pid, kind);
  if (s.health >= 1) return { ok: false, reason: 'Nothing to repair' };
  if (s.turns !== null) return { ok: false, reason: 'Already being repaired' };
  if (controllerOf(pid) !== nation) return { ok: false, reason: 'We do not hold it' };
  if (nation === playerActor()) {
    if (useSimStore.getState().treasury < s.cost) return { ok: false, reason: `It costs ${money(s.cost)}, more than we have` };
    spendTreasury(s.cost, 'build');
  } else if (!aiPay(nation, s.cost)) return { ok: false, reason: 'No money' };
  put(keyOf(pid, kind), { health: s.health, base: true, mend: now() + s.days * DAY });
  return { ok: true };
}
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
