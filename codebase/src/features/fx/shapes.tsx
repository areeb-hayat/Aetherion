/** The whole vocabulary of the effects (docs/UI_SPEC_EFFECTS.md): thin line,
 *  ring, small spark, one square marker with a painted icon in it. Screen pixels. */
import { ART, type PaintedName } from '@/ui/icons/art';

export type Pt = [number, number];
export const INK = '#1c1917';
export const PAPER = '#f4ecd8';
export const GOLD = '#e0a93c';
export const RED = '#c2452f';

export const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** 0..1 across [a, b] */
export const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A line with a paper edge, so it reads on any terrain. */
export function Line({ d, color = INK, width = 2, dash, offset, opacity = 1 }: { d: string; color?: string; width?: number; dash?: string; offset?: number; opacity?: number }) {
  return (
    <g fill="none" strokeLinecap="square" opacity={opacity}>
      <path d={d} stroke={PAPER} strokeWidth={width + 2.5} opacity={0.85} />
      <path d={d} stroke={color} strokeWidth={width} strokeDasharray={dash} strokeDashoffset={offset} />
    </g>
  );
}

export function Ring({ x, y, r, color = RED, opacity = 1 }: { x: number; y: number; r: number; color?: string; opacity?: number }) {
  if (r <= 0 || opacity <= 0) return null;
  return <Line d={`M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`} color={color} opacity={opacity} />;
}

/** The part of a quadratic curve from its start to `p`, and the point there. */
export function arc(a: Pt, c: Pt, b: Pt, p: number): { d: string; at: Pt } {
  const q: Pt = [lerp(a[0], c[0], p), lerp(a[1], c[1], p)];
  const at: Pt = [lerp(q[0], lerp(c[0], b[0], p), p), lerp(q[1], lerp(c[1], b[1], p), p)];
  return { d: `M${a[0]} ${a[1]}Q${q[0]} ${q[1]} ${at[0]} ${at[1]}`, at };
}

export function Spark({ x, y, p }: { x: number; y: number; p: number }) {
  if (p <= 0) return null;
  const r = 9 * Math.min(1, p * 3) * (p < 0.7 ? 1 : Math.max(0, (1 - p) / 0.3));
  const pts = Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8, k = i % 2 ? r * 0.45 : r;
    return `${x + Math.cos(a) * k},${y + Math.sin(a) * k}`;
  });
  return <polygon points={pts.join(' ')} fill={RED} stroke={INK} strokeWidth={1.5} strokeLinejoin="miter" />;
}

/** The square marker: what is happening here, as one of the game's painted icons. */
export function Marker({ x, y, icon, fill }: { x: number; y: number; icon: PaintedName; fill: string }) {
  return (
    <g data-fx={icon} transform={`translate(${x} ${y})`}>
      <rect x={-13} y={-13} width={30} height={30} fill={INK} />
      <rect x={-15} y={-15} width={30} height={30} fill={fill} stroke={INK} strokeWidth={2} />
      <g transform="translate(-12 -12) scale(0.75)" dangerouslySetInnerHTML={{ __html: `<g stroke="${INK}" stroke-width="2" stroke-linejoin="round">${ART[icon]}</g>${ART[icon]}` }} />
    </g>
  );
}
