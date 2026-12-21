// Paper-cut renderer for unit silhouettes: same concepts as the theatre characters (src/features/theatre):
// flat polygons, one lit-from-upper-left style (base + one shaded side + a lit top edge), a hand-cut edge from a seeded
// generator, a hard offset shadow, grain. No outlines, no gradients. A unit's look is a seeded pick from pools.
export const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const pick = (r, l) => l[Math.floor(r() * l.length) % l.length];

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const tone = (base) => ({ base, shade: mix(base, '#1c1b2b', 0.34), lit: mix(base, '#fff6dc', 0.24) });

export const R = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export const bar = (x0, y0, x1, y1, t) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = ((y0 - y1) / l) * (t / 2), ny = ((x1 - x0) / l) * (t / 2); return [[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]; };
export const ng = (cx, cy, rx, ry = rx, n = 10, rot = 0) => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

const clipHalf = (pts, f) => { // keep f(p) >= 0
  const out = [];
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } });
  return out;
};
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + (a[0] * b[1] - b[0] * a[1]); }, 0) / 2;
/** Clip a polygon to a CONVEX polygon. */
export const clipTo = (subj, clip) => { const s = area(clip) > 0 ? 1 : -1; let out = subj;
  clip.forEach((a, i) => { const b = clip[(i + 1) % clip.length]; if (out.length) out = clipHalf(out, (p) => s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]))); });
  return out; };
const d = (p) => (p.length > 2 ? 'M' + p.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join('L') + 'Z' : '');

export function paper(seed, palette, opt = {}) {
  const r = rng(seed), L = [], T = {}; let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
  const tn = (name) => T[name] || (T[name] = tone(palette[name] || name));
  /** hand-cut edge: edges wander a little; corners stay put */
  const cutEdge = (pts, rough) => { const out = [];
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(len / 55);
      out.push(rough > 0 && n >= 1 ? [a[0] + (r() - 0.5) * 1.4, a[1] + (r() - 0.5) * 1.4] : a); if (n < 1 || rough <= 0) return; const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
      for (let k = 1; k <= n; k++) { const t = k / (n + 1) + (r() - 0.5) * 0.3 / (n + 1), o = (r() - 0.5) * 2 * rough; out.push([a[0] + (b[0] - a[0]) * t + nx * o, a[1] + (b[1] - a[1]) * t + ny * o]); } });
    return out; };
  /** One cut piece: hard shadow, base, shaded lower-right side, lit top edge. */
  const piece = (pts, name, o = {}) => {
    const { lift = 1, shade = true, litEdge = true, rough = 1.3, k = 0.58 } = o; const c = tn(name); const p = cutEdge(pts, rough);
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); if (lift > 0 || true) { bx0 = Math.min(bx0, ...xs); by0 = Math.min(by0, ...ys); bx1 = Math.max(bx1, Math.max(...xs) + lift * 4.5); by1 = Math.max(by1, Math.max(...ys) + lift * 5.5); } const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0, h = y1 - y0;
    let s = '';
    if (lift > 0) s += `<path d="${d(p)}" transform="translate(${(lift * 4.5).toFixed(1)} ${(lift * 5.5).toFixed(1)})" fill="#1a1410" opacity=".3"/>`;
    s += `<path d="${d(p)}" fill="${c.base}"/>`;
    if (shade && h > 16 && w > 16) { const sl = clipHalf(p, (q) => (q[1] - y0) - h * (k + 0.1 - 0.16 * ((q[0] - x0) / w))); s += `<path d="${d(sl)}" fill="${c.shade}"/>`; }
    if (litEdge && h > 22 && w > 22) { const li = clipHalf(p, (q) => (y0 + Math.min(h * 0.17, 16) + 4 * ((q[0] - x0) / w)) - q[1]); s += `<path d="${d(li)}" fill="${c.lit}"/>`; }
    L.push(s); return p; };
  /** a mark on top of a piece (no shadow, no shade): rivets, seams, windows */
  const mark = (pts, name) => piece(pts, name, { lift: 0, shade: false, litEdge: false, rough: 0.4 });
  /** camouflage blotches clipped to a convex piece */
  const camo = (host, names, n, size = 70) => { for (let i = 0; i < n; i++) { const xs = host.map((q) => q[0]), ys = host.map((q) => q[1]); const cx = Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs)), cy = Math.min(...ys) + r() * (Math.max(...ys) - Math.min(...ys)), rr = size * (0.5 + r()), m = 6 + Math.floor(r() * 3);
      const blob = Array.from({ length: m }, (_, j) => { const a = (j / m) * Math.PI * 2 + r() * 0.4, q = rr * (0.55 + r() * 0.6); return [cx + Math.cos(a) * q * 1.5, cy + Math.sin(a) * q * 0.7]; });
      mark(clipTo(blob, host), pick(r, names)); } };
  let cid = 0;
  /** camouflage clipped to ANY outline with an SVG clip path (host may be concave) */
  const camoClip = (host, names, n, size = 70) => { const keep = [bx0, by0, bx1, by1], start = L.length, id = 'k' + seed % 1000 + '_' + cid++;
    const xs = host.map((q) => q[0]), ys = host.map((q) => q[1]);
    for (let i = 0; i < n; i++) { const cx = Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs)), cy = Math.min(...ys) + r() * (Math.max(...ys) - Math.min(...ys)), rr = size * (0.5 + r()), m = 6 + Math.floor(r() * 3);
      mark(Array.from({ length: m }, (_, j) => { const a = (j / m) * Math.PI * 2 + r() * 0.4, q = rr * (0.55 + r() * 0.6); return [cx + Math.cos(a) * q * 1.5, cy + Math.sin(a) * q * 0.7]; }), pick(r, names)); }
    const seg = L.splice(start); [bx0, by0, bx1, by1] = keep; L.push(`<clipPath id="${id}"><path d="${d(host)}"/></clipPath><g clip-path="url(#${id})">${seg.join('')}</g>`); };
  const svg = (id) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(bx0 - 10).toFixed(0)} ${(by0 - 10).toFixed(0)} ${(bx1 - bx0 + 20).toFixed(0)} ${(by1 - by0 + 20).toFixed(0)}"><defs><filter id="g${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="${seed % 97}" result="n"/><feColorMatrix in="n" values="0 0 0 0 .1  0 0 0 0 .07  0 0 0 0 .03  1.1 0 0 0 -.3" result="s"/><feComposite in="s" in2="SourceAlpha" operator="in" result="sg"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="sg"/></feMerge></filter></defs><g id="artwork" filter="url(#g${id})">${L.join('')}</g></svg>\n`;
  return { r, piece, mark, camo, camoClip, svg, tn };
}

/** Smooth outline through points (Catmull-Rom). Repeat a point to keep a sharp corner. */
export const spline = (pts, closed = true, seg = 6) => { const n = pts.length, out = [], g = (i) => (closed ? pts[((i % n) + n) % n] : pts[Math.min(Math.max(i, 0), n - 1)]); const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) { const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2); for (let k = 0; k < seg; k++) { const t = k / seg, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3))); } }
  if (!closed) out.push(pts[n - 1]); return out; };
