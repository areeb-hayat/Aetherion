/** Flat-polygon helpers. Figure frame: centre x = CX, light from the upper left. */
import type { Pt } from '../PoseResolver';

export type { Pt };
export const CX = 200;
export const INK = '#231d1a';

export const pts = (a: Pt[]) => a.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
export const P = ({ d, fill, opacity }: { d: Pt[]; fill: string; opacity?: number }) => <polygon points={pts(d)} fill={fill} opacity={opacity} />;
/** Points given relative to the centre line. */
export const c = (a: Pt[]): Pt[] => a.map(([x, y]) => [CX + x, y]);
/** Mirror a left-half outline (absolute x) into a full symmetric polygon. */
export const sym = (half: Pt[]): Pt[] => [...half, ...[...half].reverse().map(([x, y]) => [CX * 2 - x, y] as Pt)];
/** An eight-sided stand-in for a round form. */
export const oct = (x: number, y: number, rx: number, ry = rx): Pt[] =>
  Array.from({ length: 8 }, (_, i) => {
    const a = (Math.PI / 4) * i + Math.PI / 8;
    return [x + Math.cos(a) * rx * 1.08, y + Math.sin(a) * ry * 1.08] as Pt;
  });
