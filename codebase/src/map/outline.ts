/** The outline of one province, from the fill mesh: the triangle edges used
 *  only once, stitched into loops. Equal-Earth units, cached per province. */
import type { FlatMapData } from '@/map/data/mapLoader';

export type Loop = [number, number][];

export function outliner(data: FlatMapData) {
  let byId: Map<number, { verts: Float32Array; tris: number[] }> | null = null;
  const cache = new Map<number, Loop[]>();
  const index = () => {
    const m = new Map<number, { verts: Float32Array; tris: number[] }>();
    for (const [verts, ids, idx] of [[data.fill, data.fillId, data.fillIdx], [data.seaFill, data.seaId, data.seaIdx]] as const) {
      for (let i = 0; i < idx.length; i += 3) {
        const pid = Math.round(ids[idx[i]]);
        let e = m.get(pid);
        if (!e) m.set(pid, (e = { verts, tris: [] }));
        e.tris.push(idx[i], idx[i + 1], idx[i + 2]);
      }
    }
    return m;
  };
  return (pid: number): Loop[] => {
    const hit = cache.get(pid);
    if (hit) return hit;
    const e = (byId ??= index()).get(pid);
    const loops: Loop[] = [];
    if (e) {
      const key = (v: number) => `${e.verts[v * 2].toFixed(5)},${e.verts[v * 2 + 1].toFixed(5)}`;
      const at = new Map<string, [number, number]>();
      const edges = new Map<string, [string, string]>();
      for (let i = 0; i < e.tris.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          const a = e.tris[i + k], b = e.tris[i + ((k + 1) % 3)];
          const ka = key(a), kb = key(b);
          if (ka === kb) continue;
          at.set(ka, [e.verts[a * 2], e.verts[a * 2 + 1]]);
          at.set(kb, [e.verts[b * 2], e.verts[b * 2 + 1]]);
          const id = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
          if (!edges.delete(id)) edges.set(id, [ka, kb]);
        }
      }
      const next = new Map<string, string[]>();
      for (const [a, b] of edges.values()) {
        (next.get(a) ?? next.set(a, []).get(a)!).push(b);
        (next.get(b) ?? next.set(b, []).get(b)!).push(a);
      }
      const used = new Set<string>();
      const edge = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
      for (const [a0, b0] of edges.values()) {
        if (used.has(edge(a0, b0))) continue;
        const loop: Loop = [at.get(a0)!];
        let cur = b0;
        used.add(edge(a0, b0));
        while (cur !== a0) {
          loop.push(at.get(cur)!);
          const n = next.get(cur)!.find((x) => !used.has(edge(cur, x)));
          if (!n) break;
          used.add(edge(cur, n));
          cur = n;
        }
        if (loop.length > 2) loops.push(loop);
      }
    }
    cache.set(pid, loops);
    return loops;
  };
}
