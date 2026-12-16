/** The whole vocabulary of the effects (docs/UI_SPEC_EFFECTS.md): thin line,
 *  ring, small spark, one square marker, one flat label. Screen pixels. */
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

export const GLYPH = {
  ground: 'M-6-6L6 6M6-6L-6 6M-7 3L-3 7M7 3L3 7',
  air: 'M0-8L2-2L8 2V4L2 2L1 6L3 8H-3L-1 6L-2 2L-8 4V2L-2-2Z',
  missile: 'M0-8Q4-4 3 4H-3Q-4-4 0-8ZM-3 1L-6 7L-3 5M3 1L6 7L3 5',
  nuclear: 'M0 0L-7-4A8 8 0 0 1-1-8ZM0 0L7-4A8 8 0 0 0 1-8ZM0 0L-4 7A8 8 0 0 0 4 7Z',
  artillery: 'M-7 6H7M-4 6A4 4 0 0 1 4 6M0 2L6-6',
  naval: 'M0-7V7M-4-4H4M-7 2Q-5 7 0 7Q5 7 7 2',
  drone: 'M0-7L7 0L0 7L-7 0ZM0-2V2',
  terror: 'M0-7V1M0 5.5V6',
  unrest: 'M-5 7V-1M0 7V-5M5 7V1M-7-2H-3M-2-6H2M3 0H7',
  coup: 'M-6 7V-7M-6-7H6L2-3L6 1H-6',
} as const;
const FILLED = new Set(['air', 'missile', 'nuclear']);

export function Marker({ x, y, kind, fill, text }: { x: number; y: number; kind: keyof typeof GLYPH; fill: string; text?: string }) {
  const w = text ? text.length * 7.4 + 14 : 0;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-11} y={-11} width={26} height={26} fill={INK} />
      <rect x={-13} y={-13} width={26} height={26} fill={fill} stroke={INK} strokeWidth={2} />
      <path d={GLYPH[kind]} fill={FILLED.has(kind) ? INK : 'none'} stroke={INK} strokeWidth={kind === 'terror' ? 3 : 1.8} strokeLinecap="square" strokeLinejoin="miter" />
      {text && (
        <g transform={`translate(${-w / 2} 20)`}>
          <rect x={2} y={2} width={w} height={19} fill={INK} />
          <rect width={w} height={19} fill={PAPER} stroke={INK} strokeWidth={2} />
          <text x={w / 2} y={13.5} textAnchor="middle" fontSize={11} fontWeight={800} letterSpacing="0.05em" fill={INK}>{text}</text>
        </g>
      )}
    </g>
  );
}
