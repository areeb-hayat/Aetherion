/** Where a road, rail or canal runs: along the zone chain of the two provinces
 *  (sim linkZones), through the middle of each step so it keeps off the zone
 *  centres, where developments stand. Map units. */
import { linkZones, zoneById, zonesOf, zoneProvince, type Zone } from '@/sim/zones';

type XY = [number, number];
const mid = (a: Zone, b: Zone): XY => [(a.c[0] + b.c[0]) / 2, (a.c[1] + b.c[1]) / 2];
const paths = new Map<string, XY[] | null>();

/** The one point of a province where all its links meet: a border of its biggest zone. */
function hub(pid: number): XY | null {
  const zs = zonesOf(pid);
  if (!zs.length) return null;
  const main = zs.reduce((m, z) => (z.a > m.a ? z : m), zs[0]);
  const next = main.nb.filter((n) => zoneProvince(n) === pid).sort((a, b) => a - b)[0];
  return next === undefined ? main.c : mid(main, zoneById(next)!);
}

/** From `a` to `b`, or null when the zones are not loaded or never touch. */
export function zonePath(a: number, b: number): XY[] | null {
  const key = `${a}|${b}`;
  let out = paths.get(key);
  if (out === undefined) {
    const chain = linkZones(a, b).map((id) => zoneById(id)!);
    const from = hub(a), to = hub(b);
    out = chain.length > 1 && from && to ? [from, ...chain.slice(1).map((z, i) => mid(chain[i], z)), to] : null;
    // zones may still be loading: only remember a real answer
    if (out) paths.set(key, out);
  }
  return out;
}
