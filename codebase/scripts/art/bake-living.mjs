// The piece of the real map the living-map sample stands on (src/features/living): cuts the zones round the Indus at Hyderabad out of the game's own data.
//   node scripts/art/bake-living.mjs [hills]   writes src/features/living/patch.json (or patch-hills.json)
// Ground units: 5000 to one Equal-Earth unit, so a zone is about 18 across; x to the east, z to the south.
import fs from 'node:fs';
import clip from 'polygon-clipping';
const D = 'public/data/map/', json = (f) => JSON.parse(fs.readFileSync(f)), floats = (f) => new Float32Array(new Uint8Array(fs.readFileSync(f)).buffer);
const HILLS = process.argv[2] === 'hills'; // the Himalaya's edge at Islamabad and Kashmir, with the game's own steps
const SCALE = 5000, MID = HILLS ? [1.0135, 0.6665] : [0.9764, 0.5076], HALF = HILLS ? 0.034 : 0.06, RIVER = HILLS ? 0.85 : 1.25, OUT = `src/features/living/patch${HILLS ? '-hills' : ''}.json`; // half the width of the water of a great river
const { zones: all } = json(D + 'zones.json'), poly = floats(D + 'zones_poly.bin'), rivers = floats(D + 'rivers_zone.bin'), provinces = new Map(json('public/data/world.json').provinces.map((p) => [p.id, p]));
const at = (x, y) => [(x - MID[0]) * SCALE, (MID[1] - y) * SCALE], r2 = (v) => Math.round(v * 1000) / 1000;

const zones = all.filter((z) => Math.abs(z.c[0] - MID[0]) < HALF && Math.abs(z.c[1] - MID[1]) < HALF).map((z) => ({ z, ring: Array.from({ length: z.pr[0] }, (_, i) => at(poly[z.po + i * 2], poly[z.po + i * 2 + 1])) }));

// the river: the game's own line along the zone borders, as one strip with mitred corners
const lines = []; for (let i = 0; i < rivers.length; ) { const n = rivers[i], size = rivers[i + 1], p = []; for (let k = 0; k < n; k++) p.push(at(rivers[i + 2 + 2 * k], rivers[i + 3 + 2 * k])); i += 2 + 2 * n; if (p.some(([x, y]) => Math.abs(x) < HALF * SCALE && Math.abs(y) < HALF * SCALE)) lines.push({ size, p: p.filter((a, j) => !j || Math.hypot(a[0] - p[j - 1][0], a[1] - p[j - 1][1]) > 0.05) }); }
const strip = (p, w) => { const l = [], r = []; p.forEach((c, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], u = [c[0] - a[0], c[1] - a[1]], v = [b[0] - c[0], b[1] - c[1]], n = (d) => { const k = Math.hypot(...d) || 1; return [-d[1] / k, d[0] / k]; }, n1 = i ? n(u) : n(v), n2 = i < p.length - 1 ? n(v) : n1, s = [n1[0] + n2[0], n1[1] + n2[1]], k = Math.min(2.4, 2 / (s[0] ** 2 + s[1] ** 2)) * w; l.push([c[0] + s[0] * k, c[1] + s[1] * k]); r.push([c[0] - s[0] * k, c[1] - s[1] * k]); }); return [l, r]; };
const water = lines.map(({ size, p }) => { const w = RIVER * (0.45 + 0.55 * size); return { w, p, sides: strip(p, w) }; });
const cut = water.map(({ sides: [l, r] }) => [[...l, ...[...r].reverse()]]);

const inside = (ring, x, y) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [d, e] = ring[j]; if (b > y !== e > y && x < ((d - a) * (y - b)) / (e - b) + a) c = !c; } return c; };
const own = HILLS ? fs.readFileSync(D + 'steps.bin') : null, row = new Map(all.map((z, i) => [z.id, i]));
const step = (e, id) => own ? own[row.get(id) * 2] : (e < 1 ? 0 : Math.min(7, Math.round(Math.sqrt(e) * 1.12))); // finer than the game's own steps: the plain of the Indus is flat there, and its real height is what we show
const out = [];
for (const { z, ring } of zones) {
  let pieces = [[ring]]; if (z.g.includes('river') || cut.length) pieces = clip.difference([ring], ...cut.map((c) => [c]));
  for (const [outer] of pieces) {
    let o = outer.slice(0, -1); let area = 0; o.forEach((a, i) => { const b = o[(i + 1) % o.length]; area += a[0] * b[1] - b[0] * a[1]; }); if (Math.abs(area) / 2 < 1.5) continue; if (area < 0) o.reverse();
    o = o.filter((a, i) => { const b = o[(i + 1) % o.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.02; });
    out.push({ z, o });
  }
}
// what lies over each edge: 0 a zone of the same province, 1 another province, 2 another country, 3 the river, 4 the sea; and how high it is
const box = zones.map(({ z, ring }) => ({ z, ring, x0: Math.min(...ring.map((p) => p[0])), x1: Math.max(...ring.map((p) => p[0])), y0: Math.min(...ring.map((p) => p[1])), y1: Math.max(...ring.map((p) => p[1])) }));
const over = (x, y, not) => box.find((b) => b.z !== not && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && inside(b.ring, x, y))?.z;
const patch = { scale: SCALE, mid: MID, zones: out.map(({ z, o }) => ({
  id: z.id, p: z.p, t: z.t, s: step(z.e, z.id), e: z.e, n: z.n, g: z.g, c: at(...z.c).map(r2), r: r2(z.r * SCALE), ring: o.flat().map(r2),
  k: o.flatMap((a, i) => { const b = o[(i + 1) % o.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], x = m[0] + n[0] * 0.12, y = m[1] + n[1] * 0.12;
    if (cut.some(([c]) => inside(c, x, y))) return [3, 0]; const q = over(x, y, z); if (!q) return [4, 0]; return [q.p === z.p ? 0 : provinces.get(q.p)?.nationId === provinces.get(z.p)?.nationId ? 1 : 2, step(q.e, q.id)]; }),
})), rivers: water.map(({ w, p, sides }) => ({ w, line: p.flat().map(r2), l: sides[0].flat().map(r2), r: sides[1].flat().map(r2) })), provinces: Object.fromEntries([...new Set(zones.map(({ z }) => z.p))].map((p) => [p, { n: provinces.get(p)?.name, of: provinces.get(p)?.nationId, r: provinces.get(p)?.data.resources }])) };
// the borders as a net of points and ways, for roads and rails (a corner that lies on another zone's edge splits that edge)
const near = zones.filter(({ z }) => Math.hypot(...at(...z.c)) < 175), pts = [], id = new Map(), node = ([x, y]) => { const k = `${Math.round(x * 4)},${Math.round(y * 4)}`; if (!id.has(k)) { id.set(k, pts.length); pts.push([x, y]); } return id.get(k); };
near.forEach(({ ring }) => ring.forEach(node)); const ways = new Set();
for (const { ring } of near) ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.01) return; const on = pts.map((p, n) => { const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l / l, d = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l; return { n, t, d }; }).filter((q) => q.d < 0.2 && q.t > -0.001 && q.t < 1.001).sort((p, q) => p.t - q.t); for (let j = 1; j < on.length; j++) if (on[j].n !== on[j - 1].n) ways.add([on[j - 1].n, on[j].n].sort((p, q) => p - q).join()); });
const wet = (a, b) => water.some(({ p }) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return p.some((c, i) => { if (!i) return false; const d = p[i - 1], l2 = (c[0] - d[0]) ** 2 + (c[1] - d[1]) ** 2, t = Math.max(0, Math.min(1, ((m[0] - d[0]) * (c[0] - d[0]) + (m[1] - d[1]) * (c[1] - d[1])) / l2)); return Math.hypot(m[0] - d[0] - t * (c[0] - d[0]), m[1] - d[1] - t * (c[1] - d[1])) < 0.3; }); });
patch.net = { pts: pts.map((p) => p.map(r2)), ways: [...ways].map((s) => s.split(',').map(Number)).map(([a, b]) => [a, b, wet(pts[a], pts[b]) ? 1 : 0]) };
fs.writeFileSync(OUT, JSON.stringify(patch));
console.log(patch.zones.length, 'zones', patch.rivers.length, 'rivers', patch.net.pts.length, 'points', patch.net.ways.length, 'ways', Math.round(fs.statSync(OUT).size / 1024) + ' KB', 'steps', [...new Set(patch.zones.map((z) => z.s))].sort().join());
