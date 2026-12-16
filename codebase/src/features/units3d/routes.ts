/** Where the drawn network actually runs, so whatever travels on it stays on it.
 *  Screen pixels throughout. Links are straight runs that turn hard at a town. */

export type Pt = { x: number; y: number };

export const mid = (p: Pt, q: Pt): Pt => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });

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
export function linkPath(a: number, b: number, node: (pid: number) => Pt | null): Pt[] | null {
  const p = node(a), q = node(b);
  return p && q && [p, q];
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
