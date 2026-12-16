/** Paper pieces for the effects. Design space: the province fits in -50..50. */
export type Pt = [number, number];
export const INK = '#231d1a';
export const PAPER = '#f3ead6';
export const FIRE = '#e8a23a';
export const RED = '#b5442e';
export const SMOKE = '#8d857a';
export const CHAR = '#3a322c';

export const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** 0..1 across [a, b] */
export const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const noise = (seed: number, i: number) => {
  const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const str = (p: Pt[]) => p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');

/** A flat polygon with the ink outline and hard offset shadow. */
export function Paper({ d, fill, lift = 2.5, opacity = 1 }: { d: Pt[]; fill: string; lift?: number; opacity?: number }) {
  return (
    <g opacity={opacity}>
      {lift > 0 && <polygon points={str(d.map(([x, y]) => [x + lift, y + lift]))} fill={INK} opacity={0.4} />}
      <polygon points={str(d)} fill={fill} stroke={INK} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </g>
  );
}

export const star = (x: number, y: number, r: number, n = 9, inner = 0.45, turn = 0): Pt[] =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (Math.PI * i) / n + turn;
    const k = i % 2 ? r * inner : r;
    return [x + Math.cos(a) * k, y + Math.sin(a) * k];
  });
export const blob = (x: number, y: number, rx: number, ry = rx, n = 8, seed = 1, rough = 0.18): Pt[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (Math.PI * 2 * i) / n;
    const k = 1 - rough + noise(seed, i) * rough * 2;
    return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k];
  });

/** Two-layer starburst that grows then thins out; p 0..1. */
export function Burst({ x, y, r, p, seed = 1 }: { x: number; y: number; r: number; p: number; seed?: number }) {
  if (p <= 0 || p >= 1) return null;
  const k = r * (0.35 + 0.65 * Math.sqrt(p));
  return (
    <g opacity={p > 0.7 ? (1 - p) / 0.3 : 1}>
      <Paper d={star(x, y, k, 10, 0.55, seed)} fill={RED} />
      <Paper d={star(x, y, k * 0.62, 8, 0.5, seed + 0.4)} fill={FIRE} lift={0} />
      <Paper d={star(x, y, k * 0.3, 6, 0.5, seed)} fill={PAPER} lift={0} />
    </g>
  );
}

/** Rising stack of paper smoke; p 0..1. */
export function Smoke({ x, y, r, p, seed = 1 }: { x: number; y: number; r: number; p: number; seed?: number }) {
  if (p <= 0 || p >= 1) return null;
  return (
    <g opacity={p > 0.6 ? (1 - p) / 0.4 : 1}>
      {[0, 1, 2].map((i) => {
        const q = clamp(p * 1.4 - i * 0.18);
        return q > 0 ? <Paper key={i} d={blob(x + (noise(seed, i) - 0.5) * r, y - q * r * 2.6 - i * 2, r * (0.45 + q * 0.5), r * (0.35 + q * 0.4), 7, seed + i)} fill={i % 2 ? SMOKE : '#a79e90'} /> : null;
      })}
    </g>
  );
}

export function Ring({ x, y, r, color, width = 2, opacity = 1 }: { x: number; y: number; r: number; color: string; width?: number; opacity?: number }) {
  return <polygon points={str(Array.from({ length: 16 }, (_, i) => [x + Math.cos((Math.PI * i) / 8) * r, y + Math.sin((Math.PI * i) / 8) * r * 0.7] as Pt))} fill="none" stroke={color} strokeWidth={width} vectorEffect="non-scaling-stroke" opacity={opacity} strokeDasharray="5 3" />;
}

export function Scorch({ x, y, r, seed }: { x: number; y: number; r: number; seed: number }) {
  return (
    <g opacity={0.85}>
      <polygon points={str(blob(x, y, r, r * 0.65, 11, seed, 0.35))} fill={CHAR} />
      <polygon points={str(blob(x + r * 0.15, y + r * 0.05, r * 0.45, r * 0.28, 8, seed + 3, 0.3))} fill={INK} />
    </g>
  );
}

/** The province turned to ash: cracked grey across the whole clip. */
export function Waste({ seed }: { seed: number }) {
  return (
    <g>
      <rect x={-200} y={-200} width={400} height={400} fill="#6d665c" opacity={0.72} />
      {Array.from({ length: 14 }, (_, i) => {
        const x = (noise(seed, i) - 0.5) * 90, y = (noise(seed, i + 40) - 0.5) * 90;
        const a = noise(seed, i + 80) * 6.28, l = 8 + noise(seed, i + 9) * 16;
        return <polygon key={i} points={str([[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l], [x + Math.cos(a) * l * 0.5 + 2, y + Math.sin(a) * l * 0.5 + 2.5]])} fill={INK} opacity={0.75} />;
      })}
      <Scorch x={0} y={0} r={22} seed={seed} />
    </g>
  );
}
