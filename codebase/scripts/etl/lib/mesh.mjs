/** The province fill as a mesh, and the edges that bound each province. */
import fs from 'node:fs';
import path from 'node:path';
import { PATHS } from '../config.mjs';

export function loadMesh() {
  const read = (n, T) => { const b = fs.readFileSync(path.join(PATHS.mapOut, n)); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const idx = read('fill_idx.bin', Uint32Array);
  const tris = [];
  for (let t = 0; t < idx.length; t += 3) tris.push([idx[t], idx[t + 1], idx[t + 2]]);
  return { xy: Array.from(read('fill.bin', Float32Array)), ids: Array.from(read('fill_id.bin', Float32Array)), tris };
}

/** Edges used once within their province: `key` is the same for both neighbours. */
export function boundary(xy, ids, tris) {
  const open = new Map();
  tris.forEach((tri, t) => {
    const p = ids[tri[0]];
    for (let i = 0; i < 3; i++) {
      const a = tri[i], b = tri[(i + 1) % 3];
      const ka = `${xy[2 * a]},${xy[2 * a + 1]}`, kb = `${xy[2 * b]},${xy[2 * b + 1]}`;
      const key = ka < kb ? `${ka};${kb}` : `${kb};${ka}`;
      const k = `${p}|${key}`;
      if (!open.delete(k)) open.set(k, { a, b, p, t, key });
    }
  });
  return [...open.values()];
}

export function grid(cell) {
  const cells = new Map();
  const at = (i, j) => (i + 40000) * 100000 + j + 40000;
  return {
    add(x, y, v) { const k = at(Math.floor(x / cell), Math.floor(y / cell)); (cells.get(k) ?? cells.set(k, []).get(k)).push(v); },
    *near(x, y) { const i = Math.floor(x / cell), j = Math.floor(y / cell); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) yield* cells.get(at(i + a, j + b)) ?? []; },
    *along(ax, ay, bx, by) {
      const seen = new Set();
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / cell) + 1;
      for (let s = 0; s <= n; s++) for (const v of this.near(ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n)) if (!seen.has(v)) { seen.add(v); yield v; }
    },
  };
}

/** Is (x,y) within `tol` of the inside of segment a-b (not at its ends)? */
export function onSegment(x, y, ax, ay, bx, by, tol) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  if (!L2) return false;
  const t = ((x - ax) * dx + (y - ay) * dy) / L2;
  if (t <= 0 || t >= 1) return false;
  return Math.hypot(x - ax - t * dx, y - ay - t * dy) < tol;
}
