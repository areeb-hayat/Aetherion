/** Paper: materials, hand-cut edges, grain and fibre. All generated here (our
 *  own artwork, no assets). Shadows are hard offsets, like the rest of the UI. */
import type { ReactNode } from 'react';
import { rng } from './seed';

export type MaterialId = 'cream' | 'aged' | 'card' | 'khaki' | 'construction' | 'official';

export interface Material {
  fill: string;
  edge: string;
  ink: string;
  muted: string;
  rule: string;
}

const m = (fill: string, edge: string, ink: string, muted: string, rule: string): Material => ({ fill, edge, ink, muted, rule });

/** The light the stage stands in: the game plays by day, the art room can show both. */
export type Light = 'day' | 'night';
export const MATERIALS: Record<MaterialId, Record<Light, Material>> = {
  cream: { day: m('#f5eedb', '#fffaec', '#2b2622', '#6d6252', '#cdbf9c'), night: m('#1d1b17', '#35312a', '#ece6d8', '#a29a88', '#3a352c') },
  aged: { day: m('#e8d8b0', '#f4e9c8', '#2e261b', '#6f5e3f', '#bda772'), night: m('#211c13', '#3b3322', '#eadfc2', '#a7986f', '#433a26') },
  card: { day: m('#e4ddce', '#f1ecdf', '#26231f', '#625c50', '#b7ae9a'), night: m('#1a1a1a', '#323232', '#e8e8e8', '#999999', '#333333') },
  khaki: { day: m('#d8ca9d', '#e9dfb9', '#2b2a1b', '#54512f', '#a89c6b'), night: m('#22220f', '#3b3b20', '#e7e4c8', '#a3a178', '#444422') },
  construction: { day: m('#d98d63', '#e8a580', '#2b1a12', '#4f2c1c', '#a95f3c'), night: m('#2a180f', '#47291a', '#f0ddd0', '#bb9380', '#53301f') },
  official: { day: m('#3a3631', '#524c45', '#f4eee0', '#b8ae9b', '#5d564c'), night: m('#141210', '#2c2824', '#efe8d8', '#9b9283', '#38332c') },
};

/** A polygon whose edges wander: a hand-cut (small) or torn (larger) outline. */
export function cutPath(corners: [number, number][], seed: number, rough = 2, step = 46): string {
  const r = rng(seed);
  const out: string[] = [];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(len / step));
    const nx = -(b[1] - a[1]) / (len || 1), ny = (b[0] - a[0]) / (len || 1);
    out.push(`${a[0]},${a[1]}`);
    for (let k = 1; k < n; k++) {
      const t = k / n + (r() - 0.5) * (0.5 / n);
      const off = (r() - 0.5) * 2 * rough;
      out.push(`${(a[0] + (b[0] - a[0]) * t + nx * off).toFixed(1)},${(a[1] + (b[1] - a[1]) * t + ny * off).toFixed(1)}`);
    }
  });
  return `M${out.join('L')}Z`;
}

export const rect = (x: number, y: number, w: number, h: number): [number, number][] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

const svgUrl = (s: string) => `data:image/svg+xml,${encodeURIComponent(s)}`;

/** Speckle (turbulence) and fibres (short curved strokes), tiled. */
export const GRAIN = svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="7" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .1  0 0 0 0 .07  0 0 0 0 .03  .9 0 0 0 -.2"/></filter><rect width="200" height="200" filter="url(#n)"/></svg>');
const FIBRE = (() => {
  const r = rng(91);
  let p = '';
  for (let i = 0; i < 130; i++) {
    const x = r() * 240, y = r() * 240, a = r() * Math.PI * 2, l = 3 + r() * 9;
    p += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}q${(Math.cos(a) * l * 0.5 + 2 * r()).toFixed(1)} ${(Math.sin(a) * l * 0.5).toFixed(1)} ${(Math.cos(a) * l).toFixed(1)} ${(Math.sin(a) * l).toFixed(1)}" stroke="${r() < 0.5 ? '#fff' : '#3a2c18'}" stroke-width=".7" fill="none" opacity="${(0.2 + r() * 0.35).toFixed(2)}"/>`;
  }
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240">${p}</svg>`);
})();

/** Put once inside each <svg> that draws paper; `id` keeps patterns unique. */
export function PaperDefs({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={`${id}-grain`} width="200" height="200" patternUnits="userSpaceOnUse"><image href={GRAIN} width="200" height="200" /></pattern>
      <pattern id={`${id}-fibre`} width="240" height="240" patternUnits="userSpaceOnUse"><image href={FIBRE} width="240" height="240" /></pattern>
    </defs>
  );
}

export interface PaperLook {
  /** 0..2 multiplier on shadow offsets */
  depth: number;
  /** shadow alpha 0..1 */
  shadow: number;
  /** grain opacity 0..1 */
  grain: number;
}
export const DEFAULT_PAPER: PaperLook = { depth: 1, shadow: 0.34, grain: 0.5 };

/** One cut piece: hard shadow, flat fill, lit edge, grain. */
export function Piece({
  d, fill, edge, id, look, lift = 1, children,
}: { d: string; fill: string; edge?: string; id: string; look: PaperLook; lift?: number; children?: ReactNode }) {
  const o = 6 * lift * look.depth;
  return (
    <g>
      <path d={d} transform={`translate(${o} ${o})`} fill="#000" opacity={look.shadow} />
      <path d={d} fill={fill} />
      <path d={d} fill={`url(#${id}-grain)`} opacity={look.grain} />
      <path d={d} fill={`url(#${id}-fibre)`} opacity={look.grain} />
      {edge && <path d={d} fill="none" stroke={edge} strokeWidth={1.5} />}
      {children}
    </g>
  );
}
