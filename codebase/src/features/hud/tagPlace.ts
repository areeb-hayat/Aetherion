/** Where the figures of a subject stand on the map (spec 10): none on another, none on a city's name while there is room. In a crowded small country the lit place and the
 *  best few are shown all the same, over a town's name if it must be: a figure nobody sees helps nobody (Rwanda, 2026-12-27: all five were gone, the lit one of the first steps too). */
export type Box = [number, number, number, number];
export interface Spot { pid: number; x: number; y: number; /** Half its width. */ w: number }

/** How far above or below its middle a figure may stand, nearest first. */
const STEPS = [0, 26, -26, 50, -50];
/** So many stand on the map whatever the names say. */
export const ALWAYS = 3;

const hits = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const boxAt = (s: Spot, dy: number): Box => [s.x - s.w, s.y + dy - 14, s.x + s.w, s.y + dy + 14];

/** The places that show their figure, and how far above or below their middle. The lit place comes first, then the order given. */
export function placeTags(spots: readonly Spot[], names: readonly Box[], lit?: number): Map<number, number> {
  const out = new Map<number, number>(), tags: Box[] = [], order = [...spots].sort((a, b) => Number(b.pid === lit) - Number(a.pid === lit));
  const put = (s: Spot, clear: (b: Box) => boolean) => { const dy = STEPS.find((d) => clear(boxAt(s, d))); if (dy === undefined) return false; tags.push(boxAt(s, dy)); out.set(s.pid, dy); return true; };
  const free = (b: Box) => !tags.some((t) => hits(b, t));
  for (const s of order) put(s, (b) => free(b) && !names.some((n) => hits(b, n)));
  for (const s of order) if (!out.has(s.pid) && (s.pid === lit || out.size < ALWAYS) && !put(s, free) && s.pid === lit) out.set(s.pid, 0);
  return out;
}
