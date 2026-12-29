/**
 * Spies against what an army lives on (war spec 24.3): an air defence site, a weapons factory, the railway behind the front, the depots. The covert system runs the
 * operation and says whether it is caught (store/covertStore); this says what there is to break and what is broken. The same for every country.
 */
import { damNow, damName } from '@/store/dams';
import { damPlaces } from '@/sim/dams';
import { zoneProvince } from '@/config/zones';
import { SABOTAGE, type SabotageAim } from '@/config/covert';
import { INFRA_TARGETS, repairDays } from '@/config/air';
import { TURN_DAYS } from '@/config/stockpiles';
import type { Operation } from '@/sim/covert';
import { neighbours } from '@/sim/graph';
import { isKnockedOut } from '@/sim/damageChannel';
import { unit } from '@/sim/people';
import { capitalProvinceOf } from '@/sim/territory';
import { hitBuilding, pillageAt, useBuildingStore } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { hitShield, workingShields } from '@/store/shields';
import { plantsOf } from '@/store/plants';
import { spendBag, stockOf } from '@/store/stockpiles';
import { controllerOf, mapEnemies, publishInfra, useUnitStore } from '@/store/unitStore';
import { useNotificationStore } from '@/store/notificationStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { gameDate } from '@/lib/format';
import { turnWord } from '@/lib/turnText';

export interface Asset { aim: SabotageAim; what: string; pid?: number; id?: string }
const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'the country';
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

/** The one of that kind that would hurt `n` most, or null if it has none standing. */
export function assetOf(n: string, aim: SabotageAim): Asset | null {
  if (aim === 'shield') {
    const x = workingShields(n).sort((a, b) => b.km * b.effectiveness - a.km * a.effectiveness || (a.id < b.id ? -1 : 1))[0];
    return x ? { aim, what: `the air defence site in ${place(x.pid)}`, pid: x.pid, id: x.id } : null;
  }
  if (aim === 'plant') {
    const hurt = useBuildingStore.getState().hurt, x = plantsOf(n).filter((s) => !hurt[s.id]).sort((a, b) => b.cost - a.cost)[0];
    return x ? { aim, what: `the weapons factory in ${place(x.pid)}`, pid: x.pid, id: x.id } : null;
  }
  if (aim === 'depot') return stockOf(n, 'AMMO') + stockOf(n, 'OIL') > 0 ? { aim, what: 'their depots' } : null;
  if (aim === 'dam') {
    const p = damPlaces().filter((d) => damNow(d.id)?.phase === 'full' && controllerOf(zoneProvince(d.wall)) === n).sort((a, b) => b.gw - a.gw || a.id - b.id)[0];
    return p ? { aim, what: `the ${damName(p)}`, pid: zoneProvince(p.wall), id: damNow(p.id)!.site } : null;
  }
  // the railway behind the front, or into the capital in peace
  const foe = (o: string | null) => !!o && o !== n && mapEnemies(n, o), land = provincesOf(n).filter((p) => controllerOf(p) === n && !useWorldStore.getState().provinces.get(p)?.isSea && !isKnockedOut(p, 'RAIL'));
  const front = land.filter((p) => [...neighbours(p)].some((q) => foe(controllerOf(q)))).sort((a, b) => a - b)[0] as number | undefined;
  const cap = capitalProvinceOf(n), pid = front ?? (cap !== undefined && cap !== null && land.includes(cap) ? cap : land[0]);
  return pid === undefined ? null : { aim, what: `the railway in ${place(pid)}`, pid };
}
export const aimsIn = (n: string): Asset[] => (Object.keys(SABOTAGE.aims) as SabotageAim[]).flatMap((a) => assetOf(n, a) ?? []);

function wreck(n: string, a: Asset, h: number): string {
  const loss = SABOTAGE.aims[a.aim].loss;
  if (a.aim === 'shield') return hitShield(a.id!, loss, h) ? 'It is destroyed.' : 'It covers far less until it mends.';
  if (a.aim === 'plant') { pillageAt(a.pid!, 'sabotage', h, a.id); return 'It makes nothing until it is repaired.'; }
  if (a.aim === 'dam') { const did = hitBuilding(a.id!, 'sabotage', h, loss); return did === 'destroyed' ? 'The wall is gone and the valley below it is under water.' : 'It makes no Power until it is repaired. The wall holds.'; }
  if (a.aim === 'depot') { spendBag(n, { AMMO: stockOf(n, 'AMMO') * loss, OIL: stockOf(n, 'OIL') * loss }, 'Saboteurs'); return `${Math.round(loss * 100)}% of the shells and oil in store is gone.`; }
  const infra = { ...useUnitStore.getState().infra, [`${a.pid}:RAIL`]: { health: 0, until: h + repairDays('RAIL') * 24 } };
  useUnitStore.setState({ infra }); publishInfra(infra);
  return `Expect ${INFRA_TARGETS.RAIL.effect.replace(/^supply/, 'that supply')}, for ${turnWord(repairDays('RAIL'))}.`;
}

/** Once a turn: the operations that ran their course unseen in the last turn. One that was caught is the covert system's. */
export function sabotageTurn(ops: readonly Operation[], h: number): void {
  const us = playerActor();
  for (const op of ops) {
    if (op.kind !== 'SABOTAGE' || op.exposedAt !== undefined || op.until > h || op.until <= h - TURN_DAYS * 24) continue;
    const all = aimsIn(op.target), a = op.aim ? assetOf(op.target, op.aim) : all[Math.floor(unit('sabotage-aim', op.id) * all.length)] ?? null;
    const won = !!a && unit('sabotage', op.id) < SABOTAGE.chance * op.reach;
    const says = won ? wreck(op.target, a!, h) : '';
    if (op.actor === us) tell(won ? 'HIGH' : 'LOW', won ? `Our people have hit ${a!.what.replace('their', nm(op.target) + '’s')}` : `Our people come back from ${nm(op.target)} with nothing done`, won ? `${says} Nobody knows it was us.` : 'The place was too well guarded.', h);
    else if (op.target === us && won) tell('HIGH', `Sabotage: ${a!.what.replace('their', 'our')}`, `${says} We do not know who did it. Better security at home makes this harder.`, h);
  }
}
const tell = (severity: 'HIGH' | 'LOW', headline: string, detail: string, h: number) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'INTELLIGENCE', severity, headline, detail });
