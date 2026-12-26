/** Where the great cities go that their own ground cannot hold. Paris, Manila, Kolkata and Singapore stand on a few square kilometres: a city of ten million drawn
 *  inside that is a hut. Such a city is laid round its middle over whatever zones lie there; where something else is built, it leaves that ground free. */
import { CITY_TIERS } from '@/features/units3d/cities';
import { allZones, cityPeople, isLake, ringsOfZone, zonesOf, type Zone } from '@/sim/zones';
import { wonderOn } from '@/config/landmarks';
import { neighbours } from '@/sim/graph';
import { yearsElapsed } from '@/sim/growth';
import { useSimStore } from '@/store/simStore';
import { peopleTimes } from '@/store/townLife';
import { useWorldStore } from '@/store/worldStore';
import { between, SPREAD } from '../cities';
import { RADIUS } from './earth';

/** Which of the game's ten sizes a town of so many people has, in quarters: it grows a little at a time. */
export function sizeFrom(n: number): number {
  const i = Math.max(0, CITY_TIERS.findIndex((t) => n <= t.upTo)), from = i ? CITY_TIERS[i - 1].upTo : CITY_TIERS[0].upTo / 3, to = Number.isFinite(CITY_TIERS[i].upTo) ? CITY_TIERS[i].upTo : from * 2.5;
  return Math.min(9, Math.max(0, Math.round(4 * (i - 0.5 + Math.min(1, Math.max(0, Math.log(Math.max(1, n) / from) / Math.log(to / from))))) / 4));
}

/** Square kilometres in a square unit of ground; the smallest size worth spreading (a village stays where it is); how far apart the points lie that are asked whose ground
 *  they are; how much farther out a city by the sea or a border may look for room; and the room (units) a zone must have for a landmark. */
const KM2 = (6371 / RADIUS) ** 2, FROM = 3, GRID = 1.3, FARTHER = 1.4, ROOMY = 2.6;
const groundOf = (size: number) => Math.PI * between(SPREAD, size) ** 2, roomIn = (z: Zone) => z.a / KM2;
const holds = (r: Float32Array, x: number, y: number) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };

/** The part of a great city that stands on one zone. */
export interface Part { /** The middle of the whole city on the flat map, and how far it goes from there. */ at: readonly [number, number]; wide: number; /** The size of the whole city, and the province it belongs to: it is as rich everywhere. */ size: number; pid: number; /** The landmark stands here. */ mark: boolean; /** The city covers all of this zone. */ full: boolean }
let kept: { world: unknown; rev: number; year: number; by: Map<number, Part> } | null = null;
/** Every zone that holds a part of a city too great for its own ground, worked out once a year of the campaign. */
export function greatCities(): Map<number, Part> {
  const w = useWorldStore.getState(), year = Math.floor(yearsElapsed(useSimStore.getState().gameHours)); if (kept && kept.world === w.provinces && kept.rev === w.sovereigntyRev && kept.year === year) return kept.by;
  const by = new Map<number, Part>(); kept = { world: w.provinces, rev: w.sovereigntyRev, year, by };
  for (const z of allZones()) {
    const people = cityPeople(z); if (!people || isLake(z)) continue; const p = w.provinces.get(z.p); if (!p || sizeFrom(people * 1.5) < FROM) continue;
    const size = sizeFrom(people * Math.min(1, (p.data.population ?? 0) / Math.max(1, zonesOf(z.p).reduce((n, q) => n + cityPeople(q), 0))) * peopleTimes(z.p)), need = groundOf(size); if (size < FROM || roomIn(z) >= need) continue;
    // the smallest zones have no neighbours written down, so what lies round a city is found by how far off it is
    const most = between(SPREAD, size) * FARTHER, round = new Set([z.p]); for (let k = 0; k < 2; k++) for (const q of [...round]) for (const n of neighbours(q)) if (w.provinces.get(n)?.nationId === p.nationId) round.add(n);
    const near = [...round].flatMap((q) => zonesOf(q)).filter((b) => !isLake(b) && !wonderOn(b.id) && Math.hypot(b.c[0] - z.c[0], b.c[1] - z.c[1]) * RADIUS < most + 2.5 * Math.sqrt(roomIn(b) / Math.PI)).map((b) => { const r = ringsOfZone(b)[0]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); } return { b, r, x0, x1, y0, y1, n: 0 }; });
    // points from the middle outward, until the city has the ground it needs
    const dots: [number, number, number][] = [], m = Math.ceil(most / GRID); for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) { const d = Math.hypot(i, j) * GRID; if (d <= most) dots.push([z.c[0] + (i * GRID) / RADIUS, z.c[1] + (j * GRID) / RADIUS, d]); } dots.sort((q, o) => q[2] - o[2]);
    let left = need, wide = 0, mark = 0; for (const [x, y, d] of dots) { const o = near.find((q) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1 && holds(q.r, x, y)); if (!o) continue; o.n++; wide = d; if (!mark && o.b.r * RADIUS > ROOMY) mark = o.b.id; left -= GRID * GRID; if (left <= 0) break; }
    for (const { b, n } of near) { const had = by.get(b.id); if ((!n && b !== z) || (had && had.size >= size)) continue; by.set(b.id, { at: z.c, wide, size, pid: z.p, mark: b.id === mark, full: n * GRID * GRID > roomIn(b) * 0.85 }); }
  }
  return by;
}
/** How far inside a zone a place on the flat map lies (below 0: outside it). */
export function insideZone(z: Zone, x: number, y: number): number {
  const rings = ringsOfZone(z); let d = 1e9, inside = false; rings.forEach((r, k) => { if (holds(r, x, y)) inside = k === 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ax = r[j], ay = r[j + 1], bx = r[i] - ax, by = r[i + 1] - ay, l = bx * bx + by * by, t = l ? Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by) / l)) : 0; d = Math.min(d, Math.hypot(ax + bx * t - x, ay + by * t - y)); } }); return inside ? d : -d;
}
