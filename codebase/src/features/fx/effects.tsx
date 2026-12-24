/** One drawing per effect type, in screen pixels around the province centre.
 *  `t` is seconds into the effect (about 5): approach, impact, aftermath.
 *  `k` scales the reach of lines to the province. */
import type { PaintedName } from '@/ui/icons/Painted';
import type { Fx } from './fxStore';
import { arc, GOLD, INK, Line, PAPER, RED, Ring, Spark, span, type Pt } from './shapes';

/** `src`: where the firing unit is on screen, when the event says. */
export interface DrawProps { fx: Fx; t: number; x: number; y: number; k: number; top: number; bottom: number; src?: Pt }

/** A control point that lifts the path from `a` to `b` into an arc. */
const lift = (a: Pt, b: Pt, h = 0.28): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - Math.hypot(b[0] - a[0], b[1] - a[1]) * h];

/** What stands on the place: a picture, never a word (docs/SPEC_SHIP.md 7). */
export const LOOK: Record<Fx['type'], { icon: PaintedName; fill: string; tint: number }> = {
  ground: { icon: 'war', fill: GOLD, tint: 0.1 },
  air: { icon: 'jet', fill: PAPER, tint: 0.1 },
  missile: { icon: 'missile', fill: PAPER, tint: 0.08 },
  nuclear: { icon: 'URANIUM', fill: GOLD, tint: 0 },
  artillery: { icon: 'gun', fill: PAPER, tint: 0.08 },
  naval: { icon: 'ship', fill: PAPER, tint: 0.08 },
  drone: { icon: 'drone', fill: PAPER, tint: 0.08 },
  terror: { icon: 'BLAST', fill: PAPER, tint: 0.06 },
  unrest: { icon: 'riot', fill: PAPER, tint: 0.1 },
  coup: { icon: 'coup', fill: GOLD, tint: 0.14 },
};

/** Two rings that pulse once on impact. */
const Pulse = ({ x, y, t, at }: { x: number; y: number; t: number; at: number }) => {
  const p = span(t, at, at + 1.2);
  if (p <= 0 || p >= 1) return null;
  return <><Ring x={x} y={y} r={20 + 22 * p} opacity={1 - p} /><Ring x={x} y={y} r={16 + 10 * p} opacity={1 - p} /></>;
};

function Ground({ fx, t, x, y, k, top, bottom, src }: DrawProps) {
  const push = fx.outcome === 'taken' || fx.outcome === 'hit' ? 14 : fx.outcome === 'repelled' ? -14 : 0;
  const fx0 = x + push * k * span(t, 2.5, 4.4) + Math.sin(t * 2) * 3;
  const tip = fx0 - 30;
  return (
    <>
      <Line d={`M${fx0 + 4} ${top}C${fx0 - 22 * k} ${y - 60 * k} ${fx0 + 26 * k} ${y + 40 * k} ${fx0 - 6} ${bottom}`} color={RED} width={3} dash="10 7" offset={-t * 12} />
      {src ? <Advance from={src} to={[fx0 - 6, y]} /> : <Line d={`M${tip - 48 * k} ${y}H${tip}M${tip - 8} ${y - 7}L${tip + 1} ${y}L${tip - 8} ${y + 7}`} width={2.5} />}
    </>
  );
}

/** The attacker's line of advance, from where its unit stands. */
function Advance({ from, to }: { from: Pt; to: Pt }) {
  const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const end: Pt = [to[0] - Math.cos(a) * 18, to[1] - Math.sin(a) * 18];
  const barb = (turn: number) => `L${end[0] - Math.cos(a + turn) * 10} ${end[1] - Math.sin(a + turn) * 10}`;
  return <Line d={`M${from[0]} ${from[1]}L${end[0]} ${end[1]}${barb(0.6)}M${end[0]} ${end[1]}${barb(-0.6)}`} width={2.5} />;
}

/** Something flying in along a dashed path to the target. */
function Approach({ from, ctrl, x, y, t, color = INK }: { from: Pt; ctrl: Pt; x: number; y: number; t: number; color?: string }) {
  const p = span(t, 0.2, 2.6);
  if (p <= 0 || t > 3.4) return null;
  const a = arc(from, ctrl, [x, y - 16], p);
  return (
    <>
      <Line d={a.d} color={color} width={1.8} dash="4 7" opacity={1 - span(t, 2.8, 3.4)} />
      {p < 1 && <rect x={a.at[0] - 4.5} y={a.at[1] - 4.5} width={2 * 4.5} height={2 * 4.5} fill={INK} stroke={PAPER} strokeWidth={1.5} />}
    </>
  );
}

const flyer = (dx: number, dy: number, cx: number, cy: number) => ({ x, y, k, t, src }: DrawProps) => (
  <>
    <Ring x={x} y={y} r={24} />
    <Approach from={src ?? [x + dx * k, y + dy * k]} ctrl={src ? lift(src, [x, y]) : [x + cx * k, y + cy * k]} x={x} y={y} t={t} />
    <Pulse x={x} y={y} t={t} at={2.6} />
  </>
);

function Artillery({ x, y, k, t, src }: DrawProps) {
  const hits: Pt[] = [[34, -26], [58, 8], [28, 34]];
  return (
    <>
      {hits.map(([dx, dy], i) => {
        const p = span(t, 0.3 + i * 0.7, 1.3 + i * 0.7);
        const end: Pt = [x + dx * k + 20, y + dy * k];
        return (
          <g key={i}>
            {p > 0 && <Line d={arc(src ?? [x + 16, y], src ? lift(src, end) : [x + dx * k * 0.5, y + (dy - 56) * k], end, p).d} width={1.6} dash="2 6" opacity={1 - span(t, 3.6, 4.4)} />}
            <Spark x={end[0]} y={end[1]} p={span(t, 1.3 + i * 0.7, 2.8 + i * 0.7)} />
          </g>
        );
      })}
    </>
  );
}

function Nuclear({ x, y, k, t }: DrawProps) {
  return (
    <>
      {[34, 68, 108].map((r, i) => <Ring key={r} x={x} y={y} r={r * k * span(t, 0.6 + i * 0.35, 1.8 + i * 0.35)} color={INK} opacity={[1, 0.65, 0.35][i]} />)}
    </>
  );
}

const Rings = ({ x, y, t }: DrawProps) => {
  const p = (t % 1.6) / 1.6;
  return <><Ring x={x} y={y} r={20 + 24 * p} opacity={1 - p} /><Ring x={x} y={y} r={22} /></>;
};

function Coup({ x, y, t }: DrawProps) {
  const near = 36 * (1 - span(t, 0.3, 2.4));
  return (
    <>
      {([[0, -1], [1, 0], [0, 1], [-1, 0]] as Pt[]).map(([dx, dy], i) => {
        const a = 24 + near, b = a + 36;
        return <Line key={i} d={`M${x + dx * b} ${y + dy * b}L${x + dx * a} ${y + dy * a}M${x + dx * (a + 9) - dy * 7} ${y + dy * (a + 9) - dx * 7}L${x + dx * a} ${y + dy * a}L${x + dx * (a + 9) + dy * 7} ${y + dy * (a + 9) + dx * 7}`} />;
      })}
    </>
  );
}

export const DRAW: Record<Fx['type'], (p: DrawProps) => JSX.Element> = {
  ground: Ground,
  air: flyer(-150, -82, -60, -96),
  drone: flyer(-110, 50, -90, -40),
  missile: flyer(-190, 30, -90, -150),
  naval: Artillery,
  artillery: Artillery,
  nuclear: Nuclear,
  terror: Rings,
  unrest: Rings,
  coup: Coup,
};
