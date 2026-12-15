/** Flag and insignia building blocks (docs/FLAGS_AND_FX_SPEC.md). Pure data and path
 *  strings: field layouts, patterns, emblems. The renderer lives in features/flags. */

export const RATIOS = [
  { id: '1:2', w: 2, h: 1 }, { id: '2:3', w: 3, h: 2 }, { id: '3:5', w: 5, h: 3 }, { id: '5:8', w: 8, h: 5 }, { id: '1:1', w: 1, h: 1 },
] as const;
export type RatioId = (typeof RATIOS)[number]['id'];

/** A field layout draws coloured shapes in a w x h box. c = the flag's colour slots. */
export interface Shape { d: string; fill: number } // fill = colour slot index
export interface FieldDef { id: string; label: string; slots: number; shapes: (w: number, h: number) => Shape[] }

const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
const pts = (a: [number, number][]) => `M${a.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

const hStripes = (n: number): FieldDef => ({
  id: `h${n}`, label: `${n} horizontal bands`, slots: Math.min(n, 3),
  shapes: (w, h) => Array.from({ length: n }, (_, i) => ({ d: rect(0, (h * i) / n, w, h / n + 0.5), fill: i % Math.min(n, 3) })),
});
const vStripes = (n: number): FieldDef => ({
  id: `v${n}`, label: `${n} vertical bands`, slots: Math.min(n, 3),
  shapes: (w, h) => Array.from({ length: n }, (_, i) => ({ d: rect((w * i) / n, 0, w / n + 0.5, h), fill: i % Math.min(n, 3) })),
});

export const FIELDS: FieldDef[] = [
  { id: 'plain', label: 'Plain', slots: 1, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }] },
  ...[2, 3, 4, 5, 7, 9].map(hStripes),
  ...[2, 3, 4, 5].map(vStripes),
  { id: 'h3wide', label: 'Wide centre band', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, h * 0.25, w, h * 0.5), fill: 1 }] },
  { id: 'pale', label: 'Wide centre pale', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w * 0.25, 0, w * 0.5, h), fill: 1 }] },
  { id: 'cross', label: 'Cross', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w * 0.4, 0, h * 0.2, h), fill: 1 }, { d: rect(0, h * 0.4, w, h * 0.2), fill: 1 }] },
  { id: 'nordic', label: 'Nordic cross', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w * 0.28, 0, h * 0.2, h), fill: 1 }, { d: rect(0, h * 0.4, w, h * 0.2), fill: 1 }] },
  { id: 'nordic2', label: 'Nordic fimbriated', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w * 0.26, 0, h * 0.28, h), fill: 1 }, { d: rect(0, h * 0.36, w, h * 0.28), fill: 1 }, { d: rect(w * 0.28 + h * 0.04, 0, h * 0.2 - h * 0.08 + h * 0.04, h), fill: 2 }, { d: rect(0, h * 0.4, w, h * 0.2), fill: 2 }] },
  { id: 'saltire', label: 'Saltire', slots: 2, shapes: (w, h) => { const t = h * 0.14; return [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[0, 0], [t * 1.3, 0], [w, h - t], [w, h], [w - t * 1.3, h], [0, t]]), fill: 1 }, { d: pts([[w, 0], [w, t], [t * 1.3, h], [0, h], [0, h - t], [w - t * 1.3, 0]]), fill: 1 }]; } },
  { id: 'canton', label: 'Canton', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, 0, w * 0.42, h * 0.55), fill: 1 }] },
  { id: 'chevron', label: 'Chevron (hoist)', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[0, 0], [w * 0.45, h / 2], [0, h]]), fill: 1 }] },
  { id: 'triangle', label: 'Hoist triangle', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h / 2), fill: 0 }, { d: rect(0, h / 2, w, h / 2), fill: 1 }, { d: pts([[0, 0], [w * 0.4, h / 2], [0, h]]), fill: 2 }] },
  { id: 'bend', label: 'Bend', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[0, 0], [w * 0.3, 0], [w, h * 0.7], [w, h], [w * 0.7, h], [0, h * 0.3]]), fill: 1 }] },
  { id: 'bendsin', label: 'Bend sinister', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w, 0], [w * 0.7, 0], [0, h * 0.7], [0, h], [w * 0.3, h], [w, h * 0.3]]), fill: 1 }] },
  { id: 'diag', label: 'Diagonal halves', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w, 0], [w, h], [0, h]]), fill: 1 }] },
  { id: 'diag3', label: 'Diagonal bands', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w * 0.5, 0], [w, 0], [w, h * 0.5], [w * 0.5, h], [0, h], [0, h * 0.5]]), fill: 1 }, { d: pts([[w, h * 0.5], [w, h], [w * 0.5, h]]), fill: 2 }] },
  { id: 'quarters', label: 'Quarters', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w / 2, 0, w / 2, h / 2), fill: 1 }, { d: rect(0, h / 2, w / 2, h / 2), fill: 1 }] },
  { id: 'checks', label: 'Checkerboard', slots: 2, shapes: (w, h) => { const n = 6, m = Math.max(2, Math.round((n * h) / w * 1)); const o: Shape[] = [{ d: rect(0, 0, w, h), fill: 0 }]; for (let i = 0; i < n; i++) for (let j = 0; j < Math.max(2, m + 2); j++) if ((i + j) % 2) o.push({ d: rect((w * i) / n, (h * j) / Math.max(2, m + 2), w / n, h / Math.max(2, m + 2)), fill: 1 }); return o; } },
  { id: 'bordure', label: 'Border', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 1 }, { d: rect(h * 0.1, h * 0.1, w - h * 0.2, h * 0.8), fill: 0 }] },
  { id: 'pile', label: 'Pile', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w * 0.25, 0], [w * 0.75, 0], [w / 2, h]]), fill: 1 }] },
  { id: 'fess', label: 'Per fess', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, h / 2, w, h / 2), fill: 1 }] },
  { id: 'perpale', label: 'Per pale', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(w / 2, 0, w / 2, h), fill: 1 }] },
  { id: 'perchevron', label: 'Per chevron', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[0, h], [w / 2, h * 0.35], [w, h]]), fill: 1 }] },
  { id: 'sunburst', label: 'Sunburst', slots: 2, shapes: (w, h) => { const o: Shape[] = [{ d: rect(0, 0, w, h), fill: 0 }], R = Math.hypot(w, h), n = 16; for (let i = 0; i < n; i += 2) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; o.push({ d: pts([[w / 2, h / 2], [w / 2 + R * Math.cos(a), h / 2 + R * Math.sin(a)], [w / 2 + R * Math.cos(b), h / 2 + R * Math.sin(b)]]), fill: 1 }); } return o; } },
  { id: 'gyron', label: 'Gyronny', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w / 2, h / 2], [0, 0], [w / 2, 0]]), fill: 1 }, { d: pts([[w / 2, h / 2], [w, 0], [w, h / 2]]), fill: 1 }, { d: pts([[w / 2, h / 2], [w, h], [w / 2, h]]), fill: 1 }, { d: pts([[w / 2, h / 2], [0, h], [0, h / 2]]), fill: 1 }] },
  { id: 'disc', label: 'Disc', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: circle(w / 2, h / 2, h * 0.3), fill: 1 }] },
  { id: 'hoistdisc', label: 'Offset disc', slots: 2, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: circle(w * 0.4, h / 2, h * 0.3), fill: 1 }] },
  { id: 'diamond', label: 'Diamond', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: pts([[w / 2, h * 0.08], [w * 0.92, h / 2], [w / 2, h * 0.92], [w * 0.08, h / 2]]), fill: 1 }, { d: pts([[w / 2, h * 0.28], [w * 0.7, h / 2], [w / 2, h * 0.72], [w * 0.3, h / 2]]), fill: 2 }] },
  { id: 'xband', label: 'Cross bands', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h), fill: 0 }, { d: rect(0, h * 0.35, w, h * 0.3), fill: 1 }, { d: rect(w * 0.35, 0, w * 0.3, h), fill: 1 }, { d: rect(w * 0.42, 0, w * 0.16, h), fill: 2 }, { d: rect(0, h * 0.42, w, h * 0.16), fill: 2 }] },
  { id: 'ladder', label: 'Stripe + hoist band', slots: 3, shapes: (w, h) => [{ d: rect(0, 0, w, h / 3), fill: 0 }, { d: rect(0, h / 3, w, h / 3), fill: 1 }, { d: rect(0, (2 * h) / 3, w, h / 3), fill: 0 }, { d: rect(0, 0, w * 0.22, h), fill: 2 }] },
];

function circle(cx: number, cy: number, r: number) {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
}

/** Overlay patterns drawn over the field. */
export interface PatternDef { id: string; label: string }
export const PATTERNS: PatternDef[] = [
  { id: 'none', label: 'None' }, { id: 'stripes', label: 'Stripes' }, { id: 'dots', label: 'Dots' }, { id: 'diamonds', label: 'Diamonds' },
  { id: 'checks', label: 'Checks' }, { id: 'rays', label: 'Rays' }, { id: 'waves', label: 'Waves' }, { id: 'stars', label: 'Stars' }, { id: 'grid', label: 'Grid' },
];

/** Emblems are drawn in a 100x100 box. Each layer paints with one of the emblem's colour slots:
 *  0 = body, 1 = detail, 2 = outline. */
export interface Layer { d: string; slot: 0 | 1 | 2 }
export interface EmblemDef { id: string; label: string; group: string; layers: Layer[] }

const star = (n: number, ri = 0.42, R = 46, cx = 50, cy = 52) => {
  const p: [number, number][] = [];
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? R * ri : R, a = -Math.PI / 2 + (i * Math.PI) / n; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return pts(p);
};
const ngon = (n: number, R = 44, rot = -Math.PI / 2) => pts(Array.from({ length: n }, (_, i) => [50 + R * Math.cos(rot + (i * 2 * Math.PI) / n), 50 + R * Math.sin(rot + (i * 2 * Math.PI) / n)] as [number, number]));
const sun = (rays: number) => {
  const p: Layer[] = [{ d: circle(50, 50, 22), slot: 0 }, { d: circle(50, 50, 13), slot: 1 }];
  const s: [number, number][] = [];
  for (let i = 0; i < rays; i++) { const a = (i / rays) * Math.PI * 2, w = Math.PI / rays * 0.55; s.push([50 + 46 * Math.cos(a), 50 + 46 * Math.sin(a)]); s.push([50 + 27 * Math.cos(a + w), 50 + 27 * Math.sin(a + w)]); s.push([50 + 27 * Math.cos(a - w), 50 + 27 * Math.sin(a - w)]); }
  const rays_ = Array.from({ length: rays }, (_, i) => { const a = (i / rays) * Math.PI * 2, w = (Math.PI / rays) * 0.5; return pts([[50 + 47 * Math.cos(a), 50 + 47 * Math.sin(a)], [50 + 26 * Math.cos(a + w), 50 + 26 * Math.sin(a + w)], [50 + 26 * Math.cos(a - w), 50 + 26 * Math.sin(a - w)]]); }).join('');
  return [{ d: rays_, slot: 0 as const }, ...p];
};

const cross = (arm: number, len: number, extra = '') => `M${50 - arm} ${50 - len}H${50 + arm}V${50 - arm}H${50 + len}V${50 + arm}H${50 + arm}V${50 + len}H${50 - arm}V${50 + arm}H${50 - len}V${50 - arm}H${50 - arm}Z${extra}`;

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
  { id: 'eagle', label: 'Eagle (simple)', group: 'Animals', layers: [{ d: 'M50 12C44 12 42 20 44 26L14 20C20 40 34 50 46 52L42 82L50 94L58 82L54 52C66 50 80 40 86 20L56 26C58 20 56 12 50 12Z', slot: 0 }, { d: circle(47, 20, 2), slot: 1 }] },
  { id: 'lion', label: 'Lion head', group: 'Animals', layers: [{ d: ngon(14, 46, 0), slot: 0 }, { d: circle(50, 52, 26), slot: 1 }, { d: circle(41, 46, 4) + circle(59, 46, 4), slot: 0 }, { d: 'M44 62H56L50 72Z', slot: 0 }] },
  { id: 'wolf', label: 'Wolf head', group: 'Animals', layers: [{ d: 'M14 12L36 30H64L86 12L82 54L58 90H42L18 54Z', slot: 0 }, { d: circle(40, 46, 4) + circle(60, 46, 4), slot: 1 }, { d: 'M44 72H56L50 82Z', slot: 1 }] },
  { id: 'horse', label: 'Horse head', group: 'Animals', layers: [{ d: 'M30 94L34 56L22 36L36 10L54 20L74 18L86 44L66 52L62 94Z', slot: 0 }, { d: circle(58, 32, 3), slot: 1 }] },
  { id: 'bear', label: 'Bear head', group: 'Animals', layers: [{ d: circle(22, 22, 14) + circle(78, 22, 14) + circle(50, 54, 36), slot: 0 }, { d: circle(50, 66, 14), slot: 1 }, { d: circle(38, 46, 4) + circle(62, 46, 4), slot: 1 }] },
  // text
  { id: 'hammer', label: 'Hammer and bar', group: 'Tools', layers: [{ d: 'M18 12H70V36H60V90H40V36H18Z', slot: 0 }] },
  { id: 'key', label: 'Key', group: 'Tools', layers: [{ d: circle(32, 32, 24) + 'M44 46L90 92H78L74 88L70 92H62V84H54L36 66Z', slot: 0 }, { d: circle(32, 32, 10), slot: 1 }] },
  { id: 'book', label: 'Open book', group: 'Tools', layers: [{ d: 'M6 24C26 16 40 20 50 30C60 20 74 16 94 24V82C74 74 60 78 50 88C40 78 26 74 6 82Z', slot: 0 }, { d: 'M50 30V88', slot: 2 }] },
  { id: 'torch', label: 'Torch', group: 'Tools', layers: [{ d: 'M42 46H58L54 94H46Z', slot: 1 }, { d: 'M50 6C58 20 74 30 68 46H32C28 32 44 24 50 6Z', slot: 0 }] },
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

export interface FlagDesign {
  name: string;
  ratio: RatioId;
  field: string;
  colors: [string, string, string]; // field slots
  pattern: { id: string; color: string; opacity: number };
  emblems: EmblemPlacement[];
}

export const DEFAULT_FLAG: FlagDesign = {
  name: 'New flag',
  ratio: '2:3',
  field: 'h3',
  colors: ['#c0563b', '#f6f0e1', '#2b2622'],
  pattern: { id: 'none', color: '#ffffff', opacity: 0.18 },
  emblems: [],
};

export function newEmblem(id: string): EmblemPlacement {
  return { id, x: 0.5, y: 0.5, size: 0.5, rot: 0, mirror: false, colors: ['#f0b93a', '#2b2622', '#050505'], outline: 2, shadow: false, repeat: 'one' };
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

