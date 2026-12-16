/** Where the drawn network actually runs, so whatever travels on it stays on it.
 *  Screen pixels throughout. A link is two halves, one per end: a town with two
 *  arms bends them into one curve, any other town runs them straight in. */

export type Pt = { x: number; y: number };

export const mid = (p: Pt, q: Pt): Pt => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
const quad = (a: Pt, c: Pt, b: Pt, t: number): Pt => ({
  x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x,
  y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y,
});

/** From town `a` out to the middle of its link with `b`. `others` are a's neighbours on this kind. */
function half(a: number, b: number, others: number[], node: (pid: number) => Pt | null): Pt[] | null {
  const here = node(a), there = node(b);
  if (!here || !there) return null;
  const out = mid(here, there);
  const other = others.length === 2 ? node(others[0] === b ? others[1] : others[0]) : null;
  if (!other) return [here, out];
  const back = mid(here, other);
  return [0.5, 0.625, 0.75, 0.875, 1].map((t) => quad(back, here, out, t));
}

export const adjacency = (links: { a: number; b: number }[]) => {
  const near = new Map<number, number[]>();
  for (const l of links) {
    for (const [p, q] of [[l.a, l.b], [l.b, l.a]]) {
      const list = near.get(p) ?? near.set(p, []).get(p)!;
      if (!list.includes(q)) list.push(q);
    }
  }
  return near;
};

/** The whole link from a to b, along the drawing. */
export function linkPath(a: number, b: number, near: Map<number, number[]>, node: (pid: number) => Pt | null, sharp = false): Pt[] | null {
  if (sharp) {
    const p = node(a), q = node(b);
    return p && q && [p, q];
  }
  const first = half(a, b, near.get(a) ?? [], node), second = half(b, a, near.get(b) ?? [], node);
  return first && second && [...first, ...second.reverse().slice(1)];
}

/** The point a fraction `t` along a polyline, and the screen direction there. */
export function along(path: Pt[], t: number): { x: number; y: number; dx: number; dy: number } {
  const lengths = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y));
  let left = Math.max(0, Math.min(1, t)) * lengths.reduce((s, l) => s + l, 0);
  let i = 0;
  while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
  const a = path[i], b = path[i + 1] ?? path[i], f = lengths[i] ? left / lengths[i] : 0;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, dx: b.x - a.x, dy: b.y - a.y };
}

/** Which of eight drawings faces a screen direction (undoes the isometric squash). */
export function turnOf(dx: number, dy: number): number {
  const x = dx / 1.732 + dy, y = dy - dx / 1.732;
  return ((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 8) + 8) % 8;
}
export const EIGHTH = Math.PI / 4;
