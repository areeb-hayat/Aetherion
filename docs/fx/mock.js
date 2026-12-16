/* DESIGN MOCK, not game code: draws one effect over the running map so it can be judged.
 * Use from a dev build: const m = await import('/@fs/<repo>/docs/fx/mock.js'); await m.show('battle'). */
import { loadFlatMap } from '/src/map/data/mapLoader.ts';
import { spherifyPoint } from '/src/map/data/sphere.ts';

const INK = '#1c1917', PAPER = '#f4ecd8', GOLD = '#e0a93c', RED = '#c2452f', BLUE = '#3f6f9e', ASH = '#57504a', SMOKE = '#d9d2c3';
let data;

const scr = (x, y) => {
  const g = window.__globe, [a, b, c] = spherifyPoint(x, y, 1.001);
  const v = g.cam.camera.position.clone().set(a, b, c), o = { x: 0, y: 0 };
  return g.cam.worldToScreen(v, o) ? o : null;
};

/** Screen triangles and outline of one province. */
function shape(pid) {
  const { fill, fillId, fillIdx } = data, tris = [], edges = new Map();
  for (let i = 0; i < fillIdx.length; i += 3) {
    const t = [fillIdx[i], fillIdx[i + 1], fillIdx[i + 2]];
    if (fillId[t[0]] !== pid) continue;
    const p = t.map((v) => scr(fill[v * 2], fill[v * 2 + 1]));
    if (p.some((q) => !q)) return null;
    tris.push(p);
    for (let k = 0; k < 3; k++) {
      const a = p[k], b = p[(k + 1) % 3];
      const key = [`${a.x.toFixed(1)},${a.y.toFixed(1)}`, `${b.x.toFixed(1)},${b.y.toFixed(1)}`].sort().join('|');
      edges.set(key, edges.has(key) ? null : [a, b]);
    }
  }
  const all = tris.flat();
  if (!all.length) return null;
  const xs = all.map((q) => q.x), ys = all.map((q) => q.y);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const d = tris.map((p) => `M${p[0].x} ${p[0].y}L${p[1].x} ${p[1].y}L${p[2].x} ${p[2].y}Z`).join('');
  const line = [...edges.values()].filter(Boolean).map(([a, b]) => `M${a.x} ${a.y}L${b.x} ${b.y}`).join('');
  return { d, line, ...box, w: box.x1 - box.x0, h: box.y1 - box.y0 };
}

/** The land province nearest a screen point. */
export function provinceAt(x, y) {
  let best = null, bd = 1e12;
  for (const p of window.__world) {
    const q = scr(p.c[0], p.c[1]);
    if (q) { const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = p; } }
  }
  return best;
}

/* ---- the whole vocabulary: hairline, dashed path, ring, spark, square marker, flat label ---- */
const line = (d, c = INK, w = 2, dash = '') => `<path d="${d}" fill="none" stroke="${PAPER}" stroke-width="${w + 2.5}" stroke-linecap="round" opacity=".85"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${dash}"/>`;
const ring = (x, y, r, c = RED, o = 1) => `<g opacity="${o}">${line(`M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`, c, 2)}</g>`;
const spark = (x, y, r = 9) => {
  const p = Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8, q = i % 2 ? r * 0.45 : r; return `${x + Math.cos(a) * q},${y + Math.sin(a) * q}`; });
  return `<polygon points="${p.join(' ')}" fill="${RED}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;
};
const GLYPH = {
  battle: 'M-6-6L6 6M6-6L-6 6M-7 3L-3 7M7 3L3 7',
  air: 'M0-8L2-2L8 2V4L2 2L1 6L3 8H-3L-1 6L-2 2L-8 4V2L-2-2Z',
  missile: 'M0-8Q4-4 3 4H-3Q-4-4 0-8ZM-3 1L-6 7L-3 5M3 1L6 7L3 5',
  nuclear: 'M0 0L-7-4A8 8 0 0 1-1-8ZM0 0L7-4A8 8 0 0 0 1-8ZM0 0L-4 7A8 8 0 0 0 4 7Z',
  artillery: 'M-7 6H7M-4 6A4 4 0 0 1 4 6M0 2L6-6',
  terror: 'M0-7V1M0 5.5V6',
  coup: 'M-6 7V-7M-6-7H6L2-3L6 1H-6',
};
/** The one marker every event uses: a square key with a hard shadow, like a city chip. */
const marker = (x, y, kind, fill = PAPER) =>
  `<g transform="translate(${x} ${y})"><rect x="-11" y="-11" width="26" height="26" fill="${INK}"/><rect x="-13" y="-13" width="26" height="26" fill="${fill}" stroke="${INK}" stroke-width="2"/><path d="${GLYPH[kind]}" fill="${['air', 'missile', 'nuclear'].includes(kind) ? INK : 'none'}" stroke="${INK}" stroke-width="${kind === 'terror' ? 3 : 1.8}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const label = (x, y, text) => {
  const w = text.length * 7.4 + 14;
  return `<g transform="translate(${x - w / 2} ${y})" font-family="Inter,sans-serif"><rect x="2" y="2" width="${w}" height="19" fill="${INK}"/><rect width="${w}" height="19" fill="${PAPER}" stroke="${INK}" stroke-width="2"/><text x="${w / 2}" y="13.5" text-anchor="middle" font-size="11" font-weight="800" letter-spacing=".05em" fill="${INK}">${text}</text></g>`;
};
const planeAt = (x, y) => `<path transform="translate(${x} ${y}) rotate(90) scale(1.7)" d="${GLYPH.air}" fill="${INK}" stroke="${PAPER}" stroke-width="1"/>`;

/* ---- scenes: the peak moment of each effect. tint = how strongly the province is washed red ---- */
const SCENES = {
  battle: (p, x, y) => ({
    tint: 0.1,
    art: line(`M${x + 4} ${p.y0}C${x - 22} ${y - 60} ${x + 26} ${y + 40} ${x - 6} ${p.y1}`, RED, 3, '10 7') +
      line(`M${x - 74} ${y}H${x - 26}M${x - 34} ${y - 7}L${x - 25} ${y}L${x - 34} ${y + 7}`, INK, 2.5),
    at: [x, y], text: 'BATTLE OF {P}', fill: GOLD,
  }),
  air: (p, x, y) => ({
    tint: 0.1,
    art: line(`M${x - 150} ${y - 82}Q${x - 70} ${y - 92} ${x - 44} ${y - 62}`, INK, 1.8, '3 7') + planeAt(x - 36, y - 56) + line(`M${x - 26} ${y - 42}L${x - 6} ${y - 16}`, RED, 2, '2 6') + ring(x, y, 24) + ring(x, y, 38, RED, 0.45),
    at: [x, y], text: 'AIR STRIKE', fill: PAPER,
  }),
  missile: (p, x, y) => ({
    tint: 0.08,
    art: line(`M${x - 190} ${y + 30}Q${x - 90} ${y - 140} ${x - 8} ${y - 24}`, INK, 1.8, '6 6') + ring(x, y, 24) + line(`M${x} ${y - 34}v12M${x} ${y + 22}v12M${x - 34} ${y}h12M${x + 22} ${y}h12`, RED, 2),
    at: [x, y], text: 'INCOMING · 4H', fill: PAPER,
  }),
  nuclear: (p, x, y) => ({
    tint: 0, wash: `<path d="${p.d}" fill="${INK}" opacity=".38"/><rect x="${p.x0}" y="${p.y0}" width="${p.w}" height="${p.h}" fill="url(#fxh)"/>`,
    art: ring(x, y, 34, INK) + ring(x, y, 68, INK, 0.65) + ring(x, y, 108, INK, 0.35),
    at: [x, y], text: 'NUCLEAR STRIKE', fill: GOLD,
  }),
  artillery: (p, x, y) => {
    const hits = [[10, -26], [34, 8], [4, 34]];
    return {
      tint: 0.08,
      art: hits.map(([dx, dy]) => line(`M${x - 110} ${y + dy * 0.4}Q${x - 50} ${y + dy - 56} ${x + dx - 6} ${y + dy - 6}`, INK, 1.6, '2 6') + spark(x + dx, y + dy)).join(''),
      at: [x - 124, y + 4], text: 'SHELLING', fill: PAPER,
    };
  },
  terror: (p, x, y) => ({ tint: 0.06, art: ring(x, y, 24) + ring(x, y, 40, RED, 0.45), at: [x, y], text: 'BOMBING', fill: PAPER }),
  coup: (p, x, y) => ({
    tint: 0.14,
    art: [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => line(`M${x + dx * 62} ${y + dy * 62}L${x + dx * 26} ${y + dy * 26}M${x + dx * 34 - dy * 7} ${y + dy * 34 - dx * 7}L${x + dx * 25} ${y + dy * 25}L${x + dx * 34 + dy * 7} ${y + dy * 34 + dx * 7}`, INK, 2)).join(''),
    at: [x, y], text: 'COUP', fill: GOLD,
  }),
};

async function load() {
  data ??= await loadFlatMap();
  window.__world ??= [...(await import('/src/store/worldStore.ts')).useWorldStore.getState().provinces.values()].filter((p) => !p.isSea && p.centroid).map((p) => ({ id: p.id, name: p.name, c: p.centroid }));
}

/** Centre the camera on a province and dolly until it is about `width` px across. */
export async function frame(name, width = 520) {
  await load();
  const prov = window.__world.find((p) => p.name === name), cam = window.__globe.cam;
  const [x, y, z] = spherifyPoint(prov.c[0], prov.c[1], 1);
  const wait = () => new Promise((r) => setTimeout(r, 900));
  let lo = 0.0005, hi = 1.5, got = 0;
  for (let i = 0; i < 9; i++) {
    const alt = Math.sqrt(lo * hi);
    cam.flyTo(Math.atan2(x, z), Math.asin(y / Math.hypot(x, y, z)), 1 + alt);
    await wait();
    const p = shape(prov.id);
    got = p ? Math.max(p.w, p.h * 1.3) : 1e9;
    if (Math.abs(got - width) < width * 0.1) break;
    if (got > width) lo = alt; else hi = alt;
  }
  window.__pid = prov.id;
  return Math.round(got);
}

export async function show(kind) {
  await load();
  document.getElementById('fx-mock')?.remove();
  const host = document.querySelector('canvas').parentElement, W = host.clientWidth, H = host.clientHeight;
  const prov = window.__world.find((x) => x.id === window.__pid) ?? provinceAt(W * 0.56, H * 0.52), p = shape(prov.id);
  const q = scr(prov.c[0], prov.c[1]);
  const sc = SCENES[kind](p, q.x, q.y);
  const el = document.createElement('div');
  el.id = 'fx-mock';
  el.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:6';
  el.innerHTML = `<svg width="${W}" height="${H}"><defs><clipPath id="fxp"><path d="${p.d}"/></clipPath><pattern id="fxh" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V9" stroke="${INK}" stroke-width="2" opacity=".55"/></pattern></defs>
    <g clip-path="url(#fxp)">${sc.wash ?? `<path d="${p.d}" fill="${RED}" opacity="${sc.tint}"/>`}</g>
    <path d="${p.line}" fill="none" stroke="${kind === 'nuclear' ? INK : RED}" stroke-width="2.5" stroke-linecap="round"/>
    <g clip-path="url(#fxp)">${sc.art}</g>
    ${marker(sc.at[0], sc.at[1], kind, sc.fill)}${label(sc.at[0], sc.at[1] + 20, sc.text.replace('{P}', prov.name.toUpperCase()))}</svg>`;
  host.appendChild(el);
  return { province: prov.name, size: [Math.round(p.w), Math.round(p.h)] };
}
