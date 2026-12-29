/**
 * EVERYTHING OF OURS THAT IS DAMAGED (SPEC_CLEAR_PLAY 7): buildings, bases and raw ground in one list, each with the one button that puts it right. The zone's card, the province's, the
 * base's own, the map's mark and the list beside the works all read this, so that a price or a reason is the same wherever it is seen.
 */
import { DAMAGE, shownKind } from '@/config/buildings';
import { INSTALLATION_LABEL, WORKS_AS, type InstallationKind } from '@/config/installations';
import { resourceById } from '@/config/resources';
import type { StockId } from '@/config/stockpiles';
import { zoneProvince } from '@/config/zones';
import { baseState, repairBase } from '@/store/baseHealth';
import { baseZones } from '@/store/baseZones';
import { developmentsAt, repair, repairWhyNot, stateWord, useBuildingStore } from '@/store/buildings';
import { depositOn } from '@/store/deposits';
import { playerActor } from '@/store/diplomacyStore';
import { groundBack, groundHurt, repairGround } from '@/store/groundHurt';
import { useSimStore } from '@/store/simStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { cannotStart, priceEach, type Price } from '@/store/works';
import { useWorldStore } from '@/store/worldStore';

type Bag = Partial<Record<StockId, number>>;
export interface Broken {
  /** The building's id, `base:<province>:<kind>` or `ground:<zone>`. */
  key: string; pid: number; zone: number | null; name: string; place: string;
  /** "damaged", "badly damaged", "destroyed", "struck flat, gives again in 9 turns". */
  state: string;
  /** Being put right: how far, and the turns left. Else null. */
  mending: { part: number; turns: number } | null;
  /** The name the till knows the repair by. */
  job: string;
  /** What is left of it, 0 to 1. */
  health: number;
  /** What it takes, and why it cannot be begun now (null: it can). */
  price: Price; reason: string | null;
  /** Built again rather than repaired. */
  anew: boolean;
  /** The worst first: a base that is out, then what is lost, then what is dear. */
  rank: number;
}
const DAY = 24, now = () => useSimStore.getState().gameHours, placeOf = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const ours = (pid: number) => useWorldStore.getState().provinces.get(pid)?.nationId === playerActor() || controllerOf(pid) === playerActor();
const held = (pid: number): string | null => (controllerOf(pid) === playerActor() ? null : 'The enemy holds it');

/** What is damaged in one province of ours. */
export function brokenIn(pid: number): Broken[] {
  const me = playerActor(), out: Broken[] = [], place = placeOf(pid); if (!me || !ours(pid)) return out;
  for (const d of developmentsAt(pid)) {
    if (d.state !== 'pillaged' && d.state !== 'repairing') continue;
    const price = priceEach(d.repairCost ?? 0, d.repairBag ?? {}, d.repairDays ?? 7);
    out.push({ key: d.id, health: d.gone ? 0 : d.health ?? 1, pid, zone: d.zone, name: d.level ? `${shownKind(d.kind)}, level ${d.level}` : shownKind(d.kind), place, state: stateWord(d), job: `fix:${d.id}`, price, anew: !!d.gone,
      mending: d.state === 'repairing' ? { part: d.progress, turns: Math.max(1, Math.ceil((d.daysLeft ?? 7) / 7)) } : null, reason: d.state === 'repairing' ? null : held(pid) ?? repairWhyNot(d.id), rank: (d.gone ? 2 : 2 - (d.health ?? 0)) * 1e12 + (d.repairCost ?? 0) });
  }
  const infra = useUnitStore.getState().infra, bases = useUnitStore.getState().installations.filter((i) => i.province === pid && i.nation === me && !i.lease);
  for (const b of bases) {
    if (!infra[`${pid}:${WORKS_AS[b.kind]}`]) continue;
    const s = baseState(pid, b.kind); if (s.health >= 1) continue;
    const e = infra[`${pid}:${WORKS_AS[b.kind]}`] as { mend?: number }, price = priceEach(s.cost, s.bag, s.days);
    out.push({ key: `base:${pid}:${b.kind}`, health: s.health, pid, zone: baseZones(pid).find((z) => z.kind === b.kind)?.zone ?? null, name: INSTALLATION_LABEL[b.kind], place, state: s.out ? 'out of work' : `damaged, ${Math.round(s.health * 100)}% sound`, job: `mend:${pid}:${WORKS_AS[b.kind]}`, price, anew: false,
      mending: s.turns === null ? null : { part: Math.max(0, Math.min(1, 1 - ((e.mend ?? now()) - now()) / DAY / Math.max(1, s.days))), turns: s.turns }, reason: s.turns !== null ? null : held(pid) ?? cannotStart(me, s.cost, s.bag, s.days), rank: (s.out ? 4 : 1) * 1e12 + s.cost });
  }
  for (const k of Object.keys(useBuildingStore.getState().ground ?? {})) {
    const zone = Number(k); if (zoneProvince(zone) !== pid) continue;
    const g = groundHurt(zone); if (!g) continue;
    const turns = groundBack(g), days = Math.min(g.until - now(), DAMAGE.groundFast * 7 * DAY) / DAY;
    out.push({ key: `ground:${zone}`, health: 0, pid, zone, name: `${resourceById.get(depositOn(pid, zone)?.res ?? '')?.name ?? 'Raw'} ground`, place, state: `struck flat, gives again in ${turns} turn${turns === 1 ? '' : 's'}`, job: `ground:${zone}`, price: priceEach(DAMAGE.groundPrice, {}, days), anew: false,
      mending: g.mending ? { part: Math.max(0, Math.min(1, 1 - turns / DAMAGE.groundFast)), turns } : null, reason: g.mending ? null : held(pid) ?? (turns <= DAMAGE.groundFast ? 'It is back as soon without our money' : cannotStart(me, DAMAGE.groundPrice, {}, days)), rank: 0.5e12 });
  }
  return out.sort((a, b) => Number(!!a.mending) - Number(!!b.mending) || b.rank - a.rank);
}
/** The provinces of ours where something is damaged, cheaply: asked every time the map is drawn. */
export function brokenPlaces(): number[] {
  const { hurt, ground } = useBuildingStore.getState(), out = new Set<number>();
  for (const id of Object.keys(hurt)) out.add(Number(id.split(':')[0]));
  for (const [k, v] of Object.entries(useUnitStore.getState().infra)) if ((v as { base?: true }).base) out.add(Number(k.split(':')[0]));
  for (const z of Object.keys(ground ?? {})) out.add(zoneProvince(Number(z)));
  return [...out].filter(ours);
}
/** All of it, the worst first; what is being put right already comes last. */
export const brokenAll = (): Broken[] => brokenPlaces().flatMap(brokenIn).sort((a, b) => Number(!!a.mending) - Number(!!b.mending) || b.rank - a.rank);
export const brokenAt = (pid: number, key: string): Broken | undefined => brokenIn(pid).find((b) => b.key === key);
/** Put it right. */
export function mendOne(key: string): { ok: boolean; reason?: string } {
  if (key.startsWith('base:')) { const [, pid, kind] = key.split(':'); return repairBase(Number(pid), kind as InstallationKind); }
  if (key.startsWith('ground:')) return repairGround(Number(key.slice(7)));
  return repair(key);
}
/** Several at one word: those that can be begun, the worst first, for as long as the money lasts. */
export function mendMany(keys: readonly string[]): { ok: boolean; done: number; reason?: string } {
  let done = 0, reason: string | undefined;
  for (const k of keys) { const r = mendOne(k); if (r.ok) done++; else reason ??= r.reason; }
  return { ok: done > 0, done, reason: done < keys.length ? `${keys.length - done} could not be begun. ${reason ?? ''}`.trim() : undefined };
}
/** What several take together: a turn, in all, and the longest of them. */
export function mendSum(list: readonly Broken[]): Price {
  const bag: Bag = {}, whole: Bag = {}; let money = 0, cost = 0, turns = 1;
  for (const b of list) { money += b.price.money; cost += b.price.cost; turns = Math.max(turns, b.price.turns); for (const [k, v] of Object.entries(b.price.bag)) bag[k as StockId] = (bag[k as StockId] ?? 0) + v!; for (const [k, v] of Object.entries(b.price.whole)) whole[k as StockId] = (whole[k as StockId] ?? 0) + v!; }
  return { money, cost, turns, bag, whole };
}
