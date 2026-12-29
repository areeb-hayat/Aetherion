/** Raw resources on the ground: each one a province holds lies on particular zones, and its works (oil field, wheat farm...)
 *  can stand only there. Deterministic from the province, so nothing is saved. */
import { hotTurns } from '@/sim/nuclearChannel';
import { useSimStore } from '@/store/simStore';
import { sortedDeposits, resourceById } from '@/config/resources';
import { BUILDINGS, BUILDING_BY_NAME } from '@/config/buildings';
import { LAKES } from '@/config/zones';
import { isFlooded, damOfBasin, mudUntil, watersRev } from '@/sim/dams';
import { findsIn, type Find } from '@/sim/findsChannel';
import { isLake, zonesOf, type Zone } from '@/sim/zones';
import { wonderOn } from '@/config/landmarks';
import { zoneWhyNot } from '@/sim/zoneRules';
import { useWorldStore } from '@/store/worldStore';

export interface Deposit { zone: number; res: string }

/** The works for each resource. */
const WORKS_FOR: Record<string, string> = {};
for (const b of BUILDINGS) if (b.group === 'Resources') for (const r of b.needs ?? []) WORKS_FOR[r] = b.name;
export const worksFor = (res: string): string | undefined => WORKS_FOR[res];

const cache = new WeakMap<object, Deposit[]>();
const scatter = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

/** What the world began with there, and what was found since (sim/findsChannel). */
export function depositsOf(pid: number): Deposit[] {
  const f = findsIn(pid), base = laidDown(pid); if (!f) return base;
  if (withFind.rev !== watersRev()) withFind = { rev: watersRev(), by: new WeakMap() };
  const had = withFind.by.get(f); if (had) return had;
  // under the water behind a dam only oil and gas can still be reached; for the rest there are fish
  const dry = base.filter((d) => !isFlooded(d.zone) || d.res === 'oil' || d.res === 'gas'), all = [...dry, ...f.filter((x) => !dry.some((d) => d.zone === x.zone)).map((x) => ({ zone: x.zone, res: x.res }))]; withFind.by.set(f, all); return all;
}
let withFind = { rev: 0, by: new WeakMap<readonly Find[], Deposit[]>() };
function laidDown(pid: number): Deposit[] {
  const p = useWorldStore.getState().provinces.get(pid);
  if (!p || p.isSea || !p.data.resources) return [];
  const hit = cache.get(p.data.resources);
  if (hit) return hit;
  const zones = zonesOf(pid).filter((z) => !z.g.includes('urban') && !wonderOn(z.id) && !damOfBasin(z.id)?.real); // nobody digs up a natural wonder
  if (!zones.length) return [];
  const out: Deposit[] = [];
  const taken = new Set<number>();
  for (const { def, size } of sortedDeposits(p)) {
    const works = WORKS_FOR[def.id];
    // the ground that suits it first; a deposit where no ground suits is still there, and worked where it lies
    const wet = !!works && LAKES.builds.includes(works);
    const suits = (z: Zone) => (works && !zoneWhyNot(works, z) ? 0 : 1);
    const free = zones.filter((z) => !taken.has(z.id) && (wet || !isLake(z))).sort((a, b) => suits(a) - suits(b) || scatter(`${def.id}${a.id}`) - scatter(`${def.id}${b.id}`));
    const fitting = free.filter((z) => suits(z) === 0);
    for (const z of (fitting.length ? fitting : free).slice(0, Math.min(free.length - (free.length > 2 ? 1 : 0), Math.ceil(size * 0.75)))) { out.push({ zone: z.id, res: def.id }); taken.add(z.id); }
  }
  cache.set(p.data.resources, out);
  return out;
}

export const depositOn = (pid: number, zone: number): Deposit | undefined => depositsOf(pid).find((d) => d.zone === zone);

/** Why nothing new can be put up on this zone today: it is still too hot, or the ground does not suit it. */
export function placeWhyNot(kind: string, pid: number, z: Zone): string | null {
  const hot = hotTurns(pid, z.id, useSimStore.getState().gameHours);
  if (hot > 0) return `A nuclear weapon fell here: nobody can build for ${hot} more turn${hot === 1 ? '' : 's'}`;
  return soilWhyNot(kind, pid, z);
}
/** Why `kind` cannot stand on this zone, now or ever: resource works only on their own deposit, everything else by the ground. */
export function soilWhyNot(kind: string, pid: number, z: Zone): string | null {
  const def = BUILDING_BY_NAME.get(kind), mud = mudUntil(z.id) - useSimStore.getState().gameHours;
  if (mud > 0) return `Mud of the old lake: nobody can build here for ${Math.ceil(mud / 168)} more turns`;
  if (def?.group !== 'Resources' || wonderOn(z.id)) return zoneWhyNot(kind, z);
  const d = depositOn(pid, z.id);
  if (d && def.needs?.includes(d.res)) return null;
  const mine = depositsOf(pid).filter((x) => def.needs?.includes(x.res));
  return `Only on the ${resourceById.get(mine[0]?.res ?? def.needs![0])?.name.toLowerCase() ?? 'deposit'} zone`;
}
