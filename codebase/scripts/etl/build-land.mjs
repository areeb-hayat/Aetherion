/**
 * BUILD-LAND — provinces drawn by nature (SPEC_DOMINATION 3.1).
 *
 * Inside the real outline of each country (coasts and national borders stay as they are) the land is grown from the
 * provinces' own towns outwards. A step over a river, up or down a slope costs more, so borders come to lie there. Edges are then
 * cut into few straight pieces, shared by both neighbours. Number, ids, names and people of the provinces stay.
 *
 * Works on one landmass of one country at a time, on a grid of its own (Lambert equal-area round its middle, so that "compact" is
 * meant on the globe and not on the flat map), several at once in worker threads.
 *
 * Reads the districts' geometry of etl:build + etl:coast from .cache/land0 (made on the first run); writes fill*.bin, borders*.bin,
 * the provinces' middles and sizes in world.json, and which province each city lies in. Then: etl:adj, etl:ter, etl:zones, ...
 * Usage: node --max-old-space-size=6144 scripts/etl/build-land.mjs [NAT,NAT]   (all: about 10 minutes)
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import jpeg from 'jpeg-js';
import mapshaper from 'mapshaper';
import { PATHS } from './config.mjs';
import { equalEarth, invEqualEarth } from './lib/projection.mjs';
import { log } from './lib/util.mjs';

const SRC = path.join(PATHS.cache, 'land0'), M = 6371000, KM = 6371, DEG = Math.PI / 180;
const EW = 8192, EH = 4096, MAX_CELLS = 14e6;

/* == one landmass (worker) =================================================================================== */
function laea(lng0, lat0) {
  const s0 = Math.sin(lat0 * DEG), c0 = Math.cos(lat0 * DEG);
  return {
    to(lng, lat) { const l = (lng - lng0) * DEG, p = lat * DEG, sp = Math.sin(p), cp = Math.cos(p), cl = Math.cos(l), k = Math.sqrt(2 / Math.max(1e-9, 1 + s0 * sp + c0 * cp * cl)); return [k * cp * Math.sin(l), k * (c0 * sp - s0 * cp * cl)]; },
    from(x, y) { const r = Math.hypot(x, y); if (r < 1e-12) return [lng0, lat0]; const c = 2 * Math.asin(Math.min(1, r / 2)), sc = Math.sin(c), cc = Math.cos(c); return [lng0 + Math.atan2(x * sc, r * c0 * cc - y * s0 * sc) / DEG, Math.asin(Math.max(-1, Math.min(1, cc * s0 + (y * sc * c0) / r))) / DEG]; },
  };
}
class Heap { constructor(n) { this.h = new Float32Array(n); this.v = new Int32Array(n); this.n = 0; }
  push(k, x) { if (this.n === this.h.length) { const a = new Float32Array(this.n * 2); a.set(this.h); this.h = a; const b = new Int32Array(this.n * 2); b.set(this.v); this.v = b; } const h = this.h, v = this.v; let i = this.n++; while (i) { const p = (i - 1) >> 1; if (h[p] <= k) break; h[i] = h[p]; v[i] = v[p]; i = p; } h[i] = k; v[i] = x; }
  pop() { const h = this.h, v = this.v, x = v[0], n = --this.n, lk = h[n], lx = v[n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && h[c + 1] < h[c]) c++; if (h[c] >= lk) break; h[i] = h[c]; v[i] = v[c]; i = c; } h[i] = lk; v[i] = lx; return x; } }

/** job: { provs: [{ id, area (unit sphere), town: [lng,lat]|null, mid: [lng,lat], tris: Float32Array (lng,lat x3) }], rivers } */
function growLand(job, elev) {
  const { provs } = job, K = provs.length;
  // the middle of the landmass on the globe
  let vx = 0, vy = 0, vz = 0; for (const p of provs) { const [l, a] = p.mid; vx += Math.cos(a * DEG) * Math.cos(l * DEG) * p.area; vy += Math.cos(a * DEG) * Math.sin(l * DEG) * p.area; vz += Math.sin(a * DEG) * p.area; }
  const P = laea(Math.atan2(vy, vx) / DEG, Math.atan2(vz, Math.hypot(vx, vy)) / DEG);
  const tri = provs.map((p) => { const o = new Float32Array(p.tris.length); for (let i = 0; i < o.length; i += 2) { const q = P.to(p.tris[i], p.tris[i + 1]); o[i] = q[0]; o[i + 1] = q[1]; } return o; });
  let x0 = 9, y0 = 9, x1 = -9, y1 = -9; for (const t of tri) for (let i = 0; i < t.length; i += 2) { x0 = Math.min(x0, t[i]); x1 = Math.max(x1, t[i]); y0 = Math.min(y0, t[i + 1]); y1 = Math.max(y1, t[i + 1]); }
  const areas = provs.map((p) => p.area).sort((a, b) => a - b); let C = Math.min(Math.sqrt(areas[Math.floor(K * 0.15)] / 260), Math.sqrt(areas[K >> 1] / 700));
  C = Math.max(C, 1e-7); while (((x1 - x0) / C + 24) * ((y1 - y0) / C + 24) > MAX_CELLS) C *= 1.05;
  const PAD = 12 * C; x0 -= PAD; y0 -= PAD; x1 += PAD; y1 += PAD;
  const W = Math.ceil((x1 - x0) / C), H = Math.ceil((y1 - y0) / C), N = W * H, X = (x) => (x - x0) / C, Y = (y) => (y1 - y) / C;
  const own = new Int32Array(N).fill(-1);
  tri.forEach((t, k) => { for (let i = 0; i < t.length; i += 6) { const ax = X(t[i]), ay = Y(t[i + 1]), bx = X(t[i + 2]), by = Y(t[i + 3]), cx = X(t[i + 4]), cy = Y(t[i + 5]); const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-9) continue;
    for (let r = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5)); r <= Math.min(H - 1, Math.max(ay, by, cy)); r++) for (let c = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5)); c <= Math.min(W - 1, Math.max(ax, bx, cx)); c++) { const l1 = ((by - cy) * (c + 0.5 - cx) + (cx - bx) * (r + 0.5 - cy)) / d, l2 = ((cy - ay) * (c + 0.5 - cx) + (ax - cx) * (r + 0.5 - cy)) / d; if (l1 >= -1e-3 && l2 >= -1e-3 && l1 + l2 <= 1.001) own[r * W + c] = k; } } });
  const land = new Uint8Array(N), area0 = new Float64Array(K); for (let i = 0; i < N; i++) if (own[i] >= 0) { land[i] = 1; area0[own[i]]++; }
  /* heights and rivers */
  const el = new Float32Array(N), at = (x, y) => elev[Math.max(0, Math.min(EH - 1, y)) * EW + ((x + EW) % EW)];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const i = r * W + c; if (!land[i]) continue; const [lng, lat] = P.from(x0 + (c + 0.5) * C, y1 - (r + 0.5) * C); let l = lng; if (l < -180) l += 360; if (l > 180) l -= 360; const u = ((l + 180) / 360) * EW - 0.5, v = ((90 - lat) / 180) * EH - 0.5, a = Math.floor(u), b = Math.floor(v), s = u - a, t = v - b; el[i] = at(a, b) * (1 - s) * (1 - t) + at(a + 1, b) * s * (1 - t) + at(a, b + 1) * (1 - s) * t + at(a + 1, b + 1) * s * t; }
  const riv = new Float32Array(N);
  for (const { w, pts } of job.rivers) { let prev = null; for (let k = 0; k < pts.length; k += 2) { const q = P.to(pts[k], pts[k + 1]), cur = [X(q[0]), Y(q[1])]; if (prev && Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) < W) { const m = Math.max(1, Math.ceil(Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) * 2)); for (let s = 0; s <= m; s++) { const c = Math.floor(prev[0] + ((cur[0] - prev[0]) * s) / m), r = Math.floor(prev[1] + ((cur[1] - prev[1]) * s) / m); for (const [dc, dr] of [[0, 0], [1, 0], [0, 1]]) { const cc = c + dc, rr = r + dr; if (cc >= 0 && rr >= 0 && cc < W && rr < H) riv[rr * W + cc] = Math.max(riv[rr * W + cc], w); } } } prev = cur; } }
  /* how close provinces lie there today: 1 / side, smoothed */
  const scaleOf = (W, H, own, area) => { const N = W * H; let a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = own[i] >= 0 ? 1 / Math.sqrt(Math.max(1, area[own[i]])) : 0;
    const R = Math.max(2, Math.round(Math.sqrt([...area].filter((v) => v > 0).sort((p, q) => p - q)[K >> 1] || 9) * 0.45));
    for (let k = 0; k < 4; k++) { const b = new Float32Array(N), d = new Float32Array(N); for (let r = 0; r < H; r++) { let s = 0, n = 0; const o = r * W; for (let c = -R; c < W; c++) { if (c + R < W && own[o + c + R] >= 0) { s += a[o + c + R]; n++; } if (c - R - 1 >= 0 && own[o + c - R - 1] >= 0) { s -= a[o + c - R - 1]; n--; } if (c >= 0) b[o + c] = n > 0 ? s / n : 0; } } for (let c = 0; c < W; c++) { let s = 0, n = 0; for (let r = -R; r < H; r++) { if (r + R < H && own[(r + R) * W + c] >= 0) { s += b[(r + R) * W + c]; n++; } if (r - R - 1 >= 0 && own[(r - R - 1) * W + c] >= 0) { s -= b[(r - R - 1) * W + c]; n--; } if (r >= 0) d[r * W + c] = n > 0 ? s / n : 0; } } a = d; } return a; };
  const seeds = provs.map((p) => { const q = P.to(...(p.town ?? p.mid)); return { x: X(q[0]), y: Y(q[1]), tx: X(q[0]), ty: Y(q[1]), town: !!p.town }; });
  /** Grows all provinces on one grid; f: how many fine cells to one of this grid. */
  const level = (g, f, rounds) => {
    const { W, H, own, el, riv, scale } = g, N = W * H, lab = new Int32Array(N), dist = new Float32Array(N), q = new Heap(1 << 18), load = g.load;
    const snap = (x, y, k) => { x = Math.max(0, Math.min(W - 1, Math.round(x - 0.5))); y = Math.max(0, Math.min(H - 1, Math.round(y - 0.5))); for (let R = 0; R < Math.max(W, H); R++) for (let r = Math.max(0, y - R); r <= Math.min(H - 1, y + R); r++) { const edge = Math.abs(r - y) === R; for (let c = x - R; c <= x + R; c += edge || !R ? 1 : 2 * R) if (c >= 0 && c < W && own[r * W + c] >= 0) return r * W + c; } return -1; };
    const grow = () => { lab.fill(-1); dist.fill(1e9); q.n = 0; for (let k = 0; k < K; k++) load[k] = Math.max(-0.35, Math.min(0.35, load[k])); seeds.forEach((s, k) => { let i = snap(s.x / f, s.y / f, k); for (const j of [i + 1, i - 1, i + W, i - W]) if (i >= 0 && lab[i] >= 0 && own[j] >= 0 && lab[j] < 0) i = j; if (i >= 0 && load[k] < dist[i]) { dist[i] = load[k]; lab[i] = k; q.push(load[k], i); } });
      while (q.n) { const d = q.h[0], i = q.pop(); if (d > dist[i]) continue; const r = (i / W) | 0, c = i % W; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (!dr && !dc) continue; const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= H || cc >= W) continue; const j = rr * W + cc; if (own[j] < 0) continue; const wall = riv[j] > 0 && !(riv[i] > 0) ? 0.1 + 0.5 * riv[j] : 0; const e = Math.fround(d + (dr && dc ? 1.4142 : 1) * scale[j] * (1 + (Math.abs(el[j] - el[i]) * 0.55) / f) + wall); if (e < dist[j]) { dist[j] = e; lab[j] = lab[i]; q.push(e, j); } } } };
    for (let it = 0; it < rounds; it++) { grow(); const sx = new Float64Array(K), sy = new Float64Array(K), m = new Float64Array(K); for (let i = 0; i < N; i++) if (lab[i] >= 0) { const w = scale[i] * scale[i]; m[lab[i]] += w; sx[lab[i]] += w * (i % W); sy[lab[i]] += w * ((i / W) | 0); } let mean = 0, n = 0; for (const v of m) if (v) { mean += v; n++; } mean /= n; seeds.forEach((s, k) => { if (!m[k]) { load[k] -= 0.2; s.x = s.tx; s.y = s.ty; return; } const cx = (sx[k] / m[k] + 0.5) * f, cy = (sy[k] / m[k] + 0.5) * f, t = s.town ? 0.45 : 0.9; if (s.town) { const far = Math.hypot(cx - s.tx, cy - s.ty) * 0.45, most = 0.16 / (scale[Math.max(0, Math.min(N - 1, ((cy / f) | 0) * W + ((cx / f) | 0)))] || 1) * f; const g = far > most ? (0.45 * most) / far : 0.45; s.x = s.tx + (cx - s.tx) * g; s.y = s.ty + (cy - s.ty) * g; } else { s.x += (cx - s.x) * t; s.y += (cy - s.y) * t; } load[k] += 0.12 * (Math.sqrt(m[k] / mean) - 1); }); }
    grow(); // a town that ended in a neighbour's land pulls its province back over it
    for (let it = 0; f === 1 && it < 6; it++) { let bad = 0; seeds.forEach((s, k) => { if (!s.town) return; const i = snap(s.tx, s.ty, k); if (i >= 0 && lab[i] !== k) { bad++; s.x += (s.tx - s.x) * 0.5; s.y += (s.ty - s.y) * 0.5; load[k] -= 0.08; load[lab[i]] += 0.04; } }); if (!bad && it > 0) break; const got = new Uint8Array(K); for (const v of lab) if (v >= 0) got[v] = 1; seeds.forEach((s, k) => { if (!got[k]) { load[k] -= 0.2; s.x = s.tx; s.y = s.ty; } }); grow(); }
    return lab; };
  const fine = { W, H, own, el, riv, load: new Float64Array(K) };
  const f = K > 3 ? Math.max(1, Math.min(3, Math.round(Math.sqrt(areas[K >> 1]) / C / 14))) : 1;
  if (f > 1) { const w = Math.ceil(W / f), h = Math.ceil(H / f), g = { W: w, H: h, own: new Int32Array(w * h).fill(-1), el: new Float32Array(w * h), riv: new Float32Array(w * h), load: fine.load }, ar = new Float64Array(K); for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const i = r * W + c, j = ((r / f) | 0) * w + ((c / f) | 0); if (own[i] >= 0) { g.own[j] = own[i]; g.el[j] = el[i]; if (riv[i] > g.riv[j]) g.riv[j] = riv[i]; } } for (const o of g.own) if (o >= 0) ar[o]++; g.scale = scaleOf(w, h, g.own, ar); level(g, f, 16); }
  fine.scale = scaleOf(W, H, own, area0); const lab = level(fine, 1, f > 1 ? 2 : 14);
  for (let i = 0; i < N; i++) if (lab[i] < 0 && own[i] >= 0) lab[i] = own[i]; // an islet nobody grew to stays with its province
  /* smooth, one piece each (islets excepted) */
  for (let t = 0; t < 3; t++) { const o = lab.slice(), R = 3; for (let r = R; r < H - R; r++) for (let c = R; c < W - R; c++) { const i = r * W + c, l = o[i]; if (l < 0 || (o[i - 1] === l && o[i + 1] === l && o[i - W] === l && o[i + W] === l)) continue; const n = new Map(); for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const v = o[i + a * W + b]; if (v >= 0) n.set(v, (n.get(v) ?? 0) + 1); } let best = l, q = n.get(l) + 1; for (const [v, k] of n) if (k > q) { q = k; best = v; } lab[i] = best; } }
  // a province squeezed to nothing between its neighbours gets a round piece of land about its town
  { const n = new Float64Array(K); for (let i = 0; i < N; i++) if (lab[i] >= 0) n[lab[i]]++; seeds.forEach((s, k) => { const c0 = Math.min(W - 1, Math.max(0, s.tx | 0)), r0 = Math.min(H - 1, Math.max(0, s.ty | 0)), sc = fine.scale[r0 * W + c0], want = Math.min(area0[k] * 3, sc > 0 ? 1 / sc ** 2 : area0[k]); if (n[k] > 0.12 * want) return; const R = Math.max(1, Math.sqrt((0.3 * want) / Math.PI)); for (let r = Math.max(0, Math.floor(r0 - R)); r <= Math.min(H - 1, r0 + R); r++) for (let c = Math.max(0, Math.floor(c0 - R)); c <= Math.min(W - 1, c0 + R); c++) if (lab[r * W + c] >= 0 && (r - r0) ** 2 + (c - c0) ** 2 <= R * R) lab[r * W + c] = k; }); }
  { const seen = new Int32Array(N).fill(-1), st = new Int32Array(N), size = [], of = [], big = new Int32Array(K).fill(-1); for (let i = 0; i < N; i++) { if (lab[i] < 0 || seen[i] >= 0) continue; const id = size.length; let n = 0, m = 0; st[n++] = i; seen[i] = id; while (n) { const j = st[--n]; m++; for (const k of [j - 1, j + 1, j - W, j + W]) if (k >= 0 && k < N && seen[k] < 0 && lab[k] === lab[i]) { seen[k] = id; st[n++] = k; } } size.push(m); of.push(lab[i]); if (big[lab[i]] < 0 || size[big[lab[i]]] < m) big[lab[i]] = id; }
    const small = new Map(); for (let i = 0; i < N; i++) if (seen[i] >= 0 && big[of[seen[i]]] !== seen[i]) (small.get(seen[i]) ?? small.set(seen[i], []).get(seen[i])).push(i);
    for (let pass = 0; pass < 3; pass++) for (const [id, cells] of small) { const n = new Map(); for (const j of cells) for (const k of [j - 1, j + 1, j - W, j + W]) if (lab[k] >= 0 && lab[k] !== of[id]) n.set(lab[k], (n.get(lab[k]) ?? 0) + 1); const b = [...n].sort((a, z) => z[1] - a[1])[0]; if (!b) continue; for (const j of cells) lab[j] = b[0]; small.delete(id); } }
  const size = new Float64Array(K); for (let i = 0; i < N; i++) if (lab[i] >= 0) size[lab[i]]++;
  let great = 0, on = 0, was = 0; for (let r = 3; r < H - 3; r++) for (let c = 3; c < W - 3; c++) { const i = r * W + c; if (own[i] < 0 || riv[i] < 0.35) continue; great++; let a = false, b = false; for (let u = -3; u <= 3; u++) for (let v = -3; v <= 3; v++) { const j = i + u * W + v; if (lab[j] !== lab[i]) a = true; if (own[j] !== own[i]) b = true; } if (a) on++; if (b) was++; }
  /* spread past the coast, so that the real outline cuts it */
  let front = []; for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) { const i = r * W + c; if (lab[i] >= 0 && (lab[i - 1] < 0 || lab[i + 1] < 0 || lab[i - W] < 0 || lab[i + W] < 0)) front.push(i); }
  for (let t = 0; t < 7; t++) { const next = []; for (const i of front) for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < N && lab[j] < 0) { const c = j % W, r = (j / W) | 0; if (c < 1 || r < 1 || c >= W - 1 || r >= H - 1) continue; lab[j] = lab[i]; next.push(j); } front = next; }
  /* shared edges, cut at the corners where three meet, straightened once for both sides */
  const VW = W + 1, L = (c, r) => (c < 0 || r < 0 || c >= W || r >= H ? -1 : lab[r * W + c]), edges = new Map(), add = (a, b, p, q) => { const e = { a, b, p, q, u: false }; for (const v of [a, b]) { const l = edges.get(v); l ? l.push(e) : edges.set(v, [e]); } };
  for (let r = 0; r <= H; r++) for (let c = 0; c <= W; c++) { const q = L(c, r); if (c < W) { const p = L(c, r - 1); if (p !== q) add(r * VW + c, r * VW + c + 1, p, q); } if (r < H) { const p = L(c - 1, r); if (p !== q) add(r * VW + c, (r + 1) * VW + c, p, q); } }
  const pk = (e) => (e.p < e.q ? e.p * 65536 + e.q : e.q * 65536 + e.p), joint = (v) => { const l = edges.get(v); return l.length !== 2 || pk(l[0]) !== pk(l[1]); }, arcs = [];
  const walk = (v, e) => { const pts = [v]; let cur = v, ed = e; for (;;) { ed.u = true; cur = ed.a === cur ? ed.b : ed.a; pts.push(cur); if (cur === v || joint(cur)) break; ed = edges.get(cur).find((x) => !x.u); if (!ed) break; } return { pts: pts.map((k) => [k % VW, (k / VW) | 0]), l: Math.min(e.p, e.q), h: Math.max(e.p, e.q) }; };
  for (const [v, l] of edges) if (joint(v)) for (const e of l) if (!e.u) arcs.push(walk(v, e)); for (const [v, l] of edges) for (const e of l) if (!e.u) arcs.push(walk(v, e));
  const dp = (p, eps) => { if (p.length < 3) return p; const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = []; const z = p[p.length - 1]; if (p[0][0] === z[0] && p[0][1] === z[1]) { let b = 0, bd = 0; p.forEach((q, i) => { const d = Math.hypot(q[0] - p[0][0], q[1] - p[0][1]); if (d > bd) { bd = d; b = i; } }); keep[b] = 1; let b2 = 0; bd = 0; p.forEach((q, i) => { const d = Math.abs((q[0] - p[0][0]) * (p[b][1] - p[0][1]) - (q[1] - p[0][1]) * (p[b][0] - p[0][0])); if (d > bd) { bd = d; b2 = i; } }); keep[b2] = 1; const k = [0, b, b2, p.length - 1].sort((x, y) => x - y); for (let i = 1; i < 4; i++) st.push([k[i - 1], k[i]]); } else st.push([0, p.length - 1]);
    while (st.length) { const [a, b] = st.pop(); const ax = p[a][0], ay = p[a][1], dx = p[b][0] - ax, dy = p[b][1] - ay, m = Math.hypot(dx, dy) || 1; let w = -1, wd = eps; for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i][0] - ax) * dy - (p[i][1] - ay) * dx) / m; if (d > wd) { wd = d; w = i; } } if (w >= 0) { keep[w] = 1; st.push([a, w], [w, b]); } } return p.filter((_, i) => keep[i]); };
  const byProv = Array.from({ length: K }, () => []);
  for (const a of arcs) { const side = Math.min(...[a.l, a.h].filter((k) => k >= 0).map((k) => Math.sqrt(size[k]))); a.s = a.l < 0 ? dp(a.pts, 1) : dp(a.pts, Math.max(1.1, 0.09 * side)); for (const k of [a.l, a.h]) if (k >= 0) byProv[k].push(a); }
  const EE = (p) => { let [lng, lat] = P.from(x0 + p[0] * C, y1 - p[1] * C); const mid = job.provs[0].mid[0]; if (mid > 0 ? lng > 180 || lng < -90 : lng < -180 || lng > 90) lng = mid > 0 ? 180 : -180; const q = equalEarth(lng, lat); return [q[0] * M, q[1] * M]; };
  const area = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; };
  const features = []; byProv.forEach((list, k) => { const use = list.map((a) => ({ p: a.s, u: false })), rings = [], same = (a, b) => a[0] === b[0] && a[1] === b[1]; for (const a of use) { if (a.u) continue; a.u = true; const ring = [...a.p]; for (let g = 0; g < 9999; g++) { const e = ring[ring.length - 1]; if (same(e, ring[0])) break; const n = use.find((b) => !b.u && (same(b.p[0], e) || same(b.p[b.p.length - 1], e))); if (!n) break; n.u = true; const q = same(n.p[0], e) ? n.p : [...n.p].reverse(); for (let i = 1; i < q.length; i++) ring.push(q[i]); } if (ring.length > 3) rings.push(ring); }
    rings.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a))); const inside = ([x, y], r) => { let h = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) h = !h; return h; };
    const polys = []; for (const r of rings) { const mid = [(r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2], o = polys.find((q) => inside(mid, q[0])); o ? o.push(r) : polys.push([r]); }
    features.push({ type: 'Feature', properties: { p: provs[k].id }, geometry: { type: 'MultiPolygon', coordinates: polys.map((q) => q.map((r) => r.map(EE))) } }); });
  return { features, stat: { K, W, H, km: C * KM, great, on, was, empty: [...size].filter((v) => !v).length } };
}

if (!isMainThread) {
  const elev = new Uint8Array(workerData.elev);
  parentPort.on('message', async (job) => { try { const t = Date.now(), { features, stat } = growLand(job, elev);
    // the real outline of the landmass cuts what was grown
    const out = await mapshaper.applyCommands('-i grown.json -clean gap-fill-area=0 overlap-rule=min-area -clip outline.json -o out.json format=geojson', { 'grown.json': { type: 'FeatureCollection', features }, 'outline.json': job.outline });
    parentPort.postMessage({ name: job.name, features: JSON.parse(Buffer.from(out['out.json']).toString('utf8')).features.filter((f) => f.geometry), stat, ms: Date.now() - t }); } catch (e) { parentPort.postMessage({ name: job.name, error: String(e?.stack ?? e) }); } });
}

/* == the world (main) ========================================================================================= */
export async function buildLand(only) {
  const t0 = Date.now(); log.step('BUILD LAND — provinces drawn by nature');
  if (!fs.existsSync(path.join(SRC, 'fill.bin'))) { fs.mkdirSync(SRC, { recursive: true }); for (const n of ['fill.bin', 'fill_id.bin', 'fill_idx.bin', 'cities.json']) fs.copyFileSync(path.join(PATHS.mapOut, n), path.join(SRC, n)); fs.copyFileSync(path.resolve(PATHS.mapOut, '../world.json'), path.join(SRC, 'world.json')); }
  const bin = (f, T) => { const b = fs.readFileSync(f); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const xy = bin(path.join(SRC, 'fill.bin'), Float32Array), ids = bin(path.join(SRC, 'fill_id.bin'), Float32Array), idx = bin(path.join(SRC, 'fill_idx.bin'), Uint32Array);
  const world = JSON.parse(fs.readFileSync(path.join(SRC, 'world.json'))), cities = JSON.parse(fs.readFileSync(path.join(SRC, 'cities.json'))), prov = new Map(world.provinces.filter((p) => !p.isSea).map((p) => [p.id, p]));
  const ll = new Float32Array(xy.length); for (let i = 0; i < ids.length; i++) { const q = invEqualEarth(xy[2 * i], xy[2 * i + 1]); ll[2 * i] = q ? q[0] : Math.sign(xy[2 * i]) * 180; ll[2 * i + 1] = q ? q[1] : (Math.asin(Math.max(-1, Math.min(1, xy[2 * i + 1] / 1.3174))) / DEG); }
  // triangles by province; provinces of one country that share a corner are one landmass
  const tris = new Map(); for (let t = 0; t < idx.length; t += 3) { const p = ids[idx[t]]; if (p > 0) { const l = tris.get(p); l ? l.push(t) : tris.set(p, [t]); } }
  const up = new Map([...prov.keys()].map((p) => [p, p])), root = (p) => { while (up.get(p) !== p) { up.set(p, up.get(up.get(p))); p = up.get(p); } return p; };
  // a province on both sides of the date line stays as it is: it cannot be drawn in one piece on the flat map
  const sides = new Map(); for (let i = 0; i < ids.length; i++) if (Math.abs(ll[2 * i]) > 120) sides.set(ids[i], (sides.get(ids[i]) ?? 0) | (ll[2 * i] > 0 ? 1 : 2)); const both = new Set([...sides].filter(([, s]) => s === 3).map(([p]) => p));
  const at = new Map(); for (let i = 0; i < ids.length; i++) { if (both.has(ids[i])) continue; const k = `${xy[2 * i]},${xy[2 * i + 1]}|${prov.get(ids[i])?.nationId}`, o = at.get(k); if (o === undefined) at.set(k, ids[i]); else if (o !== ids[i]) up.set(root(o), root(ids[i])); } at.clear();
  const masses = new Map(); for (const p of prov.keys()) if (tris.has(p)) { const r = root(p); (masses.get(r) ?? masses.set(r, []).get(r)).push(p); }
  // outlines: polygons of each province as they are, dissolved
  const boundaryOf = (list) => { const open = new Map(); for (const p of list) for (const t of tris.get(p)) { let a = idx[t], b = idx[t + 1], c = idx[t + 2]; const A = (xy[2 * b] - xy[2 * a]) * (xy[2 * c + 1] - xy[2 * a + 1]) - (xy[2 * c] - xy[2 * a]) * (xy[2 * b + 1] - xy[2 * a + 1]); if (Math.abs(A) < 1e-15) continue; const r = (A < 0 ? [a, c, b] : [a, b, c]).map((v) => [xy[2 * v] * M, xy[2 * v + 1] * M]); open.set(open.size, [[...r, r[0]]]); } return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: [...open.values()] } }] }; };
  const { data } = jpeg.decode(fs.readFileSync(path.join(PATHS.mapOut, 'elevation.jpg')), { useTArray: true, maxMemoryUsageInMB: 2048, maxResolutionInMP: 64 }), shared = new SharedArrayBuffer(EW * EH), elev = new Uint8Array(shared); for (let i = 0; i < EW * EH; i++) elev[i] = data[i * 4];
  const rivers = []; { const rv = bin(path.join(PATHS.mapOut, 'rivers2.bin'), Float32Array); for (let o = 0; o + 1 < rv.length;) { const n = rv[o]; if (!(n >= 2)) break; const w = rv[o + 1]; if (w >= 0.2) { const pts = new Float32Array(2 * n); let x0 = 999, x1 = -999, y0 = 99, y1 = -99; for (let k = 0; k < n; k++) { const q = invEqualEarth(rv[o + 2 + 2 * k], rv[o + 3 + 2 * k]) ?? [0, 0]; pts[2 * k] = q[0]; pts[2 * k + 1] = q[1]; x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } rivers.push({ w, pts, box: [x0, y0, x1, y1] }); } o += 2 + 2 * n; } }
  const townOf = new Map(); for (const c of cities) if (prov.has(c.province) && (townOf.get(c.province)?.pop ?? -1) < c.pop) townOf.set(c.province, c);
  const jobs = [], done = [], keep = [];
  for (const list of masses.values()) { const nat = prov.get(list[0]).nationId; if (list.length < 2 || (only && !only.includes(nat))) { keep.push(...list); continue; }
    let x0 = 999, x1 = -999, y0 = 99, y1 = -99; const provs = list.map((id) => { const p = prov.get(id), t = tris.get(id), a = new Float32Array(t.length * 6); t.forEach((s, i) => { for (let k = 0; k < 3; k++) { const v = idx[s + k]; a[i * 6 + k * 2] = ll[2 * v]; a[i * 6 + k * 2 + 1] = ll[2 * v + 1]; x0 = Math.min(x0, ll[2 * v]); x1 = Math.max(x1, ll[2 * v]); y0 = Math.min(y0, ll[2 * v + 1]); y1 = Math.max(y1, ll[2 * v + 1]); } }); let A = 0; for (const s of t) { const [i, j, k] = [idx[s], idx[s + 1], idx[s + 2]]; A += Math.abs((xy[2 * j] - xy[2 * i]) * (xy[2 * k + 1] - xy[2 * i + 1]) - (xy[2 * k] - xy[2 * i]) * (xy[2 * j + 1] - xy[2 * i + 1])) / 2; } const c = townOf.get(id); return { id, area: Math.max(A, 1e-9), town: c ? invEqualEarth(c.x, c.y) : null, mid: invEqualEarth(...p.centroid), tris: a }; });
    jobs.push({ name: `${nat} ${list.length}`, nat, provs, outline: boundaryOf(list), rivers: rivers.filter(({ box: b }) => b[0] < x1 && b[2] > x0 && b[1] < y1 && b[3] > y0) }); }
  jobs.sort((a, b) => b.provs.length - a.provs.length); log.info(`${jobs.length} landmasses to draw anew (${jobs.reduce((s, j) => s + j.provs.length, 0)} provinces), ${keep.length} provinces alone on theirs stay`);
  const failed = [], features = [], stats = []; let next = 0;
  await Promise.all(Array.from({ length: Math.min(6, os.cpus().length, jobs.length) }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { elev: shared }, resourceLimits: { maxOldGenerationSizeMb: 4096 } }); const give = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else w.terminate().then(ok); }; w.on('message', (m) => { if (m.error) { log.info(`${m.name}: ${m.error}`); failed.push(m.name); } else { for (const f of m.features) features.push(f); stats.push(m.stat); if (m.stat.K > 250) log.info(`${m.name}: ${m.stat.W} x ${m.stat.H} cells of ${m.stat.km.toFixed(2)} km, ${(m.ms / 1000).toFixed(0)}s`); } give(); }); w.on('error', no); give(); })));
  if (failed.length) throw new Error(`landmasses failed: ${failed.join(', ')}`);
  { const s = (k) => stats.reduce((a, b) => a + b[k], 0); log.info(`great rivers that are a province's border: before ${((100 * s('was')) / s('great')).toFixed(0)}%, now ${((100 * s('on')) / s('great')).toFixed(0)}%; ${s('empty')} provinces got no land`); }
  for (const id of keep) { const g = boundaryOf([id]).features[0].geometry; features.push({ type: 'Feature', properties: { p: id }, geometry: g }); }
  log.info(`drawn in ${((Date.now() - t0) / 1000).toFixed(0)}s; joining`);
  const joined = await mapshaper.applyCommands('-i in.json -dissolve2 p -clean snap-interval=30 gap-fill-area=2e7 overlap-rule=min-area -o out.json format=geojson', { 'in.json': { type: 'FeatureCollection', features } });
  let whole = JSON.parse(Buffer.from(joined['out.json']).toString('utf8'));
  // a province so small that the joining swallowed it keeps its own outline and cuts it out of its neighbours
  { const has = new Set(whole.features.filter((f) => f.geometry).map((f) => f.properties.p)), gone = [...prov.keys()].filter((p) => !has.has(p) && tris.has(p)); if (gone.length) { const again = await mapshaper.applyCommands('-i in.json -dissolve2 p gap-fill-area=0 -clean snap-interval=1 gap-fill-area=0 overlap-rule=min-area -o out.json format=geojson', { 'in.json': { type: 'FeatureCollection', features: [...whole.features.filter((f) => f.geometry), ...gone.map((p) => ({ type: 'Feature', properties: { p }, geometry: boundaryOf([p]).features[0].geometry }))] } }); whole = JSON.parse(Buffer.from(again['out.json']).toString('utf8')); log.info(`${gone.length} provinces too small to draw anew stay as they were`); } }
  if (process.env.LAND_OUT) fs.writeFileSync(process.env.LAND_OUT, JSON.stringify(whole));
  const { writeLand } = await import('./build-coast.mjs'); writeLand(whole);
  /* middles, sizes, and where each city lies now */
  const nx = bin(path.join(PATHS.mapOut, 'fill.bin'), Float32Array), ni = bin(path.join(PATHS.mapOut, 'fill_id.bin'), Float32Array), nt = bin(path.join(PATHS.mapOut, 'fill_idx.bin'), Uint32Array), sum = new Map(), cell = 0.01, grid = new Map();
  for (let t = 0; t < nt.length; t += 3) { const [a, b, c] = [nt[t], nt[t + 1], nt[t + 2]], p = ni[a], A = Math.abs((nx[2 * b] - nx[2 * a]) * (nx[2 * c + 1] - nx[2 * a + 1]) - (nx[2 * c] - nx[2 * a]) * (nx[2 * b + 1] - nx[2 * a + 1])) / 2, s = sum.get(p) ?? sum.set(p, [0, 0, 0]).get(p); s[0] += A; s[1] += (A * (nx[2 * a] + nx[2 * b] + nx[2 * c])) / 3; s[2] += (A * (nx[2 * a + 1] + nx[2 * b + 1] + nx[2 * c + 1])) / 3; const X = [a, b, c].map((v) => nx[2 * v]), Y = [a, b, c].map((v) => nx[2 * v + 1]); for (let i = Math.floor(Math.min(...X) / cell); i <= Math.floor(Math.max(...X) / cell); i++) for (let j = Math.floor(Math.min(...Y) / cell); j <= Math.floor(Math.max(...Y) / cell); j++) { const k = i * 100003 + j, l = grid.get(k); l ? l.push(t) : grid.set(k, [t]); } }
  const find = (x, y) => { for (const t of grid.get(Math.floor(x / cell) * 100003 + Math.floor(y / cell)) ?? []) { const [a, b, c] = [nt[t], nt[t + 1], nt[t + 2]], s = (p, q) => (nx[2 * q] - nx[2 * p]) * (y - nx[2 * p + 1]) - (nx[2 * q + 1] - nx[2 * p + 1]) * (x - nx[2 * p]), d = [s(a, b), s(b, c), s(c, a)]; if (d.every((v) => v >= 0) || d.every((v) => v <= 0)) return ni[a]; } return 0; };
  const lost = []; for (const p of prov.values()) { const s = sum.get(p.id); if (!s || !s[0]) { lost.push(p.id); continue; } let c = [s[1] / s[0], s[2] / s[0]]; if (find(...c) !== p.id) { const t = townOf.get(p.id); if (t && find(t.x, t.y) === p.id) c = [t.x, t.y]; else { let best = null, bd = 9; for (let t = 0; t < nt.length; t += 3) if (ni[nt[t]] === p.id) { const m = [0, 1].map((k) => (nx[2 * nt[t] + k] + nx[2 * nt[t + 1] + k] + nx[2 * nt[t + 2] + k]) / 3), d = Math.hypot(m[0] - c[0], m[1] - c[1]); if (d < bd) { bd = d; best = m; } } c = best; } } p.centroid = [+c[0].toFixed(5), +c[1].toFixed(5)]; p.data.area = +s[0].toFixed(9); }
  let moved = 0; for (const c of cities) { const p = find(c.x, c.y), main = townOf.get(c.province) === c; if (p && p !== c.province && prov.get(p).nationId === prov.get(c.province)?.nationId) { if (main) moved++; c.province = p; } }
  world.meta.dataVersion = 6; world.meta.land = 'grown from towns by rivers and heights'; fs.writeFileSync(path.resolve(PATHS.mapOut, '../world.json'), JSON.stringify(world)); fs.writeFileSync(path.join(PATHS.mapOut, 'cities.json'), JSON.stringify(cities));
  log.ok(`${prov.size} provinces, ${lost.length} without land${lost.length ? ': ' + lost.slice(0, 20).join(' ') : ''}; ${moved} main towns came to lie in another province; ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
if (isMainThread && process.argv[1]?.endsWith('build-land.mjs')) await buildLand(process.argv[2]?.split(','));
