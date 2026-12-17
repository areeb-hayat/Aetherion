/** Flag and insignia building blocks (docs/FLAGS_AND_FX_SPEC.md). Pure data and path
 *  strings: field layouts, patterns, emblems, motto and border options. The renderer
 *  lives in features/flags. Everything is drawn in code from straight-edged polygons. */

export const RATIOS = [
  { id: '1:2', w: 2, h: 1 }, { id: '2:3', w: 3, h: 2 }, { id: '3:5', w: 5, h: 3 }, { id: '5:8', w: 8, h: 5 }, { id: '1:1', w: 1, h: 1 },
] as const;
export type RatioId = (typeof RATIOS)[number]['id'];

/** A field layout draws coloured shapes in a w x h box. c = the flag's colour slots. */
export interface Shape { d: string; fill: number } // fill = colour slot index
export interface FieldDef { id: string; label: string; group: string; slots: number; shapes: (w: number, h: number) => Shape[] }

type P = [number, number];
const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
const pts = (a: P[]) => `M${a.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const ring = (cx: number, cy: number, r1: number, r2: number) => circle(cx, cy, r1) + circle(cx, cy, r2);

/** Two crossing arms (a cross) centred on the flag. */
const crossBand = (w: number, h: number, t: number, slot: number): Shape[] => [
  { d: rect(w / 2 - t / 2, 0, t, h), fill: slot }, { d: rect(0, h / 2 - t / 2, w, t), fill: slot },
];
/** The two diagonals of a saltire of thickness t (x or y run). */
const saltireD = (w: number, h: number, t: number): [string, string] => [
  pts([[0, 0], [t * 1.3, 0], [w, h - t], [w, h], [w - t * 1.3, h], [0, t]]),
  pts([[w, 0], [w, t], [t * 1.3, h], [0, h], [0, h - t], [w - t * 1.3, 0]]),
];
/** A chevron stripe pointing to the fly, starting at x. a = stripe, b = apex depth. */
const chevR = (_w: number, h: number, x: number, a: number, b: number) => pts([[x, 0], [x + a, 0], [x + a + b, h / 2], [x + a, h], [x, h], [x + b, h / 2]]);
/** A chevron stripe pointing to the hoist, ending at x. */
const chevL = (_w: number, h: number, x: number, a: number, b: number) => pts([[x, 0], [x - a, 0], [x - a - b, h / 2], [x - a, h], [x, h], [x - b, h / 2]]);

/** The part of the band y0 <= y - k*x <= y1 that lies inside the w x h box (a convex polygon). */
function bandPoly(w: number, h: number, k: number, y0: number, y1: number): string {
  const v = (x: number, y: number) => y - k * x;
  const out: P[] = [];
  const add = (x: number, y: number) => { if (x >= -1e-6 && x <= w + 1e-6 && y >= -1e-6 && y <= h + 1e-6) out.push([x, y]); };
  for (const [x, y] of [[0, 0], [w, 0], [w, h], [0, h]] as P[]) { const t = v(x, y); if (t >= y0 - 1e-6 && t <= y1 + 1e-6) add(x, y); }
  for (const b of [y0, y1]) {
    add(0, b); add(w, b + k * w);
    if (k !== 0) { add(-b / k, 0); add((h - b) / k, h); }
  }
  // dedupe and order around the centroid
  const uniq: P[] = [];
  for (const p of out) if (!uniq.some((q) => Math.abs(q[0] - p[0]) < 1e-4 && Math.abs(q[1] - p[1]) < 1e-4)) uniq.push(p);
  if (uniq.length < 3) return '';
  const cx = uniq.reduce((s, p) => s + p[0], 0) / uniq.length, cy = uniq.reduce((s, p) => s + p[1], 0) / uniq.length;
  uniq.sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  return pts(uniq);
}
const diag = (w: number, h: number, y0: number, y1: number) => bandPoly(w, h, h / w, y0, y1);
const anti = (w: number, h: number, y0: number, y1: number) => bandPoly(w, h, -h / w, y0, y1);

/** Horizontal zigzag band. */
function zigH(w: number, _h: number, yc: number, amp: number, thick: number, teeth: number): string {
  const top: P[] = [], bot: P[] = [], n = teeth * 2;
  for (let i = 0; i <= n; i++) { const x = (w * i) / n, y = yc + (i % 2 ? amp : -amp); top.push([x, y]); bot.push([x, y + thick]); }
  return pts([...top, ...bot.reverse()]);
}
/** Vertical zigzag band. */
function zigV(_w: number, h: number, xc: number, amp: number, thick: number, teeth: number): string {
  const a: P[] = [], b: P[] = [], n = teeth * 2;
  for (let i = 0; i <= n; i++) { const y = (h * i) / n, x = xc + (i % 2 ? amp : -amp); a.push([x, y]); b.push([x + thick, y]); }
  return pts([...a, ...b.reverse()]);
}

const hStripes = (n: number): FieldDef => ({
  id: `h${n}`, label: `${n} horizontal bands`, group: 'Stripes & bands', slots: Math.min(n, 3),
  shapes: (w, h) => Array.from({ length: n }, (_, i) => ({ d: rect(0, (h * i) / n, w, h / n + 0.5), fill: i % Math.min(n, 3) })),
});
const vStripes = (n: number): FieldDef => ({
  id: `v${n}`, label: `${n} vertical bands`, group: 'Stripes & bands', slots: Math.min(n, 3),
  shapes: (w, h) => Array.from({ length: n }, (_, i) => ({ d: rect((w * i) / n, 0, w / n + 0.5, h), fill: i % Math.min(n, 3) })),
});
const checksN = (id: string, label: string, cols: number): FieldDef => ({
  id, label, group: 'Quarters & divisions', slots: 2,
  shapes: (w, h) => {
    const rows = Math.max(2, Math.round((cols * h) / w));
    const o: Shape[] = [{ d: rect(0, 0, w, h), fill: 0 }];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if ((i + j) % 2) o.push({ d: rect((w * i) / cols, (h * j) / rows, w / cols + 0.4, h / rows + 0.4), fill: 1 });
    return o;
  },
});

export const FIELDS: FieldDef[] = [
  { id: 'plain', label: 'Plain', group: 'Plain', slots: 1, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }] },
  ...[2, 3, 4, 5, 6, 7, 8, 9].map(hStripes),
  ...[2, 3, 4, 5, 6, 7, 8, 9].map(vStripes),
  { id: 'h3wide', label: 'Wide centre band', group: 'Stripes & bands', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, h * 0.25, w, h * 0.5), fill: 1 }] },
  { id: 'h5wide', label: 'Two stripes, wide centre', group: 'Stripes & bands', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, 0, w, h * 0.16), fill: 1 }, { d: rect(0, h * 0.84, w, h * 0.16), fill: 1 }, { d: rect(0, h * 0.38, w, h * 0.24), fill: 2 }] },
  { id: 'h7wide', label: 'Seven bands, wide centre', group: 'Stripes & bands', slots: 3, shapes: (w, h) => { const u = h / 8, widths = [1, 1, 1, 2, 1, 1, 1]; let y = 0; const o: Shape[] = []; widths.forEach((n, i) => { o.push({ d: rect(0, y, w, u * n + 0.5), fill: i % 3 }); y += u * n; }); return o; } },
  { id: 'h2thin', label: 'Two bands, thin line', group: 'Stripes & bands', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, 0, w, h * 0.45), fill: 1 }, { d: rect(0, h * 0.55, w, h * 0.45), fill: 1 }, { d: rect(0, h * 0.47, w, h * 0.06), fill: 2 }] },
  { id: 'pale', label: 'Wide centre pale', group: 'Stripes & bands', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w * 0.25, 0, w * 0.5, h), fill: 1 }] },
  { id: 'pale2', label: 'Pale, fimbriated', group: 'Stripes & bands', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w * 0.22, 0, w * 0.56, h), fill: 1 }, { d: rect(w * 0.28, 0, w * 0.03, h), fill: 2 }, { d: rect(w * 0.69, 0, w * 0.03, h), fill: 2 }] },
  { id: 'hoistband', label: 'Hoist band', group: 'Stripes & bands', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, 0, w * 0.26, h), fill: 1 }, { d: rect(w * 0.26, 0, h * 0.05, h), fill: 2 }] },
  { id: 'flyband', label: 'Fly band', group: 'Stripes & bands', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w * 0.74, 0, w * 0.26, h), fill: 1 }, { d: rect(w * 0.74 - h * 0.05, 0, h * 0.05, h), fill: 2 }] },
  { id: 'chief', label: 'Chief', group: 'Stripes & bands', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, 0, w, h * 0.28), fill: 1 }, { d: rect(0, h * 0.28, w, h * 0.04), fill: 2 }] },
  { id: 'base', label: 'Base', group: 'Stripes & bands', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, h * 0.72, w, h * 0.28), fill: 1 }, { d: rect(0, h * 0.68, w, h * 0.04), fill: 2 }] },
  { id: 'chiefbase', label: 'Chief and base', group: 'Stripes & bands', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, 0, w, h * 0.24), fill: 1 }, { d: rect(0, h * 0.76, w, h * 0.24), fill: 1 }, { d: rect(0, h * 0.24, w, h * 0.04), fill: 2 }, { d: rect(0, h * 0.72, w, h * 0.04), fill: 2 }] },
  { id: 'cross', label: 'Cross', group: 'Crosses', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w * 0.4, 0, h * 0.2, h), fill: 1 }, { d: rect(0, h * 0.4, w, h * 0.2), fill: 1 }] },
  { id: 'crossfim', label: 'Fimbriated cross', group: 'Crosses', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, ...crossBand(w, h, h * 0.26, 1), ...crossBand(w, h, h * 0.14, 2)] },
  { id: 'crossnarrow', label: 'Thin cross', group: 'Crosses', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, ...crossBand(w, h, Math.min(w, h) * 0.08, 1)] },
  { id: 'cross2', label: 'Cross and disc', group: 'Crosses', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, ...crossBand(w, h, Math.min(w, h) * 0.2, 1), { d: circle(w / 2, h / 2, Math.min(w, h) * 0.14), fill: 2 }] },
  { id: 'nordic', label: 'Nordic cross', group: 'Crosses', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w * 0.28, 0, h * 0.2, h), fill: 1 }, { d: rect(0, h * 0.4, w, h * 0.2), fill: 1 }] },
  { id: 'nordic2', label: 'Nordic fimbriated', group: 'Crosses', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w * 0.26, 0, h * 0.28, h), fill: 1 }, { d: rect(0, h * 0.36, w, h * 0.28), fill: 1 }, { d: rect(w * 0.28 + h * 0.04, 0, h * 0.2 - h * 0.08 + h * 0.04, h), fill: 2 }, { d: rect(0, h * 0.4, w, h * 0.2), fill: 2 }] },
  { id: 'nordicthin', label: 'Nordic, thick fimbriation', group: 'Crosses', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w * 0.24, 0, h * 0.26, h), fill: 1 }, { d: rect(0, h * 0.37, w, h * 0.26), fill: 1 }, { d: rect(w * 0.24 + h * 0.05, 0, h * 0.16, h), fill: 2 }, { d: rect(0, h * 0.37 + h * 0.05, w, h * 0.16), fill: 2 }] },
  { id: 'saltire', label: 'Saltire', group: 'Crosses', slots: 2, shapes: (w, h) => { const t = h * 0.14; const [a, b] = saltireD(w, h, t); return [{ d: rect(0, 0, w, h), fill: 0 }, { d: a, fill: 1 }, { d: b, fill: 1 }]; } },
  { id: 'saltirefim', label: 'Fimbriated saltire', group: 'Crosses', slots: 3, shapes: (w, h) => { const [a1, b1] = saltireD(w, h, h * 0.24); const [a2, b2] = saltireD(w, h, h * 0.11); return [{ d: rect(0, 0, w, h), fill: 0 }, { d: a1, fill: 1 }, { d: b1, fill: 1 }, { d: a2, fill: 2 }, { d: b2, fill: 2 }]; } },
  { id: 'saltire2', label: 'Saltire and disc', group: 'Crosses', slots: 3, shapes: (w, h) => { const [a, b] = saltireD(w, h, h * 0.16); return [{ d: rect(0, 0, w, h), fill: 0 }, { d: a, fill: 1 }, { d: b, fill: 1 }, { d: circle(w / 2, h / 2, h * 0.17), fill: 2 }]; } },
  { id: 'xband', label: 'Cross bands', group: 'Crosses', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, h * 0.35, w, h * 0.3), fill: 1 }, { d: rect(w * 0.35, 0, w * 0.3, h), fill: 1 }, { d: rect(w * 0.42, 0, w * 0.16, h), fill: 2 }, { d: rect(0, h * 0.42, w, h * 0.16), fill: 2 }] },
  { id: 'canton', label: 'Canton', group: 'Canton & chevron', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, 0, w * 0.42, h * 0.55), fill: 1 }] },
  { id: 'cantonstripe', label: 'Band and canton', group: 'Canton & chevron', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, h * 0.36, w, h * 0.28), fill: 1 }, { d: rect(0, 0, w * 0.42, h * 0.54), fill: 2 }] },
  { id: 'cantoncross', label: 'Cross and canton', group: 'Canton & chevron', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, ...crossBand(w, h, h * 0.18, 1), { d: rect(0, 0, w * 0.4, h * 0.52), fill: 2 }] },
  { id: 'chevron', label: 'Chevron (hoist)', group: 'Canton & chevron', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[0, 0], [w * 0.45, h / 2], [0, h]]), fill: 1 }] },
  { id: 'chevron2', label: 'Two chevrons', group: 'Canton & chevron', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: chevR(w, h, 0, w * 0.17, w * 0.18), fill: 1 }, { d: chevR(w, h, w * 0.26, w * 0.17, w * 0.18), fill: 1 }] },
  { id: 'chevron3', label: 'Three chevrons', group: 'Canton & chevron', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, ...[0, 0.2, 0.4].map((x) => ({ d: chevR(w, h, w * x, w * 0.12, w * 0.16), fill: 1 }))] },
  { id: 'chevronfly', label: 'Chevron (fly)', group: 'Canton & chevron', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: chevL(w, h, w, w * 0.24, w * 0.24), fill: 1 }] },
  { id: 'chevronfim', label: 'Fimbriated chevron', group: 'Canton & chevron', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: chevR(w, h, 0, w * 0.28, w * 0.4), fill: 1 }, { d: chevR(w, h, 0, w * 0.14, w * 0.24), fill: 2 }] },
  { id: 'triangle', label: 'Hoist triangle', group: 'Canton & chevron', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h / 2), fill: 0 }, { d: rect(0, h / 2, w, h / 2), fill: 1 }, { d: pts([[0, 0], [w * 0.4, h / 2], [0, h]]), fill: 2 }] },
  { id: 'trianglefly', label: 'Fly triangle', group: 'Canton & chevron', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w, 0], [w * 0.58, h / 2], [w, h]]), fill: 1 }] },
  { id: 'trianglefim', label: 'Fimbriated hoist triangle', group: 'Canton & chevron', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[0, 0], [w * 0.52, h / 2], [0, h]]), fill: 1 }, { d: pts([[0, 0], [w * 0.4, h / 2], [0, h]]), fill: 2 }] },
  { id: 'bend', label: 'Bend', group: 'Diagonals', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[0, 0], [w * 0.3, 0], [w, h * 0.7], [w, h], [w * 0.7, h], [0, h * 0.3]]), fill: 1 }] },
  { id: 'bendsin', label: 'Bend sinister', group: 'Diagonals', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w, 0], [w * 0.7, 0], [0, h * 0.7], [0, h], [w * 0.3, h], [w, h * 0.3]]), fill: 1 }] },
  { id: 'bendfim', label: 'Fimbriated bend', group: 'Diagonals', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: diag(w, h, 0, h * 0.34), fill: 1 }, { d: diag(w, h, 0, h * 0.16), fill: 2 }] },
  { id: 'benddouble', label: 'Two bends', group: 'Diagonals', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: diag(w, h, 0, h * 0.16), fill: 1 }, { d: diag(w, h, h * 0.34, h * 0.5), fill: 1 }] },
  { id: 'bend3', label: 'Three bends', group: 'Diagonals', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: diag(w, h, 0, h * 0.14), fill: 1 }, { d: diag(w, h, h * 0.26, h * 0.4), fill: 1 }, { d: diag(w, h, h * 0.52, h * 0.66), fill: 1 }] },
  { id: 'bendsin3', label: 'Three bends sinister', group: 'Diagonals', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: anti(w, h, h * 0.17, h * 0.3), fill: 1 }, { d: anti(w, h, h * 0.44, h * 0.57), fill: 1 }, { d: anti(w, h, h * 0.71, h * 0.84), fill: 1 }] },
  { id: 'diagbands6', label: 'Six diagonal bands', group: 'Diagonals', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, ...Array.from({ length: 6 }, (_, i) => ({ d: diag(w, h, -h + (i * 2 * h) / 6, -h + ((i + 1) * 2 * h) / 6), fill: i % 2 ? 2 : 1 }))] },
  { id: 'fret', label: 'Diagonal lattice', group: 'Diagonals', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, ...[-0.5, 0, 0.5].map((c) => ({ d: diag(w, h, c * h - h * 0.045, c * h + h * 0.045), fill: 1 })), ...[0.5, 1, 1.5].map((c) => ({ d: anti(w, h, c * h - h * 0.045, c * h + h * 0.045), fill: 1 }))] },
  { id: 'crossbend', label: 'Cross and bend', group: 'Diagonals', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, ...crossBand(w, h, Math.min(w, h) * 0.2, 1), { d: diag(w, h, 0, h * 0.16), fill: 2 }] },
  { id: 'diag', label: 'Diagonal halves', group: 'Diagonals', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w, 0], [w, h], [0, h]]), fill: 1 }] },
  { id: 'diag3', label: 'Diagonal bands', group: 'Diagonals', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w * 0.5, 0], [w, 0], [w, h * 0.5], [w * 0.5, h], [0, h], [0, h * 0.5]]), fill: 1 }, { d: pts([[w, h * 0.5], [w, h], [w * 0.5, h]]), fill: 2 }] },
  { id: 'quarters', label: 'Quarters', group: 'Quarters & divisions', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w / 2, 0, w / 2, h / 2), fill: 1 }, { d: rect(0, h / 2, w / 2, h / 2), fill: 1 }] },
  { id: 'quartercross', label: 'Quarters and cross', group: 'Quarters & divisions', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w / 2, 0, w / 2, h / 2), fill: 1 }, { d: rect(0, h / 2, w / 2, h / 2), fill: 1 }, ...crossBand(w, h, Math.min(w, h) * 0.14, 2)] },
  { id: 'checks', label: 'Checkerboard', group: 'Quarters & divisions', slots: 2, shapes: (w, h) => { const n = 6, m = Math.max(2, Math.round((n * h) / w * 1)); const o: Shape[] = [{ d: rect(0, 0, w, h), fill: 0 }]; for (let i = 0; i < n; i++) for (let j = 0; j < Math.max(2, m + 2); j++) if ((i + j) % 2) o.push({ d: rect((w * i) / n, (h * j) / Math.max(2, m + 2), w / n, h / Math.max(2, m + 2)), fill: 1 }); return o; } },
  checksN('checkers4', 'Checks 4×4', 4),
  checksN('checkers8', 'Fine checks', 8),
  { id: 'fess', label: 'Per fess', group: 'Quarters & divisions', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, h / 2, w, h / 2), fill: 1 }] },
  { id: 'perpale', label: 'Per pale', group: 'Quarters & divisions', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w / 2, 0, w / 2, h), fill: 1 }] },
  { id: 'perchevron', label: 'Per chevron', group: 'Quarters & divisions', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[0, h], [w / 2, h * 0.35], [w, h]]), fill: 1 }] },
  { id: 'perchevronrev', label: 'Per chevron inverted', group: 'Quarters & divisions', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[0, 0], [w, 0], [w / 2, h * 0.62]]), fill: 1 }] },
  { id: 'perfesschevron', label: 'Per fess and chevron', group: 'Quarters & divisions', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, h / 2, w, h / 2), fill: 1 }, { d: pts([[0, h * 0.6], [w / 2, h * 0.3], [w, h * 0.6], [w, h * 0.76], [w / 2, h * 0.46], [0, h * 0.76]]), fill: 2 }] },
  { id: 'perpalechief', label: 'Per pale and chief', group: 'Quarters & divisions', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w / 2, 0, w / 2, h), fill: 1 }, { d: rect(0, 0, w, h * 0.26), fill: 2 }] },
  { id: 'bordure', label: 'Border', group: 'Borders', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 1 }, { d: rect(h * 0.1, h * 0.1, w - h * 0.2, h * 0.8), fill: 0 }] },
  { id: 'bordure2', label: 'Double border', group: 'Borders', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 2 }, { d: rect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88), fill: 1 }, { d: rect(h * 0.12, h * 0.12, w - h * 0.24, h * 0.76), fill: 0 }] },
  { id: 'bordurestripe', label: 'Border with inner line', group: 'Borders', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 1 }, { d: rect(h * 0.12, h * 0.12, w - h * 0.24, h * 0.76), fill: 0 }, { d: rect(h * 0.17, h * 0.17, w - h * 0.34, h * 0.66), fill: 2 }, { d: rect(h * 0.21, h * 0.21, w - h * 0.42, h * 0.58), fill: 0 }] },
  { id: 'orle', label: 'Orle (thin border)', group: 'Borders', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(h * 0.1, h * 0.1, w - h * 0.2, h * 0.8), fill: 1 }, { d: rect(h * 0.14, h * 0.14, w - h * 0.28, h * 0.72), fill: 0 }] },
  { id: 'corners', label: 'Border with corners', group: 'Borders', slots: 3, shapes: (w, h) => { const q = h * 0.1; return [{ d: rect(0, 0, w, h), fill: 1 }, { d: rect(q, q, w - 2 * q, h - 2 * q), fill: 0 }, { d: rect(0, 0, q, q), fill: 2 }, { d: rect(w - q, 0, q, q), fill: 2 }, { d: rect(0, h - q, q, q), fill: 2 }, { d: rect(w - q, h - q, q, q), fill: 2 }]; } },
  { id: 'frame', label: 'Inset line', group: 'Borders', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(h * 0.08, h * 0.08, w - h * 0.16, h * 0.84), fill: 1 }, { d: rect(h * 0.11, h * 0.11, w - h * 0.22, h * 0.78), fill: 0 }] },
  { id: 'pile', label: 'Pile', group: 'Shapes', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w * 0.25, 0], [w * 0.75, 0], [w / 2, h]]), fill: 1 }] },
  { id: 'pilebase', label: 'Pile from base', group: 'Shapes', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w / 2, h * 0.1], [w * 0.78, h], [w * 0.22, h]]), fill: 1 }] },
  { id: 'pilefim', label: 'Fimbriated pile from base', group: 'Shapes', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w / 2, h * 0.06], [w * 0.86, h], [w * 0.14, h]]), fill: 1 }, { d: pts([[w / 2, h * 0.34], [w * 0.68, h], [w * 0.32, h]]), fill: 2 }] },
  { id: 'sunburst', label: 'Sunburst', group: 'Shapes', slots: 2, shapes: (w, h) => { const o: Shape[] = [{ d: rect(0, 0, w, h), fill: 0 }], R = Math.hypot(w, h), n = 16; for (let i = 0; i < n; i += 2) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; o.push({ d: pts([[w / 2, h / 2], [w / 2 + R * Math.cos(a), h / 2 + R * Math.sin(a)], [w / 2 + R * Math.cos(b), h / 2 + R * Math.sin(b)]]), fill: 1 }); } return o; } },
  { id: 'sunburst24', label: 'Sunburst, 24 rays', group: 'Shapes', slots: 2, shapes: (w, h) => { const o: Shape[] = [{ d: rect(0, 0, w, h), fill: 0 }], R = Math.hypot(w, h), n = 24; for (let i = 0; i < n; i += 2) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; o.push({ d: pts([[w / 2, h / 2], [w / 2 + R * Math.cos(a), h / 2 + R * Math.sin(a)], [w / 2 + R * Math.cos(b), h / 2 + R * Math.sin(b)]]), fill: 1 }); } return o; } },
  { id: 'rayhoist', label: 'Rays from hoist', group: 'Shapes', slots: 2, shapes: (w, h) => { const o: Shape[] = [{ d: rect(0, 0, w, h), fill: 0 }], R = Math.hypot(w, h) * 1.5, n = 12; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 0.5) / n) * Math.PI * 2; o.push({ d: pts([[0, h / 2], [R * Math.cos(a), h / 2 + R * Math.sin(a)], [R * Math.cos(b), h / 2 + R * Math.sin(b)]]), fill: 1 }); } return o; } },
  { id: 'sunburstquarter', label: 'Corner rays', group: 'Shapes', slots: 2, shapes: (w, h) => { const o: Shape[] = [{ d: rect(0, 0, w, h), fill: 0 }], R = Math.hypot(w, h), n = 12; for (let i = 0; i < n; i += 2) { const a = (i / n) * (Math.PI / 2), b = ((i + 1) / n) * (Math.PI / 2); o.push({ d: pts([[0, 0], [R * Math.cos(a), R * Math.sin(a)], [R * Math.cos(b), R * Math.sin(b)]]), fill: 1 }); } return o; } },
  { id: 'gyron', label: 'Gyronny', group: 'Shapes', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w / 2, h / 2], [0, 0], [w / 2, 0]]), fill: 1 }, { d: pts([[w / 2, h / 2], [w, 0], [w, h / 2]]), fill: 1 }, { d: pts([[w / 2, h / 2], [w, h], [w / 2, h]]), fill: 1 }, { d: pts([[w / 2, h / 2], [0, h], [0, h / 2]]), fill: 1 }] },
  { id: 'disc', label: 'Disc', group: 'Shapes', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: circle(w / 2, h / 2, h * 0.3), fill: 1 }] },
  { id: 'discring', label: 'Rings', group: 'Shapes', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: circle(w / 2, h / 2, h * 0.34), fill: 1 }, { d: circle(w / 2, h / 2, h * 0.24), fill: 2 }, { d: circle(w / 2, h / 2, h * 0.12), fill: 1 }] },
  { id: 'disc2', label: 'Two discs', group: 'Shapes', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: circle(w * 0.27, h / 2, h * 0.23), fill: 1 }, { d: circle(w * 0.73, h / 2, h * 0.23), fill: 2 }] },
  { id: 'discstripe', label: 'Band and disc', group: 'Shapes', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, h * 0.32, w, h * 0.36), fill: 1 }, { d: circle(w / 2, h / 2, h * 0.24), fill: 2 }] },
  { id: 'hoistdisc', label: 'Offset disc', group: 'Shapes', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: circle(w * 0.4, h / 2, h * 0.3), fill: 1 }] },
  { id: 'diamond', label: 'Diamond', group: 'Shapes', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w / 2, h * 0.08], [w * 0.92, h / 2], [w / 2, h * 0.92], [w * 0.08, h / 2]]), fill: 1 }, { d: pts([[w / 2, h * 0.28], [w * 0.7, h / 2], [w / 2, h * 0.72], [w * 0.3, h / 2]]), fill: 2 }] },
  { id: 'lozenge', label: 'Lozenge', group: 'Shapes', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]), fill: 1 }, { d: pts([[w / 2, h * 0.2], [w * 0.78, h / 2], [w / 2, h * 0.8], [w * 0.22, h / 2]]), fill: 2 }] },
  { id: 'lozenges', label: 'Lozenge pattern', group: 'Shapes', slots: 3, shapes: (w, h) => { const o: Shape[] = [{ d: rect(0, 0, w, h), fill: 0 }], hw = w / 8, hh = h / 4, cols = Math.ceil(w / (2 * hw)) + 1; for (let j = 0; j < 4; j++) for (let i = 0; i <= cols; i++) { const cx = i * 2 * hw + (j % 2 ? hw : 0) - (j % 2 ? 0 : 0), cy = (j + 0.5) * hh; o.push({ d: pts([[cx, cy - hh], [cx + hw, cy], [cx, cy + hh], [cx - hw, cy]]), fill: (i + j) % 2 ? 2 : 1 }); } return o; } },
  { id: 'fessdancetty', label: 'Zigzag band', group: 'Shapes', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: zigH(w, h, h * 0.5, h * 0.09, h * 0.16, 5), fill: 1 }] },
  { id: 'paledancetty', label: 'Zigzag pale', group: 'Shapes', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: zigV(w, h, w * 0.5 - w * 0.06, h * 0.08, w * 0.12, 4), fill: 1 }] },
  { id: 'ladder', label: 'Stripe + hoist band', group: 'Stripes & bands', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h / 3), fill: 0 }, { d: rect(0, h / 3, w, h / 3), fill: 1 }, { d: rect(0, (2 * h) / 3, w, h / 3), fill: 0 }, { d: rect(0, 0, w * 0.22, h), fill: 2 }] },
];

export const FIELD_GROUPS = [...new Set(FIELDS.map((f) => f.group))];

/** Overlay patterns drawn over the field. */
export interface PatternDef { id: string; label: string }
export const PATTERNS: PatternDef[] = [
  { id: 'none', label: 'None' }, { id: 'stripes', label: 'Stripes' }, { id: 'dots', label: 'Dots' }, { id: 'diamonds', label: 'Diamonds' },
  { id: 'checks', label: 'Checks' }, { id: 'rays', label: 'Rays' }, { id: 'waves', label: 'Waves' }, { id: 'stars', label: 'Stars' }, { id: 'grid', label: 'Grid' },
  { id: 'stipple', label: 'Stippling' },
];

/** Emblems are drawn in a 100x100 box. Each layer paints with one of the emblem's colour slots:
 *  0 = body, 1 = detail, 2 = outline/stroke. `t` is an optional SVG transform (rotate/translate). */
export interface Layer { d: string; slot: 0 | 1 | 2; t?: string }
export interface EmblemDef { id: string; label: string; group: string; layers: Layer[] }

const star = (n: number, ri = 0.42, R = 46, cx = 50, cy = 52) => {
  const p: P[] = [];
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? R * ri : R, a = -Math.PI / 2 + (i * Math.PI) / n; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return pts(p);
};
const ngon = (n: number, R = 44, rot = -Math.PI / 2, cx = 50, cy = 50) => pts(Array.from({ length: n }, (_, i) => [cx + R * Math.cos(rot + (i * 2 * Math.PI) / n), cy + R * Math.sin(rot + (i * 2 * Math.PI) / n)] as P));
const sun = (rays: number) => {
  const p: Layer[] = [{ d: circle(50, 50, 22), slot: 0 }, { d: circle(50, 50, 13), slot: 1 }];
  const rays_ = Array.from({ length: rays }, (_, i) => { const a = (i / rays) * Math.PI * 2, w = (Math.PI / rays) * 0.5; return pts([[50 + 47 * Math.cos(a), 50 + 47 * Math.sin(a)], [50 + 26 * Math.cos(a + w), 50 + 26 * Math.sin(a + w)], [50 + 26 * Math.cos(a - w), 50 + 26 * Math.sin(a - w)]]); }).join('');
  return [{ d: rays_, slot: 0 as const }, ...p];
};

const cross = (arm: number, len: number, extra = '') => `M${50 - arm} ${50 - len}H${50 + arm}V${50 - arm}H${50 + len}V${50 + arm}H${50 + arm}V${50 + len}H${50 - arm}V${50 + arm}H${50 - len}V${50 - arm}H${50 - arm}Z${extra}`;
const rot4 = (d: string, slot: Layer['slot']): Layer[] => [0, 90, 180, 270].map((a) => ({ d, slot, t: a ? `rotate(${a} 50 50)` : undefined }));
const starRing = (count: number, R: number, r: number, n = 5, ri = 0.42, cy = 50, start = -Math.PI / 2) =>
  Array.from({ length: count }, (_, i) => star(n, ri, r, 50 + R * Math.cos(start + (i * 2 * Math.PI) / count), cy + R * Math.sin(start + (i * 2 * Math.PI) / count))).join('');
/** A pointed leaf shape centred at cx, cy, pointing along angle (degrees). */
const leaf = (cx: number, cy: number, len: number, wid: number, angle: number) => {
  const a = (angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const raw: P[] = [[len / 2, 0], [len / 6, wid / 2], [-len / 6, wid / 2], [-len / 2, 0], [-len / 6, -wid / 2], [len / 6, -wid / 2]];
  return pts(raw.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c] as P));
};

/** 5x7 block letters and digits, drawn from square cells so corners stay sharp. */
const GLYPHS: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};
/** A glyph as one path of square cells, centred in the 100x100 emblem box. */
function glyph(ch: string, cell = 10, x0 = 50 - 2.5 * cell, y0 = 50 - 3.5 * cell): string {
  const g = GLYPHS[ch];
  if (!g) return '';
  let d = '';
  g.forEach((row, r) => { for (let c = 0; c < 5; c++) if (row[c] === '1') d += rect(x0 + c * cell, y0 + r * cell, cell + 0.05, cell + 0.05); });
  return d;
}
const letterEmblem = (ch: string): EmblemDef => ({
  id: `letter${ch}`, label: `Letter ${ch}`, group: 'Letters',
  layers: [{ d: glyph(ch, 10, 28, 18), slot: 0 }, { d: glyph(ch, 10, 25, 15), slot: 1 }].reverse() as Layer[],
});

export const EMBLEMS: EmblemDef[] = [
  // stars
  ...[3, 4, 5, 6, 7, 8, 10, 12, 16, 24].map((n): EmblemDef => ({ id: `star${n}`, label: `${n}-point star`, group: 'Stars', layers: [{ d: star(n, n <= 5 ? 0.4 : 0.6), slot: 0 }, { d: star(n, n <= 5 ? 0.4 : 0.6, 22), slot: 1 }] })),
  { id: 'starring', label: 'Star in ring', group: 'Stars', layers: [{ d: circle(50, 50, 46), slot: 0 }, { d: circle(50, 50, 38), slot: 1 }, { d: star(5, 0.4, 28, 50, 52), slot: 0 }] },
  // celestial
  { id: 'crescent', label: 'Crescent', group: 'Celestial', layers: [{ d: 'M62 10A42 42 0 1 0 62 90A34 34 0 1 1 62 10Z', slot: 0 }] },
  { id: 'crescentstar', label: 'Crescent and star', group: 'Celestial', layers: [{ d: 'M52 12A38 38 0 1 0 52 88A31 31 0 1 1 52 12Z', slot: 0 }, { d: star(5, 0.4, 16, 70, 52), slot: 1 }] },
  ...[8, 12, 16, 24, 32].map((n): EmblemDef => ({ id: `sun${n}`, label: `Sun, ${n} rays`, group: 'Celestial', layers: sun(n) })),
  { id: 'moonface', label: 'Full moon', group: 'Celestial', layers: [{ d: circle(50, 50, 40), slot: 0 }, { d: circle(40, 42, 6), slot: 1 }, { d: circle(60, 58, 9), slot: 1 }] },
  // geometric
  { id: 'disc', label: 'Disc', group: 'Shapes', layers: [{ d: circle(50, 50, 42), slot: 0 }] },
  { id: 'ring', label: 'Ring', group: 'Shapes', layers: [{ d: circle(50, 50, 44), slot: 0 }, { d: circle(50, 50, 30), slot: 1 }] },
  { id: 'target', label: 'Target', group: 'Shapes', layers: [{ d: circle(50, 50, 44), slot: 0 }, { d: circle(50, 50, 32), slot: 1 }, { d: circle(50, 50, 20), slot: 0 }, { d: circle(50, 50, 9), slot: 1 }] },
  { id: 'diamond', label: 'Diamond', group: 'Shapes', layers: [{ d: pts([[50, 6], [94, 50], [50, 94], [6, 50]]), slot: 0 }, { d: pts([[50, 28], [72, 50], [50, 72], [28, 50]]), slot: 1 }] },
  { id: 'triangle', label: 'Triangle', group: 'Shapes', layers: [{ d: pts([[50, 8], [94, 88], [6, 88]]), slot: 0 }, { d: pts([[50, 36], [72, 76], [28, 76]]), slot: 1 }] },
  { id: 'square', label: 'Square', group: 'Shapes', layers: [{ d: rect(10, 10, 80, 80), slot: 0 }, { d: rect(30, 30, 40, 40), slot: 1 }] },
  { id: 'hexagon', label: 'Hexagon', group: 'Shapes', layers: [{ d: ngon(6), slot: 0 }, { d: ngon(6, 24), slot: 1 }] },
  { id: 'octagon', label: 'Octagon', group: 'Shapes', layers: [{ d: ngon(8, 46, -Math.PI / 8), slot: 0 }, { d: ngon(8, 28, -Math.PI / 8), slot: 1 }] },
  { id: 'pentagon', label: 'Pentagon', group: 'Shapes', layers: [{ d: ngon(5), slot: 0 }, { d: ngon(5, 24), slot: 1 }] },
  // crosses
  { id: 'crossgreek', label: 'Greek cross', group: 'Crosses', layers: [{ d: cross(13, 44), slot: 0 }, { d: cross(5, 36), slot: 1 }] },
  { id: 'crosslatin', label: 'Latin cross', group: 'Crosses', layers: [{ d: 'M40 6H60V34H88V54H60V94H40V54H12V34H40Z', slot: 0 }, { d: 'M46 14H54V40H80V48H54V86H46V48H20V40H46Z', slot: 1 }] },
  { id: 'crosspattee', label: 'Cross pattée', group: 'Crosses', layers: [{ d: 'M38 6H62L56 40L94 38V62L56 60L62 94H38L44 60L6 62V38L44 40Z', slot: 0 }] },
  { id: 'crossmaltese', label: 'Maltese cross', group: 'Crosses', layers: [{ d: 'M50 50L30 6H70ZM50 50L94 30V70ZM50 50L70 94H30ZM50 50L6 70V30Z', slot: 0 }, { d: circle(50, 50, 8), slot: 1 }] },
  { id: 'crosssaltire', label: 'Saltire', group: 'Crosses', layers: [{ d: 'M14 6L50 42L86 6L94 14L58 50L94 86L86 94L50 58L14 94L6 86L42 50L6 14Z', slot: 0 }] },
  { id: 'crossquad', label: 'Cross and quarters', group: 'Crosses', layers: [{ d: rect(8, 8, 84, 84), slot: 0 }, { d: cross(9, 42), slot: 1 }] },
  // heraldry / state
  { id: 'shield', label: 'Shield', group: 'Heraldry', layers: [{ d: 'M14 8H86V52C86 74 70 88 50 96C30 88 14 74 14 52Z', slot: 0 }, { d: 'M24 16H76V52C76 68 64 79 50 86C36 79 24 68 24 52Z', slot: 1 }] },
  { id: 'shieldcross', label: 'Shield with cross', group: 'Heraldry', layers: [{ d: 'M14 8H86V52C86 74 70 88 50 96C30 88 14 74 14 52Z', slot: 0 }, { d: 'M44 16H56V36H78V48H56V84H44V48H22V36H44Z', slot: 1 }] },
  { id: 'crown', label: 'Crown', group: 'Heraldry', layers: [{ d: 'M8 78L14 28L34 52L50 18L66 52L86 28L92 78Z', slot: 0 }, { d: rect(8, 78, 84, 12), slot: 1 }, { d: circle(14, 24, 5) + circle(50, 14, 5) + circle(86, 24, 5), slot: 1 }] },
  { id: 'tower', label: 'Tower', group: 'Heraldry', layers: [{ d: 'M24 90V30H32V22H40V30H46V22H54V30H60V22H68V30H76V90Z', slot: 0 }, { d: 'M44 90V62A6 6 0 0 1 56 62V90Z', slot: 1 }] },
  { id: 'gate', label: 'Gate', group: 'Heraldry', layers: [{ d: 'M10 90V40A40 40 0 0 1 90 40V90Z', slot: 0 }, { d: 'M32 90V52A18 18 0 0 1 68 52V90Z', slot: 1 }] },
  { id: 'banner', label: 'Banner', group: 'Heraldry', layers: [{ d: 'M18 8H82V92L50 74L18 92Z', slot: 0 }, { d: 'M28 18H72V76L50 64L28 76Z', slot: 1 }] },
  // arms
  { id: 'sword', label: 'Sword', group: 'Arms', layers: [{ d: 'M46 6H54V62H46Z', slot: 0 }, { d: 'M30 62H70V70H30Z', slot: 0 }, { d: 'M46 70H54V90H46Z', slot: 0 }, { d: 'M48 12H52V58H48Z', slot: 1 }] },
  { id: 'swords', label: 'Crossed swords', group: 'Arms', layers: [{ d: 'M18 8L26 8L88 74L82 80ZM82 8L74 8L12 74L18 80Z', slot: 0 }, { d: 'M10 76L24 90M90 76L76 90', slot: 2 }] },
  { id: 'spear', label: 'Spear', group: 'Arms', layers: [{ d: 'M48 4L58 22H52V96H48V22H42Z', slot: 0 }] },
  { id: 'arrow', label: 'Arrow', group: 'Arms', layers: [{ d: 'M50 6L72 36H58V94H42V36H28Z', slot: 0 }] },
  { id: 'anchor', label: 'Anchor', group: 'Arms', layers: [{ d: 'M46 10H54V24H66V32H54V76C72 74 80 62 80 52H72L86 38L96 52H88C86 74 68 88 50 88C32 88 14 74 12 52H4L14 38L28 52H20C20 62 28 74 46 76V32H34V24H46Z', slot: 0 }, { d: circle(50, 12, 7), slot: 1 }] },
  { id: 'gear', label: 'Gear', group: 'Arms', layers: [{ d: ngon(12, 46, 0), slot: 0 }, { d: circle(50, 50, 28), slot: 1 }, { d: circle(50, 50, 12), slot: 0 }] },
  { id: 'wings', label: 'Wings', group: 'Arms', layers: [{ d: 'M50 54C40 40 24 30 4 32C10 52 26 66 50 70ZM50 54C60 40 76 30 96 32C90 52 74 66 50 70Z', slot: 0 }, { d: 'M50 54L50 82', slot: 2 }] },
  // nature
  { id: 'wheat', label: 'Wheat', group: 'Nature', layers: [{ d: 'M48 94V16H52V94Z', slot: 1 }, { d: 'M50 6C44 14 44 22 50 28C56 22 56 14 50 6ZM50 28C42 34 42 44 50 50C58 44 58 34 50 28ZM50 50C42 56 42 66 50 72C58 66 58 56 50 50Z', slot: 0 }] },
  { id: 'laurel', label: 'Laurel wreath', group: 'Nature', layers: [{ d: 'M50 92C20 86 6 56 14 24C26 34 30 46 32 58C34 70 40 82 50 92ZM50 92C80 86 94 56 86 24C74 34 70 46 68 58C66 70 60 82 50 92Z', slot: 0 }] },
  { id: 'leaf', label: 'Leaf', group: 'Nature', layers: [{ d: 'M14 86C10 40 40 10 88 12C90 60 60 90 14 86Z', slot: 0 }, { d: 'M16 84L70 30', slot: 2 }] },
  { id: 'tree', label: 'Tree', group: 'Nature', layers: [{ d: 'M46 94V62H54V94Z', slot: 1 }, { d: circle(50, 40, 30) + circle(30, 58, 20) + circle(70, 58, 20), slot: 0 }] },
  { id: 'palm', label: 'Palm', group: 'Nature', layers: [{ d: 'M48 94L46 40H54L52 94Z', slot: 1 }, { d: 'M50 38C30 22 14 28 8 40C24 34 38 36 50 40ZM50 38C70 22 86 28 92 40C76 34 62 36 50 40ZM50 38C40 16 28 10 14 14C30 18 40 26 50 38ZM50 38C60 16 72 10 86 14C70 18 60 26 50 38Z', slot: 0 }] },
  { id: 'mountain', label: 'Mountain', group: 'Nature', layers: [{ d: 'M4 88L38 24L56 56L68 38L96 88Z', slot: 0 }, { d: 'M38 24L28 44L38 40L46 46Z', slot: 1 }] },
  { id: 'waves', label: 'Waves', group: 'Nature', layers: [{ d: 'M4 34C18 22 30 46 50 34C70 22 82 46 96 34V44C82 56 70 32 50 44C30 56 18 32 4 44Z', slot: 0 }, { d: 'M4 58C18 46 30 70 50 58C70 46 82 70 96 58V68C82 80 70 56 50 68C30 80 18 56 4 68Z', slot: 0 }] },
  { id: 'flame', label: 'Flame', group: 'Nature', layers: [{ d: 'M50 6C60 26 84 40 78 66C74 84 62 94 50 94C36 94 22 84 22 66C22 50 36 46 38 30C44 36 46 24 50 6Z', slot: 0 }, { d: 'M50 44C56 56 66 62 62 76C60 84 56 88 50 88C42 88 36 82 38 72C40 62 48 60 50 44Z', slot: 1 }] },
  // animals
  { id: 'eagle', label: 'Eagle (simple)', group: 'Animals', layers: [{ d: 'M50 12C44 12 42 20 44 26L14 20C20 40 34 50 46 52L42 82L50 94L58 82L54 52C66 50 80 40 86 20L56 26C58 20 56 12 50 12Z', slot: 0 }, { d: circle(47, 20, 2), slot: 1 }] },
  { id: 'lion', label: 'Lion head', group: 'Animals', layers: [{ d: ngon(14, 46, 0), slot: 0 }, { d: circle(50, 52, 26), slot: 1 }, { d: circle(41, 46, 4) + circle(59, 46, 4), slot: 0 }, { d: 'M44 62H56L50 72Z', slot: 0 }] },
  { id: 'wolf', label: 'Wolf head', group: 'Animals', layers: [{ d: 'M14 12L36 30H64L86 12L82 54L58 90H42L18 54Z', slot: 0 }, { d: circle(40, 46, 4) + circle(60, 46, 4), slot: 1 }, { d: 'M44 72H56L50 82Z', slot: 1 }] },
  { id: 'horse', label: 'Horse head', group: 'Animals', layers: [{ d: 'M30 94L34 56L22 36L36 10L54 20L74 18L86 44L66 52L62 94Z', slot: 0 }, { d: circle(58, 32, 3), slot: 1 }] },
  { id: 'bear', label: 'Bear head', group: 'Animals', layers: [{ d: circle(22, 22, 14) + circle(78, 22, 14) + circle(50, 54, 36), slot: 0 }, { d: circle(50, 66, 14), slot: 1 }, { d: circle(38, 46, 4) + circle(62, 46, 4), slot: 1 }] },
  // tools
  { id: 'hammer', label: 'Hammer and bar', group: 'Tools', layers: [{ d: 'M18 12H70V36H60V90H40V36H18Z', slot: 0 }] },
  { id: 'key', label: 'Key', group: 'Tools', layers: [{ d: circle(32, 32, 24) + 'M44 46L90 92H78L74 88L70 92H62V84H54L36 66Z', slot: 0 }, { d: circle(32, 32, 10), slot: 1 }] },
  { id: 'book', label: 'Open book', group: 'Tools', layers: [{ d: 'M6 24C26 16 40 20 50 30C60 20 74 16 94 24V82C74 74 60 78 50 88C40 78 26 74 6 82Z', slot: 0 }, { d: 'M50 30V88', slot: 2 }] },
  { id: 'torch', label: 'Torch', group: 'Tools', layers: [{ d: 'M42 46H58L54 94H46Z', slot: 1 }, { d: 'M50 6C58 20 74 30 68 46H32C28 32 44 24 50 6Z', slot: 0 }] },
  // stars (all point counts 3-24, plus rings and sparkles)
  ...[9, 11, 14, 18, 20, 22].map((n): EmblemDef => ({ id: `star${n}`, label: `${n}-point star`, group: 'Stars', layers: [{ d: star(n, 0.6), slot: 0 }, { d: star(n, 0.6, 22), slot: 1 }] })),
  { id: 'star4spark', label: 'Four-point sparkle', group: 'Stars', layers: [{ d: star(4, 0.2, 46, 50, 50), slot: 0 }, { d: star(4, 0.3, 20, 50, 50), slot: 1 }] },
  { id: 'star8spark', label: 'Eight-point sparkle', group: 'Stars', layers: [{ d: star(8, 0.28, 46, 50, 50), slot: 0 }, { d: star(8, 0.4, 22, 50, 50), slot: 1 }] },
  { id: 'compass8', label: 'Compass star, 8 points', group: 'Stars', layers: [{ d: pts(Array.from({ length: 16 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 8, r = i % 4 === 0 ? 46 : i % 2 === 0 ? 30 : 10; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)] as P; })), slot: 0 }, { d: circle(50, 50, 10), slot: 1 }] },
  { id: 'compass16', label: 'Compass star, 16 points', group: 'Stars', layers: [{ d: pts(Array.from({ length: 32 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 16, r = i % 8 === 0 ? 46 : i % 4 === 0 ? 36 : i % 2 === 0 ? 26 : 9; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)] as P; })), slot: 0 }, { d: circle(50, 50, 9), slot: 1 }] },
  { id: 'stars3', label: 'Three stars', group: 'Stars', layers: [{ d: star(5, 0.4, 17, 50, 24) + star(5, 0.4, 17, 26, 68) + star(5, 0.4, 17, 74, 68), slot: 0 }] },
  { id: 'starsrow', label: 'Row of three stars', group: 'Stars', layers: [{ d: star(5, 0.4, 15, 20, 50) + star(5, 0.4, 15, 50, 50) + star(5, 0.4, 15, 80, 50), slot: 0 }] },
  { id: 'starring8', label: 'Ring of eight stars', group: 'Stars', layers: [{ d: starRing(8, 32, 11), slot: 0 }, { d: star(5, 0.4, 18, 50, 50), slot: 1 }] },
  { id: 'starcrown', label: 'Arch of stars', group: 'Stars', layers: [{ d: star(5, 0.4, 11, 20, 64) + star(5, 0.4, 11, 35, 44) + star(5, 0.4, 12, 50, 36) + star(5, 0.4, 11, 65, 44) + star(5, 0.4, 11, 80, 64), slot: 0 }] },
  // celestial: every sun ray count from 6 to 32, plus horizons, moons and a comet
  ...[6, 10, 14, 18, 20, 28, 30].map((n): EmblemDef => ({ id: `sun${n}`, label: `Sun, ${n} rays`, group: 'Celestial', layers: sun(n) })),
  { id: 'sunsimple', label: 'Sun disc', group: 'Celestial', layers: [{ d: circle(50, 50, 30), slot: 0 }, { d: ring(50, 50, 42, 35), slot: 1 }] },
  { id: 'sunrise', label: 'Sunrise', group: 'Celestial', layers: [
    { d: pts([[24, 68], [38, 46], [62, 46], [76, 68]]), slot: 0 },
    { d: pts([[50, 8], [57, 30], [43, 30]]), slot: 1 }, { d: pts([[20, 24], [34, 38], [27, 44]]), slot: 1 }, { d: pts([[80, 24], [66, 38], [73, 44]]), slot: 1 },
    { d: rect(4, 66, 92, 7), slot: 1 },
  ] },
  { id: 'sunset', label: 'Sunset over water', group: 'Celestial', layers: [{ d: pts([[16, 54], [32, 26], [68, 26], [84, 54]]), slot: 0 }, { d: rect(4, 52, 92, 7), slot: 1 }, { d: rect(14, 66, 72, 5), slot: 1 }, { d: rect(24, 77, 52, 5), slot: 1 }, { d: rect(34, 88, 32, 5), slot: 1 }] },
  { id: 'eclipse', label: 'Eclipse', group: 'Celestial', layers: [{ d: ring(50, 50, 42, 33), slot: 0 }, { d: circle(50, 50, 24), slot: 1 }] },
  { id: 'moon', label: 'Thin crescent', group: 'Celestial', layers: [{ d: circle(50, 50, 40), slot: 0 }, { d: circle(63, 47, 36), slot: 1 }] },
  { id: 'moonphase', label: 'Half moon', group: 'Celestial', layers: [{ d: circle(50, 50, 40), slot: 0 }, { d: 'M50 10A40 40 0 0 1 50 90Z', slot: 1 }] },
  { id: 'comet', label: 'Comet', group: 'Celestial', layers: [{ d: pts([[70, 14], [16, 44], [8, 58], [26, 56], [74, 30]]), slot: 1 }, { d: circle(70, 24, 14), slot: 0 }, { d: star(4, 0.25, 12, 28, 72), slot: 0 }] },
  // shapes
  { id: 'heptagon', label: 'Heptagon', group: 'Shapes', layers: [{ d: ngon(7, 46), slot: 0 }, { d: ngon(7, 26), slot: 1 }] },
  { id: 'nonagon', label: 'Nonagon', group: 'Shapes', layers: [{ d: ngon(9, 46), slot: 0 }, { d: ngon(9, 26), slot: 1 }] },
  { id: 'decagon', label: 'Decagon', group: 'Shapes', layers: [{ d: ngon(10, 46), slot: 0 }, { d: ngon(10, 26), slot: 1 }] },
  { id: 'dodecagon', label: 'Dodecagon', group: 'Shapes', layers: [{ d: ngon(12, 46), slot: 0 }, { d: ngon(12, 26), slot: 1 }] },
  { id: 'plus', label: 'Plus', group: 'Shapes', layers: [{ d: 'M38 8H62V38H92V62H62V92H38V62H8V38H38Z', slot: 0 }, { d: 'M44 16H56V44H84V56H56V84H44V56H16V44H44Z', slot: 1 }] },
  { id: 'bars3', label: 'Three bars', group: 'Shapes', layers: [{ d: rect(8, 12, 84, 18), slot: 0 }, { d: rect(8, 41, 84, 18), slot: 1 }, { d: rect(8, 70, 84, 18), slot: 0 }] },
  { id: 'chevronup', label: 'Chevron', group: 'Shapes', layers: [{ d: 'M10 74L50 34L90 74V92L50 52L10 92Z', slot: 0 }, { d: 'M10 46L50 6L90 46V64L50 24L10 64Z', slot: 1 }] },
  { id: 'cubic', label: 'Cube', group: 'Shapes', layers: [{ d: pts([[50, 8], [90, 30], [50, 52], [10, 30]]), slot: 1 }, { d: pts([[10, 30], [50, 52], [50, 94], [10, 72]]), slot: 0 }, { d: pts([[90, 30], [50, 52], [50, 94], [90, 72]]), slot: 0 }] },
  { id: 'pyramid', label: 'Pyramid', group: 'Shapes', layers: [{ d: pts([[50, 8], [96, 86], [50, 94]]), slot: 0 }, { d: pts([[50, 8], [4, 86], [50, 94]]), slot: 1 }] },
  { id: 'parallelogram', label: 'Parallelogram', group: 'Shapes', layers: [{ d: pts([[28, 20], [94, 20], [72, 80], [6, 80]]), slot: 0 }, { d: pts([[36, 32], [80, 32], [64, 68], [20, 68]]), slot: 1 }] },
  { id: 'trapezoid', label: 'Trapezoid', group: 'Shapes', layers: [{ d: pts([[26, 12], [74, 12], [94, 88], [6, 88]]), slot: 0 }, { d: pts([[34, 28], [66, 28], [78, 72], [22, 72]]), slot: 1 }] },
  { id: 'grid', label: 'Grid', group: 'Shapes', layers: [{ d: rect(12, 12, 76, 76) + rect(19, 19, 62, 62), slot: 0 }, { d: rect(24, 24, 52, 7) + rect(24, 46.5, 52, 7) + rect(24, 69, 52, 7) + rect(24, 24, 7, 52) + rect(46.5, 24, 7, 52) + rect(69, 24, 7, 52), slot: 1 }] },
  { id: 'spiral', label: 'Square spiral', group: 'Shapes', layers: [{ d: 'M18 14H86V86H18V36H64V64H40V50H52', slot: 2 }] },
  { id: 'dots9', label: 'Nine squares', group: 'Shapes', layers: [{ d: [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => rect(14 + i * 26, 14 + j * 26, 18, 18))).join(''), slot: 0 }] },
  { id: 'ringdots', label: 'Ring of diamonds', group: 'Shapes', layers: [{ d: Array.from({ length: 8 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 4, cx = 50 + 34 * Math.cos(a), cy = 50 + 34 * Math.sin(a); return pts([[cx, cy - 9], [cx + 9, cy], [cx, cy + 9], [cx - 9, cy]]); }).join(''), slot: 0 }, { d: circle(50, 50, 10), slot: 1 }] },
  { id: 'steps', label: 'Steps', group: 'Shapes', layers: [{ d: pts([[6, 94], [6, 72], [27, 72], [27, 50], [48, 50], [48, 28], [69, 28], [69, 6], [94, 6], [94, 94]]), slot: 0 }, { d: pts([[20, 88], [20, 78], [41, 78], [41, 56], [62, 56], [62, 34], [83, 34], [83, 88]]), slot: 1 }] },
  { id: 'concentric', label: 'Concentric squares', group: 'Shapes', layers: [{ d: rect(8, 8, 84, 84) + rect(20, 20, 60, 60), slot: 0 }, { d: rect(32, 32, 36, 36), slot: 1 }] },
  // crosses (more forms)
  { id: 'crosslet', label: 'Crosslet', group: 'Crosses', layers: [{ d: cross(9, 42), slot: 0 }, { d: rect(30, 10, 40, 7) + rect(30, 83, 40, 7) + rect(10, 30, 7, 40) + rect(83, 30, 7, 40), slot: 1 }] },
  { id: 'crosspotence', label: 'Cross potence', group: 'Crosses', layers: [{ d: cross(9, 42), slot: 0 }, { d: rect(26, 6, 48, 8) + rect(26, 86, 48, 8) + rect(6, 26, 8, 48) + rect(86, 26, 8, 48), slot: 1 }] },
  { id: 'crossbottony', label: 'Cross bottony', group: 'Crosses', layers: [{ d: cross(8, 38), slot: 0 }, { d: [[50, 4], [41, 14], [59, 14], [50, 96], [41, 86], [59, 86], [4, 50], [14, 41], [14, 59], [96, 50], [86, 41], [86, 59]].map(([cx, cy]) => pts([[cx, cy - 7], [cx + 7, cy], [cx, cy + 7], [cx - 7, cy]])).join(''), slot: 1 }] },
  { id: 'crossfleury', label: 'Cross fleury', group: 'Crosses', layers: rot4('M44 48H56L58 16L68 6L54 12L50 2L46 12L32 6L42 16Z', 0) },
  { id: 'crossmoline', label: 'Cross moline', group: 'Crosses', layers: rot4('M46 48H54L56 16L68 4L50 18L32 4L44 16Z', 0) },
  { id: 'crosserminee', label: 'Cross erminée', group: 'Crosses', layers: [{ d: cross(10, 42), slot: 0 }, { d: rect(43, 20, 14, 10) + rect(43, 70, 14, 10) + rect(20, 43, 10, 14) + rect(70, 43, 10, 14), slot: 1 }] },
  { id: 'crosscouped', label: 'Cross couped', group: 'Crosses', layers: [{ d: cross(7, 36), slot: 0 }, { d: cross(3, 20), slot: 1 }] },
  { id: 'crosslorraine', label: 'Cross of Lorraine', group: 'Crosses', layers: [{ d: rect(44, 6, 12, 88) + rect(20, 26, 60, 11) + rect(20, 54, 60, 11), slot: 0 }, { d: rect(48, 16, 4, 70) + rect(28, 30, 44, 3) + rect(28, 58, 44, 3), slot: 1 }] },
  { id: 'crosspatriarch', label: 'Patriarchal cross', group: 'Crosses', layers: [{ d: rect(45, 4, 10, 90) + rect(30, 22, 40, 9) + rect(36, 46, 28, 9), slot: 0 }, { d: rect(48, 12, 4, 74), slot: 1 }] },
  { id: 'crossjerusalem', label: 'Jerusalem cross', group: 'Crosses', layers: [{ d: cross(9, 40), slot: 0 }, { d: [[27, 27], [73, 27], [27, 73], [73, 73]].map(([cx, cy]) => rect(cx - 3, cy - 11, 6, 22) + rect(cx - 11, cy - 3, 22, 6)).join(''), slot: 1 }] },
  { id: 'crossiron', label: 'Iron cross', group: 'Crosses', layers: [{ d: 'M42 6H58L54 38H94V62H54L58 94H42L46 62H6V38H46Z', slot: 0 }, { d: 'M45 23H55L52.5 43H77V57H52.5L55 77H45L47.5 57H23V43H47.5Z', slot: 1 }] },
  { id: 'crossceltic', label: 'Celtic cross', group: 'Crosses', layers: [{ d: ring(50, 50, 42, 31), slot: 1 }, { d: cross(9, 44), slot: 0 }] },
  { id: 'crosspatonce', label: 'Cross patonce', group: 'Crosses', layers: rot4('M46 50H54L60 20L74 6L56 14L50 4L44 14L26 6L40 20Z', 0) },
  // heraldry (shields, crowns, state seats)
  { id: 'shieldheater', label: 'Heater shield', group: 'Heraldry', layers: [{ d: pts([[14, 10], [86, 10], [86, 50], [74, 72], [50, 92], [26, 72], [14, 50]]), slot: 0 }, { d: pts([[24, 18], [76, 18], [76, 48], [66, 64], [50, 78], [34, 64], [24, 48]]), slot: 1 }] },
  { id: 'shieldspanish', label: 'Spanish shield', group: 'Heraldry', layers: [{ d: pts([[14, 10], [86, 10], [86, 62], [80, 76], [68, 86], [50, 92], [32, 86], [20, 76], [14, 62]]), slot: 0 }, { d: pts([[24, 18], [76, 18], [76, 60], [70, 70], [50, 82], [30, 70], [24, 60]]), slot: 1 }] },
  { id: 'shieldfrench', label: 'French shield', group: 'Heraldry', layers: [{ d: pts([[26, 8], [74, 8], [92, 26], [92, 74], [74, 92], [26, 92], [8, 74], [8, 26]]), slot: 0 }, { d: pts([[32, 18], [68, 18], [82, 32], [82, 68], [68, 82], [32, 82], [18, 68], [18, 32]]), slot: 1 }] },
  { id: 'shieldchief', label: 'Shield with chief', group: 'Heraldry', layers: [{ d: pts([[14, 10], [86, 10], [86, 50], [74, 72], [50, 92], [26, 72], [14, 50]]), slot: 0 }, { d: rect(14, 10, 72, 24), slot: 1 }] },
  { id: 'shieldchevron', label: 'Shield with chevron', group: 'Heraldry', layers: [{ d: pts([[14, 10], [86, 10], [86, 50], [74, 72], [50, 92], [26, 72], [14, 50]]), slot: 0 }, { d: pts([[18, 64], [50, 40], [82, 64], [82, 76], [50, 52], [18, 76]]), slot: 1 }] },
  { id: 'shieldquarter', label: 'Shield quartered', group: 'Heraldry', layers: [{ d: pts([[14, 10], [86, 10], [86, 50], [74, 72], [50, 92], [26, 72], [14, 50]]), slot: 0 }, { d: rect(14, 10, 36, 38), slot: 1 }, { d: pts([[50, 50], [86, 50], [74, 72], [50, 92]]), slot: 1 }] },
  { id: 'crown2', label: 'Pointed crown', group: 'Heraldry', layers: [{ d: pts([[10, 80], [6, 34], [28, 56], [38, 16], [50, 46], [62, 16], [72, 56], [94, 34], [90, 80]]), slot: 0 }, { d: rect(10, 80, 80, 12), slot: 1 }, { d: circle(6, 30, 4) + circle(38, 12, 4) + circle(62, 12, 4) + circle(94, 30, 4), slot: 1 }] },
  { id: 'coronet', label: 'Coronet', group: 'Heraldry', layers: [{ d: pts([[14, 82], [10, 48], [28, 64], [38, 38], [50, 60], [62, 38], [72, 64], [90, 48], [86, 82]]), slot: 0 }, { d: rect(14, 82, 72, 8), slot: 1 }, { d: circle(10, 44, 4) + circle(38, 34, 4) + circle(62, 34, 4) + circle(90, 44, 4), slot: 1 }] },
  { id: 'wreath', label: 'Wreath', group: 'Heraldry', layers: [{ d: Array.from({ length: 10 }, (_, i) => { const a = (i * 36 - 90) * Math.PI / 180; return leaf(50 + 33 * Math.cos(a), 50 + 33 * Math.sin(a), 26, 14, i * 36); }).join(''), slot: 0 }, { d: Array.from({ length: 10 }, (_, i) => { const a = (i * 36 - 72) * Math.PI / 180; return leaf(50 + 22 * Math.cos(a), 50 + 22 * Math.sin(a), 18, 9, i * 36 + 18); }).join(''), slot: 1 }] },
  { id: 'castle', label: 'Castle', group: 'Heraldry', layers: [{ d: pts([[6, 92], [6, 44], [16, 44], [16, 52], [24, 52], [24, 44], [34, 44], [34, 52], [42, 52], [42, 58], [58, 58], [58, 52], [66, 52], [66, 44], [76, 44], [76, 52], [84, 52], [84, 44], [94, 44], [94, 92]]), slot: 0 }, { d: 'M42 92V70L50 62L58 70V92Z', slot: 1 }, { d: rect(14, 62, 8, 12) + rect(78, 62, 8, 12), slot: 1 }] },
  { id: 'gate2', label: 'Fortress gate', group: 'Heraldry', layers: [{ d: pts([[10, 92], [10, 42], [28, 16], [72, 16], [90, 42], [90, 92]]), slot: 0 }, { d: pts([[30, 92], [30, 46], [50, 28], [70, 46], [70, 92]]), slot: 1 }, { d: rect(38, 34, 4, 58) + rect(58, 34, 4, 58) + rect(30, 50, 40, 4) + rect(30, 68, 40, 4), slot: 0 }] },
  { id: 'sceptre', label: 'Sceptre', group: 'Heraldry', layers: [{ d: rect(46, 20, 8, 70), slot: 0 }, { d: circle(50, 16, 10) + rect(40, 42, 20, 6) + rect(38, 84, 24, 8), slot: 1 }] },
  { id: 'orb', label: 'Sovereign orb', group: 'Heraldry', layers: [{ d: circle(50, 58, 30), slot: 0 }, { d: pts([[21, 56], [79, 56], [77, 64], [23, 64]]) + rect(46, 4, 8, 26) + rect(38, 12, 24, 8), slot: 1 }] },
  { id: 'throne', label: 'Throne', group: 'Heraldry', layers: [{ d: pts([[26, 92], [26, 52], [18, 38], [30, 10], [44, 30], [50, 14], [56, 30], [70, 10], [82, 38], [74, 52], [74, 92]]), slot: 0 }, { d: rect(34, 58, 32, 22), slot: 1 }] },
  { id: 'standard', label: 'Standard', group: 'Heraldry', layers: [{ d: rect(24, 6, 6, 88), slot: 1 }, { d: pts([[30, 10], [88, 10], [76, 30], [88, 50], [30, 50]]), slot: 0 }, { d: pts([[38, 18], [74, 18], [68, 30], [74, 42], [38, 42]]), slot: 1 }] },
  { id: 'mitre', label: 'Mitre', group: 'Heraldry', layers: [{ d: pts([[50, 6], [70, 28], [74, 62], [62, 86], [38, 86], [26, 62], [30, 28]]), slot: 0 }, { d: pts([[30, 56], [70, 56], [71, 64], [29, 64]]) + rect(46, 12, 8, 42), slot: 1 }] },
  { id: 'pavilion', label: 'Pavilion', group: 'Heraldry', layers: [{ d: pts([[50, 8], [94, 88], [6, 88]]), slot: 0 }, { d: pts([[50, 36], [66, 88], [34, 88]]), slot: 1 }] },
  { id: 'palace', label: 'Palace', group: 'Heraldry', layers: [{ d: pts([[8, 46], [50, 14], [92, 46]]), slot: 1 }, { d: rect(16, 46, 10, 38) + rect(34, 46, 10, 38) + rect(56, 46, 10, 38) + rect(74, 46, 10, 38), slot: 0 }, { d: rect(8, 84, 84, 8), slot: 1 }] },
  // arms (weapons and war machines)
  { id: 'dagger', label: 'Dagger', group: 'Arms', layers: [{ d: pts([[50, 4], [57, 18], [57, 58], [43, 58], [43, 18]]), slot: 0 }, { d: rect(30, 58, 40, 7) + rect(46, 65, 8, 22) + pts([[50, 86], [57, 93], [50, 99], [43, 93]]), slot: 1 }] },
  { id: 'sabre', label: 'Sabre', group: 'Arms', layers: [{ d: pts([[52, 4], [62, 8], [58, 40], [48, 56], [40, 56], [46, 38]]), slot: 0 }, { d: rect(30, 56, 40, 7) + rect(46, 63, 8, 26) + rect(38, 84, 24, 6), slot: 1 }] },
  { id: 'axe', label: 'Axe', group: 'Arms', layers: [{ d: rect(46, 12, 8, 84), slot: 1 }, { d: pts([[54, 16], [92, 6], [88, 44], [54, 40]]), slot: 0 }, { d: pts([[46, 20], [26, 14], [30, 38], [46, 36]]), slot: 0 }] },
  { id: 'battleaxe', label: 'Battle axe', group: 'Arms', layers: [{ d: rect(46, 12, 8, 84), slot: 1 }, { d: pts([[44, 14], [10, 4], [16, 46], [44, 40]]), slot: 0 }, { d: pts([[56, 14], [90, 4], [84, 46], [56, 40]]), slot: 0 }, { d: pts([[50, 2], [56, 16], [44, 16]]), slot: 0 }] },
  { id: 'halberd', label: 'Halberd', group: 'Arms', layers: [{ d: rect(47, 10, 6, 86), slot: 1 }, { d: pts([[50, 2], [56, 20], [44, 20]]), slot: 0 }, { d: pts([[53, 16], [88, 14], [84, 40], [53, 42]]), slot: 0 }, { d: pts([[47, 44], [24, 54], [47, 58]]), slot: 0 }] },
  { id: 'mace', label: 'Mace', group: 'Arms', layers: [{ d: rect(46, 48, 8, 48), slot: 1 }, { d: star(8, 0.58, 24, 50, 34), slot: 0 }, { d: circle(50, 34, 10), slot: 1 }] },
  { id: 'warhammer', label: 'War hammer', group: 'Arms', layers: [{ d: rect(46, 34, 8, 62), slot: 1 }, { d: rect(16, 12, 68, 28), slot: 0 }, { d: rect(26, 20, 48, 12), slot: 1 }] },
  { id: 'bow', label: 'Bow and arrow', group: 'Arms', layers: [{ d: pts([[72, 6], [56, 20], [46, 50], [56, 80], [72, 94], [62, 94], [42, 78], [36, 50], [42, 22], [62, 6]]), slot: 0 }, { d: pts([[72, 8], [74, 12], [50, 50], [74, 88], [72, 92], [48, 50]]) + rect(24, 48, 52, 4) + pts([[86, 50], [70, 42], [70, 58]]), slot: 1 }] },
  { id: 'crossbow', label: 'Crossbow', group: 'Arms', layers: [{ d: pts([[12, 20], [20, 20], [34, 36], [66, 36], [80, 20], [88, 20], [72, 50], [28, 50]]), slot: 0 }, { d: rect(46, 8, 8, 84) + pts([[54, 58], [68, 62], [54, 70]]), slot: 1 }] },
  { id: 'cannon', label: 'Cannon', group: 'Arms', layers: [{ d: pts([[22, 26], [78, 14], [82, 36], [28, 46]]), slot: 0 }, { d: circle(38, 70, 18) + circle(76, 62, 11), slot: 1 }, { d: circle(38, 70, 7) + circle(76, 62, 4), slot: 0 }] },
  { id: 'rifle', label: 'Rifle', group: 'Arms', layers: [{ d: rect(47, 6, 6, 62), slot: 0 }, { d: pts([[45, 68], [55, 68], [64, 94], [50, 90], [38, 94]]) + rect(37, 60, 10, 5), slot: 1 }] },
  { id: 'tank', label: 'Tank', group: 'Arms', layers: [{ d: pts([[10, 60], [84, 60], [94, 72], [8, 72]]) + pts([[32, 42], [66, 42], [72, 60], [28, 60]]), slot: 0 }, { d: rect(64, 46, 32, 5) + rect(6, 72, 88, 14), slot: 1 }, { d: circle(24, 79, 5) + circle(44, 79, 5) + circle(64, 79, 5) + circle(84, 79, 5), slot: 0 }] },
  { id: 'missile', label: 'Missile', group: 'Arms', layers: [{ d: pts([[42, 54], [22, 82], [42, 76]]) + pts([[58, 54], [78, 82], [58, 76]]), slot: 0 }, { d: pts([[50, 2], [60, 20], [58, 68], [42, 68], [40, 20]]), slot: 0 }, { d: pts([[50, 2], [58, 16], [42, 16]]) + pts([[45, 70], [55, 70], [50, 96]]), slot: 1 }] },
  { id: 'bomb', label: 'Bomb', group: 'Arms', layers: [{ d: circle(48, 52, 28), slot: 0 }, { d: rect(40, 18, 16, 8) + pts([[60, 28], [84, 10], [78, 34]]) + rect(46, 10, 4, 8), slot: 1 }] },
  { id: 'trident', label: 'Trident', group: 'Arms', layers: [{ d: pts([[50, 4], [56, 32], [44, 32]]) + pts([[20, 8], [28, 8], [34, 34], [24, 36]]) + pts([[80, 8], [72, 8], [66, 34], [76, 36]]) + pts([[24, 34], [76, 34], [68, 48], [32, 48]]), slot: 0 }, { d: rect(47, 46, 6, 50), slot: 1 }] },
  { id: 'helmet', label: 'Helmet', group: 'Arms', layers: [{ d: pts([[24, 88], [22, 46], [34, 22], [50, 10], [66, 22], [78, 46], [76, 88]]), slot: 0 }, { d: rect(34, 42, 32, 7) + rect(50, 16, 4, 44) + rect(34, 60, 10, 4) + rect(56, 60, 10, 4), slot: 1 }] },
  { id: 'shieldsword', label: 'Shield and sword', group: 'Arms', layers: [{ d: pts([[20, 14], [80, 14], [80, 52], [50, 84], [20, 52]]), slot: 0 }, { d: pts([[50, 2], [56, 10], [56, 60], [44, 60], [44, 10]]) + rect(34, 60, 32, 6) + rect(47, 66, 6, 22), slot: 1 }] },
  { id: 'catapult', label: 'Catapult', group: 'Arms', layers: [{ d: pts([[10, 86], [90, 86], [82, 72], [18, 72]]) + pts([[70, 72], [28, 14], [36, 10], [78, 68]]), slot: 0 }, { d: rect(20, 8, 18, 14) + circle(26, 86, 8) + circle(74, 86, 8), slot: 1 }] },
  // nature (plants, land and weather)
  { id: 'oakleaf', label: 'Oak leaf', group: 'Nature', layers: [{ d: pts([[50, 6], [64, 20], [80, 16], [78, 34], [92, 44], [80, 58], [86, 76], [66, 74], [50, 94], [34, 74], [14, 76], [20, 58], [8, 44], [22, 34], [20, 16], [36, 20]]), slot: 0 }, { d: 'M50 16V86M50 40L30 28M50 40L70 28M50 60L26 52M50 60L74 52', slot: 2 }] },
  { id: 'pine', label: 'Pine', group: 'Nature', layers: [{ d: pts([[50, 8], [68, 36], [58, 36], [76, 60], [62, 60], [82, 84], [18, 84], [38, 60], [24, 60], [42, 36], [32, 36]]), slot: 0 }, { d: rect(46, 84, 8, 12), slot: 1 }] },
  { id: 'rose', label: 'Rose', group: 'Nature', layers: [{ d: circle(50, 42, 30), slot: 0 }, { d: ngon(5, 22, -Math.PI / 2, 50, 42), slot: 1 }, { d: circle(50, 42, 8), slot: 0 }, { d: pts([[46, 70], [54, 70], [50, 96]]), slot: 1 }, { d: pts([[52, 78], [78, 70], [68, 88]]), slot: 0 }, { d: pts([[48, 78], [22, 70], [32, 88]]), slot: 0 }] },
  { id: 'tulip', label: 'Tulip', group: 'Nature', layers: [{ d: pts([[30, 12], [42, 30], [50, 14], [58, 30], [70, 12], [74, 44], [50, 62], [26, 44]]), slot: 0 }, { d: rect(47, 60, 6, 36), slot: 1 }, { d: pts([[50, 74], [78, 62], [70, 82]]), slot: 1 }, { d: pts([[50, 74], [22, 62], [30, 82]]), slot: 1 }] },
  { id: 'clover', label: 'Clover', group: 'Nature', layers: [{ d: circle(38, 34, 20) + circle(62, 34, 20) + circle(50, 56, 20), slot: 0 }, { d: rect(47, 62, 6, 32) + pts([[50, 82], [76, 74], [66, 90]]), slot: 1 }] },
  { id: 'mountain2', label: 'Twin peaks', group: 'Nature', layers: [{ d: pts([[4, 88], [34, 30], [54, 62], [70, 38], [96, 88]]), slot: 0 }, { d: pts([[34, 30], [24, 48], [34, 44], [42, 50]]), slot: 1 }, { d: pts([[70, 38], [62, 52], [70, 50], [78, 54]]), slot: 1 }] },
  { id: 'island', label: 'Island', group: 'Nature', layers: [{ d: pts([[20, 62], [38, 44], [56, 48], [64, 62]]), slot: 1 }, { d: pts([[6, 70], [26, 62], [50, 66], [76, 60], [94, 70], [72, 78], [36, 80]]), slot: 0 }, { d: rect(10, 86, 80, 4), slot: 1 }] },
  { id: 'snowflake', label: 'Snowflake', group: 'Nature', layers: rot4('M46 4H54V24L68 12L76 20L54 42V50H46V42L24 20L32 12L46 24Z', 0) },
  { id: 'rain', label: 'Rain cloud', group: 'Nature', layers: [{ d: pts([[22, 46], [30, 28], [46, 24], [58, 12], [76, 22], [88, 38], [82, 52], [22, 52]]), slot: 0 }, { d: rect(24, 62, 5, 14) + rect(38, 70, 5, 14) + rect(52, 62, 5, 14) + rect(66, 70, 5, 14) + rect(78, 60, 5, 14), slot: 1 }] },
  { id: 'horizon', label: 'Horizon', group: 'Nature', layers: [{ d: pts([[26, 66], [34, 50], [66, 50], [74, 66]]), slot: 0 }, { d: rect(8, 66, 84, 5) + rect(18, 78, 64, 4) + rect(30, 88, 40, 3), slot: 1 }] },
  // animals
  { id: 'raven', label: 'Raven', group: 'Animals', layers: [{ d: pts([[6, 60], [26, 44], [46, 34], [62, 16], [72, 30], [86, 34], [92, 40], [74, 44], [64, 60], [48, 74], [26, 74], [10, 84]]), slot: 0 }, { d: circle(72, 33, 2.5), slot: 1 }] },
  { id: 'dove', label: 'Dove', group: 'Animals', layers: [{ d: pts([[14, 50], [36, 42], [58, 20], [70, 6], [72, 34], [88, 44], [94, 50], [74, 54], [60, 66], [44, 78], [30, 64], [12, 72]]), slot: 0 }, { d: pts([[48, 76], [36, 86], [54, 82]]), slot: 1 }] },
  { id: 'serpent', label: 'Serpent', group: 'Animals', layers: [{ d: 'M20 24C40 6 70 18 62 36C56 48 34 46 34 58C34 70 58 72 72 62L84 72L68 82C46 90 18 80 20 60C22 42 46 40 48 32C50 24 36 22 28 32Z', slot: 0 }, { d: circle(28, 26, 3), slot: 1 }] },
  { id: 'fish', label: 'Fish', group: 'Animals', layers: [{ d: pts([[8, 50], [34, 30], [62, 34], [78, 50], [62, 66], [34, 70]]) + pts([[76, 50], [94, 32], [90, 50], [94, 68]]), slot: 0 }, { d: pts([[40, 34], [50, 18], [58, 34]]), slot: 1 }, { d: circle(28, 46, 3), slot: 1 }] },
  { id: 'dragon', label: 'Dragon', group: 'Animals', layers: [{ d: pts([[8, 70], [24, 46], [44, 36], [62, 22], [74, 10], [78, 28], [94, 38], [82, 46], [72, 62], [54, 74], [34, 84], [16, 86]]), slot: 0 }, { d: pts([[38, 34], [48, 12], [56, 28]]) + pts([[58, 26], [72, 6], [74, 24]]), slot: 1 }, { d: circle(74, 34, 2.5), slot: 1 }] },
  { id: 'boar', label: 'Boar head', group: 'Animals', layers: [{ d: pts([[14, 20], [34, 30], [66, 30], [86, 20], [84, 52], [66, 80], [50, 94], [34, 80], [16, 52]]), slot: 0 }, { d: pts([[20, 62], [34, 72], [30, 56]]) + pts([[80, 62], [66, 72], [70, 56]]), slot: 1 }, { d: circle(38, 46, 3) + circle(62, 46, 3), slot: 1 }] },
  { id: 'owl', label: 'Owl', group: 'Animals', layers: [{ d: pts([[16, 24], [28, 12], [36, 24], [64, 24], [72, 12], [84, 24], [88, 56], [66, 88], [34, 88], [12, 56]]), slot: 0 }, { d: circle(34, 44, 12) + circle(66, 44, 12), slot: 1 }, { d: circle(34, 44, 4) + circle(66, 44, 4), slot: 0 }, { d: pts([[50, 52], [56, 64], [44, 64]]), slot: 1 }] },
  { id: 'stag', label: 'Stag head', group: 'Animals', layers: [{ d: pts([[34, 94], [36, 58], [24, 40], [40, 46], [50, 30], [60, 46], [76, 40], [64, 58], [66, 94]]), slot: 0 }, { d: 'M38 42L16 30L10 12M22 26L26 10M62 42L84 30L90 12M78 26L74 10', slot: 1 }] },
  { id: 'whale', label: 'Whale', group: 'Animals', layers: [{ d: pts([[8, 58], [28, 40], [58, 38], [76, 48], [86, 42], [94, 28], [96, 50], [84, 62], [60, 74], [28, 74]]), slot: 0 }, { d: rect(22, 86, 60, 4), slot: 1 }] },
  // tools and craft
  { id: 'anvil', label: 'Anvil', group: 'Tools', layers: [{ d: pts([[8, 28], [92, 28], [92, 44], [58, 48], [54, 62], [76, 76], [76, 88], [24, 88], [24, 76], [46, 62], [42, 48], [8, 44]]), slot: 0 }, { d: rect(34, 34, 32, 6), slot: 1 }] },
  { id: 'pickaxe', label: 'Pickaxe', group: 'Tools', layers: [{ d: pts([[12, 20], [24, 8], [88, 72], [76, 84]]), slot: 1 }, { d: pts([[8, 40], [12, 18], [34, 8], [60, 14], [42, 22], [26, 34]]), slot: 0 }] },
  { id: 'quill', label: 'Quill', group: 'Tools', layers: [{ d: pts([[86, 8], [70, 44], [40, 70], [14, 88], [26, 68], [50, 40]]), slot: 0 }, { d: 'M82 14L18 84', slot: 2 }] },
  { id: 'scroll', label: 'Scroll', group: 'Tools', layers: [{ d: rect(20, 16, 60, 68) + circle(20, 16, 8) + circle(80, 16, 8) + circle(20, 84, 8) + circle(80, 84, 8), slot: 0 }, { d: rect(32, 32, 36, 4) + rect(32, 46, 36, 4) + rect(32, 60, 24, 4), slot: 1 }] },
  { id: 'lantern', label: 'Lantern', group: 'Tools', layers: [{ d: rect(32, 32, 36, 48), slot: 0 }, { d: rect(38, 40, 24, 32), slot: 1 }, { d: 'M28 32L50 8L72 32ZM26 80H74V90H26Z', slot: 0 }] },
  { id: 'scales', label: 'Scales of justice', group: 'Tools', layers: [{ d: rect(47, 14, 6, 70) + rect(20, 32, 60, 5) + rect(30, 84, 40, 8), slot: 0 }, { d: pts([[8, 38], [32, 38], [26, 58], [14, 58]]) + pts([[68, 38], [92, 38], [86, 58], [74, 58]]), slot: 1 }] },
  { id: 'telescope', label: 'Telescope', group: 'Tools', layers: [{ d: pts([[10, 42], [74, 20], [82, 38], [18, 60]]), slot: 0 }, { d: pts([[66, 22], [90, 14], [94, 30], [70, 38]]) + rect(36, 56, 6, 36) + rect(18, 86, 42, 6), slot: 1 }] },
  { id: 'wheel', label: 'Wheel', group: 'Tools', layers: [{ d: ring(50, 50, 44, 34), slot: 0 }, { d: 'M46 10H54V90H46ZM10 46H90V54H10ZM18 22L26 16L82 78L74 84ZM82 22L74 16L18 78L26 84Z', slot: 1 }, { d: circle(50, 50, 11), slot: 0 }] },
  { id: 'ship', label: 'Ship', group: 'Tools', layers: [{ d: pts([[40, 6], [44, 56], [14, 56]]) + pts([[50, 10], [54, 56], [86, 56]]) + pts([[8, 62], [92, 62], [78, 84], [22, 84]]), slot: 0 }, { d: rect(6, 90, 88, 4), slot: 1 }] },
  { id: 'lighthouse', label: 'Lighthouse', group: 'Tools', layers: [{ d: pts([[36, 88], [42, 30], [58, 30], [64, 88]]), slot: 0 }, { d: rect(38, 16, 24, 14) + pts([[50, 12], [56, 2], [44, 2]]) + rect(26, 88, 48, 6), slot: 1 }] },
  // maps and navigation
  { id: 'globe', label: 'Globe', group: 'Maps', layers: [{ d: ring(50, 50, 42, 34), slot: 0 }, { d: 'M8 50H92M50 8V92', slot: 2 }, { d: 'M50 8C26 26 26 74 50 92M50 8C74 26 74 74 50 92', slot: 2 }] },
  { id: 'hemisphere', label: 'Hemispheres', group: 'Maps', layers: [{ d: ring(28, 50, 24, 18) + ring(72, 50, 24, 18), slot: 0 }, { d: 'M28 26V74M72 26V74M4 50H52M48 50H96', slot: 2 }] },
  { id: 'mappin', label: 'Map pin', group: 'Maps', layers: [{ d: pts([[50, 94], [22, 50], [26, 28], [38, 14], [50, 10], [62, 14], [74, 28], [78, 50]]), slot: 0 }, { d: circle(50, 38, 12), slot: 1 }] },
  { id: 'route', label: 'Route', group: 'Maps', layers: [{ d: 'M16 80L36 60L56 70L84 20', slot: 2 }, { d: circle(16, 80, 8) + circle(84, 20, 8), slot: 0 }, { d: circle(36, 60, 5) + circle(56, 70, 5), slot: 1 }] },
  { id: 'atlasgrid', label: 'Map grid', group: 'Maps', layers: [{ d: rect(10, 16, 80, 68) + rect(16, 22, 68, 56), slot: 0 }, { d: rect(36, 22, 5, 56) + rect(58, 22, 5, 56) + rect(16, 38, 68, 5) + rect(16, 56, 68, 5), slot: 1 }] },
  { id: 'mountainrange', label: 'Mountain range', group: 'Maps', layers: [{ d: pts([[4, 80], [22, 46], [36, 64], [54, 30], [72, 60], [84, 44], [96, 80]]), slot: 0 }, { d: pts([[54, 30], [46, 46], [54, 44], [60, 48]]) + pts([[22, 46], [16, 58], [22, 56], [28, 60]]), slot: 1 }] },
  { id: 'meridian', label: 'Crossed meridians', group: 'Maps', layers: [{ d: ring(50, 50, 42, 30), slot: 0 }, { d: 'M50 4V96M8 50H92', slot: 2 }] },
  { id: 'chart', label: 'Sea chart', group: 'Maps', layers: [{ d: pts([[10, 24], [34, 14], [66, 24], [90, 14], [90, 74], [66, 86], [34, 76], [10, 86]]), slot: 0 }, { d: 'M34 14V76M66 24V86', slot: 2 }, { d: pts([[46, 40], [58, 54], [46, 62]]), slot: 1 }] },
  // letters and digits
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').map(letterEmblem),
  // insignia (rank marks, echelon and unit badges)
  ...[1, 2, 3, 4, 5, 6].map((n): EmblemDef => ({ id: `chev${n}`, label: n === 1 ? 'One chevron' : `${n} chevrons`, group: 'Insignia', layers: Array.from({ length: n }, (_, i) => { const y = 12 + i * (80 / Math.max(n, 4)); return { d: pts([[50, y], [92, y + 22], [92, y + 36], [50, y + 15], [8, y + 36], [8, y + 22]]), slot: 0 as const }; }) })),
  { id: 'rockers3', label: 'Three rockers', group: 'Insignia', layers: [{ d: 'M10 34C10 78 34 92 50 92C66 92 90 78 90 34H78C78 62 64 80 50 80C36 80 22 62 22 34ZM10 50H22M78 50H90', slot: 0 }, { d: rect(50, 8, 8, 16) + rect(38, 14, 32, 8), slot: 1 }] },
  { id: 'pips', label: 'Two pips', group: 'Insignia', layers: [{ d: rect(26, 14, 48, 20) + rect(26, 48, 48, 20) + rect(26, 80, 48, 8), slot: 0 }] },
  { id: 'bars3rank', label: 'Three bars', group: 'Insignia', layers: [{ d: rect(10, 20, 80, 14) + rect(10, 44, 80, 14) + rect(10, 68, 80, 14), slot: 0 }] },
  { id: 'rock1', label: 'Single rocker', group: 'Insignia', layers: [{ d: pts([[8, 24], [22, 24], [22, 66], [34, 78], [66, 78], [78, 66], [78, 24], [92, 24], [92, 66], [74, 90], [26, 90], [8, 66]]), slot: 0 }] },
  { id: 'echelonI', label: 'Echelon I', group: 'Insignia', layers: [{ d: rect(44, 8, 12, 84), slot: 0 }, { d: rect(26, 8, 48, 12) + rect(26, 80, 48, 12), slot: 1 }] },
  { id: 'echelonII', label: 'Echelon II', group: 'Insignia', layers: [{ d: rect(26, 8, 12, 84) + rect(62, 8, 12, 84), slot: 0 }, { d: rect(10, 8, 80, 12) + rect(10, 80, 80, 12), slot: 1 }] },
  { id: 'echelonIII', label: 'Echelon III', group: 'Insignia', layers: [{ d: rect(14, 8, 12, 84) + rect(44, 8, 12, 84) + rect(74, 8, 12, 84), slot: 0 }, { d: rect(4, 8, 92, 12) + rect(4, 80, 92, 12), slot: 1 }] },
  { id: 'echelonX', label: 'Echelon X', group: 'Insignia', layers: [{ d: 'M14 12L26 12L86 74L86 88L74 88L14 26ZM86 12L74 12L14 74L14 88L26 88L86 26Z', slot: 0 }] },
  { id: 'echelonXX', label: 'Echelon XX', group: 'Insignia', layers: [{ d: 'M6 14L16 14L46 46L46 14H56V86H46V56L16 86H6L36 50ZM94 14L84 14L54 46V14H44V86H54V56L84 86H94L64 50Z', slot: 0 }] },
  { id: 'roundel2', label: 'Roundel', group: 'Insignia', layers: [{ d: circle(50, 50, 44), slot: 0 }, { d: circle(50, 50, 32), slot: 1 }, { d: circle(50, 50, 18), slot: 0 }] },
  { id: 'lozengebadge', label: 'Lozenge badge', group: 'Insignia', layers: [{ d: pts([[50, 6], [94, 50], [50, 94], [6, 50]]), slot: 0 }, { d: pts([[50, 24], [76, 50], [50, 76], [24, 50]]), slot: 1 }] },
  { id: 'shieldstar', label: 'Shield and star', group: 'Insignia', layers: [{ d: pts([[14, 10], [86, 10], [86, 50], [74, 72], [50, 92], [26, 72], [14, 50]]), slot: 0 }, { d: star(5, 0.4, 22, 50, 46), slot: 1 }] },
  { id: 'silhouette', label: 'Soldier silhouette', group: 'Insignia', layers: [{ d: circle(50, 18, 12) + pts([[34, 34], [66, 34], [72, 58], [62, 58], [60, 92], [40, 92], [38, 58], [28, 58]]), slot: 0 }, { d: pts([[66, 44], [92, 20], [96, 24], [70, 50]]), slot: 1 }] },
  // NEW_EMBLEMS_4
];

export const EMBLEM_GROUPS = [...new Set(EMBLEMS.map((e) => e.group))];

export const MAX_EMBLEMS = 8;

export interface EmblemPlacement {
  id: string; // EmblemDef id
  x: number; y: number; // 0..1 of the flag box
  size: number; // fraction of flag height
  rot: number; // degrees
  mirror: boolean;
  colors: [string, string, string]; // body, detail, outline
  outline: number; // outline width in emblem units, 0 = none
  shadow: boolean;
  repeat: 'one' | 'row3' | 'ring6' | 'grid2x2';
}

/** Motto / text on the flag. Fonts are the four faces the game already ships. */
export type MottoFont = 'sans' | 'serif' | 'display' | 'mono';
export const MOTTO_FONTS: { id: MottoFont; label: string }[] = [
  { id: 'sans', label: 'Sans' }, { id: 'serif', label: 'Serif' }, { id: 'display', label: 'Display' }, { id: 'mono', label: 'Mono' },
];
export interface Motto { text: string; color: string; x: number; y: number; size: number; font: MottoFont }

/** An optional decorative border drawn in the flag's own box. width is a fraction of flag height. */
export type BorderStyle = 'none' | 'frame' | 'double' | 'inset' | 'corners' | 'topbottom' | 'hoist' | 'dashes';
export const BORDER_STYLES: { id: BorderStyle; label: string }[] = [
  { id: 'none', label: 'None' }, { id: 'frame', label: 'Frame' }, { id: 'double', label: 'Double line' }, { id: 'inset', label: 'Inset' },
  { id: 'corners', label: 'Corners' }, { id: 'topbottom', label: 'Top & bottom' }, { id: 'hoist', label: 'Hoist bar' }, { id: 'dashes', label: 'Dashed' },
];
export interface FlagBorder { style: BorderStyle; color: string; width: number }

export interface FlagDesign {
  name: string;
  ratio: RatioId;
  field: string;
  colors: [string, string, string]; // field slots
  pattern: { id: string; color: string; opacity: number };
  emblems: EmblemPlacement[];
  motto?: Motto;
  border?: FlagBorder;
  /** File format marker; only its absence or presence matters. */
  v?: number;
}

export const FLAG_VERSION = 2;

export const DEFAULT_FLAG: FlagDesign = {
  name: 'New flag',
  ratio: '2:3',
  field: 'h3',
  colors: ['#c0563b', '#f6f0e1', '#2b2622'],
  pattern: { id: 'none', color: '#ffffff', opacity: 0.18 },
  emblems: [],
  motto: { text: '', color: '#f6f0e1', x: 0.5, y: 0.86, size: 0.12, font: 'display' },
  border: { style: 'none', color: '#2b2622', width: 0.05 },
  v: FLAG_VERSION,
};

export function newEmblem(id: string): EmblemPlacement {
  return { id, x: 0.5, y: 0.5, size: 0.5, rot: 0, mirror: false, colors: ['#f0b93a', '#2b2622', '#050505'], outline: 2, shadow: false, repeat: 'one' };
}

/** Fill in anything a saved design (including ones saved before motto, border or extra
 *  colours existed) does not carry, without touching what it does carry. */
export function normalizeFlag(d: Partial<FlagDesign> | null | undefined): FlagDesign {
  const base = structuredClone(DEFAULT_FLAG);
  if (!d || typeof d !== 'object') return base;
  const colors = Array.isArray(d.colors) ? [0, 1, 2].map((i) => (typeof d.colors![i] === 'string' && /^#[0-9a-f]{6}$/i.test(d.colors![i]) ? d.colors![i] : base.colors[i])) as FlagDesign['colors'] : base.colors;
  const emblems = Array.isArray(d.emblems) ? d.emblems.filter((e) => e && typeof e.id === 'string').map((e) => ({ ...newEmblem(e.id), ...e })) : [];
  const ratio = RATIOS.some((r) => r.id === d.ratio) ? d.ratio! : base.ratio;
  return {
    name: typeof d.name === 'string' && d.name ? d.name : base.name,
    ratio,
    field: typeof d.field === 'string' ? d.field : base.field,
    colors,
    pattern: d.pattern && typeof d.pattern.id === 'string' ? { ...base.pattern, ...d.pattern } : base.pattern,
    emblems,
    motto: d.motto && typeof d.motto === 'object' ? { ...base.motto!, ...d.motto } : base.motto,
    border: d.border && typeof d.border.style === 'string' ? { ...base.border!, ...d.border } : base.border,
    v: FLAG_VERSION,
  };
}

/** WCAG contrast ratio between two #rrggbb colours (1 = identical luminance, 21 = black on white). */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    const n = m ? parseInt(m[1], 16) : 0;
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export const PRESET_PALETTES: { name: string; colors: string[] }[] = [
  { name: 'Calm Brutal', colors: ['#2b2622', '#f6f0e1', '#d9a23b', '#c0563b', '#3f8f86', '#4a78a8'] },
  { name: 'Night', colors: ['#050505', '#ececec', '#f0b93a', '#ef6b52', '#4cc2a8', '#6ea8e0'] },
  { name: 'Pan-Arab', colors: ['#000000', '#ffffff', '#007a3d', '#ce1126'] },
  { name: 'Pan-African', colors: ['#009a44', '#fcd116', '#ce1126', '#000000'] },
  { name: 'Pan-Slavic', colors: ['#ffffff', '#0033a0', '#d52b1e'] },
  { name: 'Nordic', colors: ['#006aa7', '#fecc02', '#ffffff', '#c8102e'] },
  { name: 'Tricolore', colors: ['#0055a4', '#ffffff', '#ef4135'] },
  { name: 'Earth', colors: ['#6b4f2a', '#c8a15b', '#4f6b3a', '#e8dfc8'] },
];
